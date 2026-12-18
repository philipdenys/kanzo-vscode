import * as vscode from 'vscode';
import { KanzoApiError, KanzoClient, KanzoUnreachableError } from './api/client';
import { BoardStore } from './store/boardStore';
import { BoardPanel } from './webview/boardPanel';
import { normalizeUrl } from './api/url';
import { slugify, uniqueSlug } from './projects';
import type { Project, Task } from './api/types';
import { maybeShowFirstRunHelp, showGetStarted } from './onboarding';
import { StatusNode, TaskNode, TaskTreeProvider, statusDecorations } from './views/taskTree';
import { statusLabel, todoBadge } from './views/taskGroups';
import { EscalationWatcher, escalationMessage } from './escalation';
import { parseTodoLine, sourceRef, taskFromSelection, taskFromTodo, type NewTask } from './editor/taskFromText';

const PROJECT_KEY = 'kanzo.project';
const NEW_PROJECT = '\0new-project'; // quick-pick marker, never a real slug

export function activate(context: vscode.ExtensionContext): void {
  const config = () => vscode.workspace.getConfiguration('kanzo');
  let url = normalizeUrl(config().get<string>('url'));
  const client = new KanzoClient(url);
  const store = new BoardStore(client, url);
  context.subscriptions.push({ dispose: () => store.dispose() });

  // ---- project resolution ----

  /** Saved choice > kanzo.defaultProject > workspace folder name > ask. */
  async function chooseProject(interactive: boolean, quiet = false): Promise<string | undefined> {
    const projects = await client.listProjects();
    const slugs = new Set(projects.map((p) => p.slug));
    const candidates = [
      context.workspaceState.get<string>(PROJECT_KEY),
      config().get<string>('defaultProject') || undefined,
      vscode.workspace.workspaceFolders?.[0]?.name,
    ];
    if (!interactive) {
      const hit = candidates.find((c) => c && slugs.has(c));
      if (hit) return hit;
      if (projects.length === 1) return projects[0].slug;
      if (quiet) return undefined; // background resolution never opens a picker
    }
    return pickProject(projects, store.getProject());
  }

  /** Ask for a name, create the project on the server and return its slug. */
  async function createProject(existing: Project[]): Promise<string | undefined> {
    const name = await vscode.window.showInputBox({
      title: 'Create a Kanzo project',
      prompt: 'Name of the new project',
      value: vscode.workspace.workspaceFolders?.[0]?.name ?? '',
      validateInput: (v) => (slugify(v) ? undefined : 'Use at least one letter or digit'),
    });
    const trimmed = name?.trim();
    if (!trimmed) return undefined;
    const slug = uniqueSlug(slugify(trimmed), existing.map((p) => p.slug));
    const project = await client.createProject({ slug, name: trimmed });
    return project.slug ?? slug;
  }

  /** Quick pick that marks the current project and starts on it. */
  function pickProject(projects: Project[], current: string | undefined): Promise<string | undefined> {
    if (projects.length === 0) return createProject(projects);
    return new Promise((resolve) => {
      const qp = vscode.window.createQuickPick<vscode.QuickPickItem & { slug: string }>();
      qp.title = current ? `Switch project (current: ${current})` : 'Select a Kanzo project';
      qp.placeholder = 'Select a Kanzo project';
      qp.items = [
        ...projects.map((p) => ({
          label: p.slug === current ? `$(check) ${p.name}` : p.name,
          description: `${p.slug} · ${p.open ?? 0} open${p.slug === current ? ' · current' : ''}`,
          slug: p.slug,
        })),
        { label: '$(add) Create new project…', slug: NEW_PROJECT },
      ];
      const active = qp.items.find((i) => i.slug === current);
      if (active) qp.activeItems = [active];
      qp.onDidAccept(() => {
        const slug = (qp.selectedItems[0] ?? qp.activeItems[0])?.slug;
        qp.hide();
        resolve(slug === NEW_PROJECT ? createProject(projects) : slug);
      });
      qp.onDidHide(() => {
        resolve(undefined); // no-op if already resolved by accept
        qp.dispose();
      });
      qp.show();
    });
  }

  async function useProject(interactive: boolean): Promise<void> {
    try {
      const slug = await chooseProject(interactive);
      if (!slug) return;
      await context.workspaceState.update(PROJECT_KEY, slug);
      await store.setProject(slug);
    } catch (err) {
      store.reportError(err); // shows the "not reachable" / error state in the board
      if (err instanceof KanzoApiError) void vscode.window.showErrorMessage(`Kanzo: ${err.message}`);
      if (err instanceof KanzoUnreachableError) void maybeShowFirstRunHelp(context, url);
    }
  }

  async function retry(): Promise<void> {
    declined = false;
    if (store.getProject()) await store.refresh();
    else await useProject(false);
  }

  // If the first connection failed there is no project yet, so the store has
  // nothing to poll. Keep trying quietly until Kanzo answers.
  let resolving = false;
  let declined = false; // the user dismissed the project picker: stop asking
  store.setIdleHandler(async () => {
    if (resolving || declined || store.getProject()) return;
    resolving = true;
    try {
      // Without an open board nobody is looking: resolve quietly, no picker.
      const slug = await chooseProject(false, !BoardPanel.isOpen());
      if (!slug) { declined = true; return; }
      await context.workspaceState.update(PROJECT_KEY, slug);
      await store.setProject(slug);
    } catch (err) {
      store.reportError(err);
    } finally {
      resolving = false;
    }
  });

  // ---- commands ----

  async function openBoard(): Promise<void> {
    BoardPanel.show(context.extensionUri, store, {
      onRetry: retry,
      onSelectProject: () => useProject(true),
    });
    if (!store.getProject()) await useProject(false);
    store.startPolling(Math.max(500, config().get<number>('pollIntervalMs', 2000)));
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('kanzo.openBoard', openBoard),
    vscode.commands.registerCommand('kanzo.refresh', retry),
    vscode.commands.registerCommand('kanzo.getStarted', () => showGetStarted('Kanzo Board needs a running Kanzo server.')),
    vscode.commands.registerCommand('kanzo.selectProject', async () => {
      await useProject(true);
      store.startPolling(Math.max(500, config().get<number>('pollIntervalMs', 2000)));
    }),
  );

  // ---- sidebar: tasks grouped by status ----
  const tree = new TaskTreeProvider(store);
  // The number on the activity bar icon. Only while the board is loaded: offline or idle shows none.
  let lastState = store.getState();
  function updateBadge(): void {
    const on = config().get<boolean>('showTodoBadge', true);
    treeView.badge = on && lastState.kind === 'ready' ? todoBadge(lastState.board.tasks, lastState.project) : undefined;
  }
  const treeView = vscode.window.createTreeView('kanzo.tasks', { treeDataProvider: tree, dragAndDropController: tree, canSelectMany: true });
  async function chooseStatusAndMove(task: Task): Promise<void> {
    const state = store.getState();
    if (state.kind !== 'ready') return;
    const options = state.board.statuses.filter((s) => s !== task.status);
    const pick = await vscode.window.showQuickPick(options.map((s) => ({ label: statusLabel(s), status: s })), {
      title: `Move #${task.id} to…`,
    });
    if (!pick) return;
    try { await store.moveTask(task.id, { status: pick.status }); }
    catch (err) { void vscode.window.showErrorMessage(`Kanzo: ${err instanceof Error ? err.message : String(err)}`); }
  }
  const taskOf = (node: unknown) => (node instanceof TaskNode ? node.task : undefined);
  context.subscriptions.push(
    tree,
    treeView,
    vscode.window.registerFileDecorationProvider(statusDecorations),
    { dispose: store.subscribe((state) => {
      treeView.description = state.kind === 'idle' ? undefined : state.project;
      lastState = state;
      updateBadge();
    }) },
    vscode.commands.registerCommand('kanzo.focusTask', async (node: unknown) => {
      const task = taskOf(node);
      if (!task) return;
      await openBoard();
      BoardPanel.focusTask(task.id);
    }),
    vscode.commands.registerCommand('kanzo.task.move', (node: unknown) => {
      const task = taskOf(node);
      return task ? chooseStatusAndMove(task) : undefined;
    }),
    vscode.commands.registerCommand('kanzo.moveTask', async () => {
      const state = store.getState();
      if (state.kind !== 'ready') { void vscode.window.showInformationMessage('Kanzo: the board is not loaded yet.'); return; }
      const open = state.board.tasks.filter((t) => t.status !== 'done');
      const pick = await vscode.window.showQuickPick(
        open.map((t) => ({ label: `#${t.id} ${t.title}`, description: statusLabel(t.status), task: t })),
        { title: 'Move which task?', matchOnDescription: true },
      );
      if (pick) await chooseStatusAndMove(pick.task);
    }),
    vscode.commands.registerCommand('kanzo.task.delete', async (node: unknown) => {
      const task = taskOf(node);
      if (!task) return;
      const ok = await vscode.window.showWarningMessage(`Delete task #${task.id}?`, { modal: true }, 'Delete');
      if (ok !== 'Delete') return;
      try { await store.deleteTask(task.id); }
      catch (err) { void vscode.window.showErrorMessage(`Kanzo: ${err instanceof Error ? err.message : String(err)}`); }
    }),
  );

  // ---- add tasks from the editor ----

  /** `src/a.ts:12`; a file outside the workspace is shown by name only (no absolute paths in tasks). */
  function refFor(doc: vscode.TextDocument, line: number): string {
    const rel = vscode.workspace.asRelativePath(doc.uri, false);
    const path = rel === doc.uri.fsPath || rel.startsWith('/') ? (doc.uri.path.split('/').pop() ?? rel) : rel;
    return sourceRef(path, line + 1);
  }

  async function addTask(task: NewTask | undefined, emptyMessage: string, status = 'todo'): Promise<void> {
    if (!task) { void vscode.window.showInformationMessage(emptyMessage); return; }
    if (!store.getProject()) {
      const pick = await vscode.window.showWarningMessage('Kanzo: no project selected.', 'Select Project');
      if (pick) await vscode.commands.executeCommand('kanzo.selectProject');
      if (!store.getProject()) return;
    }
    try {
      const created = await store.createTask(task.title, status, task.description);
      const open = await vscode.window.showInformationMessage(`Kanzo: added #${created.id} "${task.title}"`, 'Open Board');
      if (open) await vscode.commands.executeCommand('kanzo.openBoard');
    } catch (err) {
      void vscode.window.showErrorMessage(`Kanzo: could not add the task. ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const todoLens: vscode.CodeLensProvider = {
    provideCodeLenses(doc) {
      if (!config().get<boolean>('todoCodeLens', true) || doc.lineCount > 20000) return [];
      const lenses: vscode.CodeLens[] = [];
      for (let i = 0; i < doc.lineCount; i++) {
        const text = doc.lineAt(i).text;
        if (text.length < 400 && parseTodoLine(text) !== undefined) {
          lenses.push(new vscode.CodeLens(new vscode.Range(i, 0, i, 0), {
            title: '$(add) Add to Kanzo',
            command: 'kanzo.addTaskFromTodo',
            arguments: [doc.uri, i],
          }));
        }
      }
      return lenses;
    },
  };

  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, todoLens),
    vscode.commands.registerCommand('kanzo.quickAddTask', async (node?: unknown) => {
      // Called from a group row's "+" it adds to that column, otherwise to To do.
      const status = node instanceof StatusNode ? node.status : 'todo';
      const title = await vscode.window.showInputBox({
        title: status === 'todo' ? 'Add a Kanzo task' : `Add a task to ${statusLabel(status)}`,
        prompt: 'Task title',
        validateInput: (v) => (v.length > 500 ? 'Keep the title under 500 characters' : undefined),
      });
      const text = title?.trim();
      if (text) await addTask({ title: text, description: '' }, '', status);
    }),
    vscode.commands.registerCommand('kanzo.addTaskFromSelection', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const text = editor.document.getText(editor.selection);
      await addTask(taskFromSelection(text, refFor(editor.document, editor.selection.start.line)), 'Select some text first.');
    }),
    vscode.commands.registerCommand('kanzo.addTaskFromTodo', async (uri?: vscode.Uri, line?: number) => {
      // From the CodeLens we get the line; from the palette use the cursor line.
      const editor = vscode.window.activeTextEditor;
      const doc = uri ? await vscode.workspace.openTextDocument(uri) : editor?.document;
      const at = line ?? editor?.selection.active.line;
      if (!doc || at === undefined) return;
      await addTask(taskFromTodo(doc.lineAt(at).text, refFor(doc, at)), 'No TODO, FIXME, HACK or XXX comment on this line.');
    }),
  );

  // ---- status bar: open task count ----
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  item.command = 'kanzo.openBoard';
  item.text = '$(project) Kanzo';
  item.tooltip = 'Open the Kanzo board';
  item.show();
  context.subscriptions.push(
    item,
    { dispose: store.subscribe((state) => {
      if (state.kind === 'ready') {
        const open = state.board.tasks.filter((t) => t.status !== 'done').length;
        item.text = `$(project) Kanzo: ${open} open`;
        item.tooltip = `${state.project}: ${open} open. Click to open the board.`;
      } else if (state.kind === 'unreachable') {
        item.text = '$(warning) Kanzo: offline';
        item.tooltip = `Cannot reach ${state.url}. Click to open the board.`;
      }
    }) },
  );

  // Start counting in the background so the status bar is useful from startup.
  // Failures only flip the status item to offline: no popups, no picker.
  async function connect(): Promise<void> {
    try {
      const slug = await chooseProject(false, true);
      if (slug) {
        await context.workspaceState.update(PROJECT_KEY, slug);
        await store.setProject(slug);
      }
    } catch (err) {
      store.reportError(err);
    }
    store.startPolling(Math.max(500, config().get<number>('pollIntervalMs', 2000)));
  }
  void connect();

  // ---- escalations: tell the user when an agent needs them ----
  const escalations = new EscalationWatcher();
  let escalationBusy = false;
  async function checkEscalations(): Promise<void> {
    if (escalationBusy) return;
    escalationBusy = true;
    try {
      const fresh = escalations.update(await client.getEscalated());
      if (!config().get<boolean>('notifyEscalations', true)) return;
      for (const task of fresh) {
        void vscode.window.showInformationMessage(escalationMessage(task), 'Open').then(async (pick) => {
          if (pick !== 'Open') return;
          if (store.getProject() !== task.project) {
            await context.workspaceState.update(PROJECT_KEY, task.project);
            await store.setProject(task.project);
          }
          await openBoard();
          BoardPanel.focusTask(task.id);
        });
      }
    } catch {
      // Server offline or too old for search: stay quiet, the board shows that.
    } finally {
      escalationBusy = false;
    }
  }
  let escalationTimer: ReturnType<typeof setInterval> | undefined;
  function startEscalationWatch(): void {
    clearInterval(escalationTimer);
    escalationTimer = setInterval(() => void checkEscalations(), Math.max(2000, config().get<number>('pollIntervalMs', 2000)));
    void checkEscalations();
  }
  context.subscriptions.push({ dispose: () => clearInterval(escalationTimer) });
  startEscalationWatch();

  // Apply settings without a reload. Edits arrive in bursts, so wait a moment.
  let settingsTimer: ReturnType<typeof setTimeout> | undefined;
  context.subscriptions.push(
    { dispose: () => clearTimeout(settingsTimer) },
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('kanzo.showTodoBadge')) updateBadge();
      if (e.affectsConfiguration('kanzo.pollIntervalMs')) startEscalationWatch();
      if (!e.affectsConfiguration('kanzo.url') && !e.affectsConfiguration('kanzo.pollIntervalMs')) return;
      clearTimeout(settingsTimer);
      settingsTimer = setTimeout(() => {
        const next = normalizeUrl(config().get<string>('url'));
        if (next !== url) {
          url = next;
          declined = false;
          resolving = false;
          store.setServer(next);
          escalations.reset();
          vscode.window.setStatusBarMessage(`Kanzo: now using ${next}`, 3000);
          void connect();
        } else if (store.getProject()) {
          store.startPolling(Math.max(500, config().get<number>('pollIntervalMs', 2000)));
        }
      }, 500);
    }),
  );
}

export function deactivate(): void {}
