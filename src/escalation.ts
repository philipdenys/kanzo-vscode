import type { Task } from './api/types';

/**
 * Finds tasks that became escalated since the last look. The first look only
 * records what is already escalated, so opening VS Code does not flood the
 * user with old requests. A task that is cleared (moved) and escalated again
 * is reported again.
 */
export class EscalationWatcher {
  private seen: Set<number> | undefined;

  /** Forget the baseline (e.g. after switching server). */
  reset(): void {
    this.seen = undefined;
  }

  update(escalated: readonly Task[]): Task[] {
    const now = new Set(escalated.map((t) => t.id));
    const previous = this.seen;
    this.seen = now;
    if (!previous) return [];
    return escalated.filter((t) => !previous.has(t.id));
  }
}

export function escalationMessage(task: Pick<Task, 'project' | 'id' | 'title'>): string {
  return `${task.project}#${task.id} needs you: ${task.title}`;
}
