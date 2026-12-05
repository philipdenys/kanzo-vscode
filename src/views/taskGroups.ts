import type { Task } from '../api/types';

export interface TaskGroup {
  status: string;
  tasks: Task[];
}

/**
 * Groups tasks by status in the server's column order. Tasks inside a group
 * keep the board order (server `position`, then id). A status the server did
 * not list still gets a group at the end, so no task is ever hidden.
 */
export function groupByStatus(tasks: readonly Task[], statuses: readonly string[]): TaskGroup[] {
  const order = [...statuses];
  for (const t of tasks) if (!order.includes(t.status)) order.push(t.status);
  return order.map((status) => ({
    status,
    tasks: tasks
      .filter((t) => t.status === status)
      .sort((a, b) => a.position - b.position || a.id - b.id),
  }));
}

/** "todo" -> "To do", "in-review" -> "In review". */
export function statusLabel(status: string): string {
  if (status === 'todo') return 'To do';
  const text = status.replace(/[-_]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Codicon name for a task row. The group already names the status; the icon shows state at a glance. */
export function statusIcon(status: string): string {
  switch (status) {
    case 'doing': return 'sync';
    case 'review': return 'eye';
    case 'done': return 'pass';
    default: return 'circle-outline';
  }
}

export type ViewState = 'ready' | 'offline' | 'error' | 'noproject';

/** Which welcome message the tree shows when it has no rows. */
export function viewStateOf(kind: 'idle' | 'loading' | 'ready' | 'unreachable' | 'error'): ViewState {
  if (kind === 'unreachable') return 'offline';
  if (kind === 'error') return 'error';
  if (kind === 'idle') return 'noproject';
  return 'ready'; // loading shows an empty tree until the board arrives
}
