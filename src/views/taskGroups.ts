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

/** The number on the activity bar icon: tasks in To do. Nothing (no badge) at 0. */
export function todoBadge(tasks: readonly Task[], project: string): { value: number; tooltip: string } | undefined {
  const value = tasks.filter((t) => t.status === 'todo').length;
  if (value === 0) return undefined;
  return { value, tooltip: `${value} to do in ${project}` };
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

/** Theme colour id for a status, matching the dots on the board. undefined = default text colour. */
export function statusColorId(status: string): string | undefined {
  switch (status) {
    case 'backlog': return 'disabledForeground';
    case 'doing': return 'charts.blue';
    case 'review': return 'charts.yellow';
    case 'done': return 'testing.iconPassed';
    default: return undefined;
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

export type DropTarget = { kind: 'status'; status: string } | { kind: 'task'; id: number };
export interface Move {
  id: number;
  status: string;
  before?: number;
}

/**
 * Turns "these tasks were dropped on that row" into server moves, in order.
 * Dropping on a status header appends to that column (nothing to do if the
 * task is already there); dropping on a task places it just before that task.
 * No-ops are skipped so a stray drop never reshuffles the board.
 */
export function planDrop(ids: readonly number[], target: DropTarget, tasks: readonly Task[]): Move[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const moves: Move[] = [];
  const seen = new Set<number>();
  const anchor = target.kind === 'task' ? byId.get(target.id) : undefined;
  if (target.kind === 'task' && !anchor) return [];
  for (const id of ids) {
    const task = byId.get(id);
    if (!task || seen.has(id)) continue;
    seen.add(id);
    if (target.kind === 'status') {
      if (task.status !== target.status) moves.push({ id, status: target.status });
    } else if (anchor && id !== anchor.id) {
      const column = groupByStatus(tasks, [anchor.status]).find((g) => g.status === anchor.status)?.tasks ?? [];
      const i = column.findIndex((t) => t.id === id);
      const alreadyBefore = i >= 0 && column[i + 1]?.id === anchor.id;
      if (!alreadyBefore) moves.push({ id, status: anchor.status, before: anchor.id });
    }
  }
  return moves;
}
