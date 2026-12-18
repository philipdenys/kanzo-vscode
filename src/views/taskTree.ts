import * as vscode from 'vscode';
import type { Task } from '../api/types';
import type { BoardState, BoardStore } from '../store/boardStore';
import { groupByStatus, planDrop, statusColorId, statusIcon, statusLabel, viewStateOf, type DropTarget } from './taskGroups';

export class StatusNode {
  constructor(readonly status: string, readonly tasks: Task[]) {}
}
export class TaskNode {
  constructor(readonly task: Task) {}
}
type Node = StatusNode | TaskNode;

/** Sidebar tree of the current project's tasks, grouped by status. */
export const STATUS_SCHEME = 'kanzo-status';

/** Colours the status label text, the way the board colours its column dots. */
export const statusDecorations: vscode.FileDecorationProvider = {
  provideFileDecoration(uri) {
    const id = uri.scheme === STATUS_SCHEME ? statusColorId(uri.path.slice(1)) : undefined;
    return id ? new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor(id)) : undefined;
  },
};

const MIME = 'application/vnd.code.tree.kanzo.tasks';

export class TaskTreeProvider implements vscode.TreeDataProvider<Node>, vscode.TreeDragAndDropController<Node>, vscode.Disposable {
  readonly dragMimeTypes = [MIME];
  readonly dropMimeTypes = [MIME];

  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly unsubscribe: () => void;
  private state: BoardState;

  constructor(private readonly store: BoardStore) {
    this.state = store.getState();
    this.unsubscribe = store.subscribe((state) => {
      this.state = state;
      void vscode.commands.executeCommand('setContext', 'kanzo.viewState', viewStateOf(state.kind));
      this.changed.fire();
    });
  }

  dispose(): void {
    this.unsubscribe();
    this.changed.dispose();
  }

  handleDrag(source: readonly Node[], data: vscode.DataTransfer): void {
    const ids = source.filter((n): n is TaskNode => n instanceof TaskNode).map((n) => n.task.id);
    if (ids.length) data.set(MIME, new vscode.DataTransferItem(ids));
  }

  async handleDrop(target: Node | undefined, data: vscode.DataTransfer): Promise<void> {
    const ids = data.get(MIME)?.value as unknown;
    if (!target || !Array.isArray(ids) || this.state.kind !== 'ready') return;
    const where: DropTarget = target instanceof StatusNode
      ? { kind: 'status', status: target.status }
      : { kind: 'task', id: target.task.id };
    try {
      for (const m of planDrop(ids.filter((i): i is number => typeof i === 'number'), where, this.state.board.tasks)) {
        await this.store.moveTask(m.id, { status: m.status, before: m.before });
      }
    } catch (err) {
      void vscode.window.showErrorMessage(`Kanzo: could not move the task. ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  getChildren(node?: Node): Node[] {
    if (this.state.kind !== 'ready') return [];
    if (!node) {
      const { tasks, statuses } = this.state.board;
      return groupByStatus(tasks, statuses).map((g) => new StatusNode(g.status, g.tasks));
    }
    return node instanceof StatusNode ? node.tasks.map((t) => new TaskNode(t)) : [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    if (node instanceof StatusNode) {
      const item = new vscode.TreeItem(
        statusLabel(node.status).toUpperCase(), // caps + colour set the groups apart from task rows
        node.status === 'done' ? vscode.TreeItemCollapsibleState.Collapsed : node.tasks.length ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None,
      );
      item.description = String(node.tasks.length); // muted count, keeps the label clean
      item.resourceUri = vscode.Uri.from({ scheme: STATUS_SCHEME, path: `/${node.status}` });
      const color = statusColorId(node.status);
      item.iconPath = new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor(color ?? 'descriptionForeground'));
      item.id = `status:${node.status}`; // keeps expand/collapse across refreshes
      item.contextValue = 'kanzoStatus';
      return item;
    }
    const t = node.task;
    const item = new vscode.TreeItem(t.title, vscode.TreeItemCollapsibleState.None);
    item.id = `task:${t.id}`;
    const prio = t.priority === 0 || t.priority ? `P${t.priority}` : '';
    if (prio) item.description = prio;
    const comments = t.comments ? ` · ${t.comments} comment${t.comments === 1 ? '' : 's'}` : '';
    item.tooltip = new vscode.MarkdownString().appendText(`#${t.id} ${t.title}\n${statusLabel(t.status)}${prio ? ` · ${prio}` : ''}${comments}`);
    item.accessibilityInformation = { label: `${t.title}, ${statusLabel(t.status)}, task ${t.id}` };
    item.contextValue = 'kanzoTask';
    item.iconPath = new vscode.ThemeIcon(statusIcon(t.status));
    item.command = { command: 'kanzo.focusTask', title: 'Open task', arguments: [node] };
    return item;
  }
}
