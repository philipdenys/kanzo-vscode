import * as vscode from 'vscode';
import type { Task } from '../api/types';
import type { BoardState, BoardStore } from '../store/boardStore';
import { groupByStatus, statusIcon, statusLabel, viewStateOf } from './taskGroups';

export class StatusNode {
  constructor(readonly status: string, readonly tasks: Task[]) {}
}
export class TaskNode {
  constructor(readonly task: Task) {}
}
type Node = StatusNode | TaskNode;

/** Sidebar tree of the current project's tasks, grouped by status. */
export class TaskTreeProvider implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly unsubscribe: () => void;
  private state: BoardState;

  constructor(store: BoardStore) {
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
        statusLabel(node.status),
        node.status === 'done' ? vscode.TreeItemCollapsibleState.Collapsed : node.tasks.length ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None,
      );
      item.description = String(node.tasks.length); // muted count, keeps the label clean
      item.id = `status:${node.status}`; // keeps expand/collapse across refreshes
      item.contextValue = 'kanzoStatus';
      return item;
    }
    const t = node.task;
    const item = new vscode.TreeItem(t.title, vscode.TreeItemCollapsibleState.None);
    item.id = `task:${t.id}`;
    const comments = t.comments ? ` · ${t.comments} comment${t.comments === 1 ? '' : 's'}` : '';
    item.tooltip = new vscode.MarkdownString().appendText(`#${t.id} ${t.title}\n${statusLabel(t.status)}${comments}`);
    item.accessibilityInformation = { label: `${t.title}, ${statusLabel(t.status)}, task ${t.id}` };
    item.contextValue = 'kanzoTask';
    item.iconPath = new vscode.ThemeIcon(statusIcon(t.status));
    item.command = { command: 'kanzo.focusTask', title: 'Open task', arguments: [node] };
    return item;
  }
}
