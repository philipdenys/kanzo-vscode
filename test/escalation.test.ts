import { describe, expect, it } from 'vitest';
import { EscalationWatcher, escalationMessage } from '../src/escalation';
import type { Task } from '../src/api/types';

const t = (id: number): Task => ({ id, project: 'api', title: `task ${id}` }) as Task;

describe('EscalationWatcher', () => {
  it('records what is already escalated on the first look without reporting it', () => {
    const w = new EscalationWatcher();
    expect(w.update([t(1), t(2)])).toEqual([]);
  });
  it('reports only tasks that became escalated since the last look', () => {
    const w = new EscalationWatcher();
    w.update([t(1)]);
    expect(w.update([t(1), t(2)]).map((x) => x.id)).toEqual([2]);
    expect(w.update([t(1), t(2)])).toEqual([]);
  });
  it('reports a task again after it was cleared and escalated once more', () => {
    const w = new EscalationWatcher();
    w.update([]);
    expect(w.update([t(3)]).map((x) => x.id)).toEqual([3]);
    w.update([]);
    expect(w.update([t(3)]).map((x) => x.id)).toEqual([3]);
  });
  it('starts over after reset', () => {
    const w = new EscalationWatcher();
    w.update([t(1)]);
    w.reset();
    expect(w.update([t(1), t(2)])).toEqual([]);
  });
  it('words the notice with project, id and title', () => {
    expect(escalationMessage(t(12))).toBe('api#12 needs you: task 12');
  });
});
