import * as vscode from 'vscode';
import { KanzoApiError, KanzoClient, KanzoUnreachableError } from './api/client';
import { BoardStore } from './store/boardStore';
import { BoardPanel } from './webview/boardPanel';
import type { Project } from './api/types';
import { maybeShowFirstRunHelp, showGetStarted } from './onboarding';

const PROJECT_KEY = 'kanzo.project';

export function activate(context: vscode.ExtensionContext): void {
  const config = () => vscode.workspace.getConfiguration('kanzo');
  // A blank setting would give requests with no host: fall back to the default.
  const url = (config().get<string>('url') ?? '').trim() || 'http://localhost:4242';
  const client = new KanzoClient(url);
  const store = new BoardStore(client, url);
  context.subscriptions.push({ dispose: () => store.dispose() });

  // ---- project resolution ----

  /** Saved choice > kanzo.defaultProject > workspace folder name > ask. */
  async function chooseProject(interactive: boolean): Promise<string | undefined> {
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
    }
    return pickProject(projects);
  }

  async function pickProject(projects: Project[]): Promise<string | undefined> {
    if (projects.length === 0) {
      void vscode.window.showWarningMessage('Kanzo has no projects yet. Create one in the Kanzo web UI first.');
      return undefined;
    }
    const pick = await vscode.window.showQuickPick(
      projects.map((p) => ({ label: p.name, description: `${p.slug} · ${p.open ?? 0} open`, slug: p.slug })),
      { placeHolder: 'Select a Kanzo project' },
    );
    return pick?.slug;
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
    if (store.getProject()) await store.refresh();
    else await useProject(false);
  }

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

  // A new URL needs a new client; simplest reliable path is a window reload.
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (e.affectsConfiguration('kanzo.url')) {
        const choice = await vscode.window.showInformationMessage('Kanzo URL changed. Reload to apply.', 'Reload');
        if (choice === 'Reload') void vscode.commands.executeCommand('workbench.action.reloadWindow');
      }
    }),
  );
}

export function deactivate(): void {}
