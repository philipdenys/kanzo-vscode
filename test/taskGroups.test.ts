import { describe, expect, it } from 'vitest';
import type { Task } from '../src/api/types';
import { groupByStatus, planDrop, statusColorId, statusIcon, statusLabel, todoBadge, viewStateOf } from '../src/views/taskGroups';

const t = (id: number, status: string, position: number) => ({ id, status, position, title: `t${id}` }) as Task;

describe('groupByStatus', () => {
  it('follows the server column order and keeps empty columns', () => {
    const g = groupByStatus([t(1, 'doing', 1)], ['todo', 'doing', 'done']);
    expect(g.map((x) => [x.status, x.tasks.length])).toEqual([['todo', 0], ['doing', 1], ['done', 0]]);
  });
  it('orders tasks by position, then id', () => {
    const g = groupByStatus([t(3, 'todo', 2), t(2, 'todo', 1), t(1, 'todo', 1)], ['todo']);
    expect(g[0].tasks.map((x) => x.id)).toEqual([1, 2, 3]);
  });
  it('never hides a task whose status the server did not list', () => {
    const g = groupByStatus([t(1, 'blocked', 1)], ['todo']);
    expect(g.map((x) => x.status)).toEqual(['todo', 'blocked']);
  });
});

describe('statusLabel / viewStateOf', () => {
  it('labels statuses for people', () => {
    expect(statusLabel('todo')).toBe('To do');
    expect(statusLabel('in-review')).toBe('In review');
  });
  it('maps store states to welcome views', () => {
    expect(viewStateOf('unreachable')).toBe('offline');
    expect(viewStateOf('error')).toBe('error');
    expect(viewStateOf('idle')).toBe('noproject');
    expect(viewStateOf('loading')).toBe('ready');
    expect(viewStateOf('ready')).toBe('ready');
  });
});

describe('statusIcon', () => {
  it('uses a distinct icon for doing, review and done', () => {
    expect([statusIcon('doing'), statusIcon('review'), statusIcon('done')]).toEqual(['sync', 'eye', 'pass']);
    expect(statusIcon('todo')).toBe('circle-outline');
    expect(statusIcon('backlog')).toBe('circle-outline');
  });
});

describe('planDrop', () => {
  const tasks = [t(1, 'todo', 1), t(2, 'todo', 2), t(3, 'doing', 1), t(4, 'review', 1)];

  it('dropping on a status header moves tasks to that column', () => {
    expect(planDrop([1, 3], { kind: 'status', status: 'review' }, tasks)).toEqual([
      { id: 1, status: 'review' }, { id: 3, status: 'review' },
    ]);
  });
  it('dropping on the header of its own column does nothing', () => {
    expect(planDrop([1], { kind: 'status', status: 'todo' }, tasks)).toEqual([]);
  });
  it('dropping on a task places before it, also across columns, keeping the drag order', () => {
    expect(planDrop([3, 4], { kind: 'task', id: 1 }, tasks)).toEqual([
      { id: 3, status: 'todo', before: 1 }, { id: 4, status: 'todo', before: 1 },
    ]);
  });
  it('skips a drop onto itself or right where it already is', () => {
    expect(planDrop([1], { kind: 'task', id: 1 }, tasks)).toEqual([]);
    expect(planDrop([1], { kind: 'task', id: 2 }, tasks)).toEqual([]); // 1 is already directly before 2
  });
  it('ignores unknown ids, duplicates and unknown targets', () => {
    expect(planDrop([99, 3, 3], { kind: 'status', status: 'todo' }, tasks)).toEqual([{ id: 3, status: 'todo' }]);
    expect(planDrop([1], { kind: 'task', id: 99 }, tasks)).toEqual([]);
  });
});

describe('statusColorId', () => {
  it('matches the board dots and leaves todo/unknown at the default colour', () => {
    expect(statusColorId('doing')).toBe('charts.blue');
    expect(statusColorId('review')).toBe('charts.yellow');
    expect(statusColorId('done')).toBe('testing.iconPassed');
    expect(statusColorId('backlog')).toBe('disabledForeground');
    expect(statusColorId('todo')).toBeUndefined();
    expect(statusColorId('blocked')).toBeUndefined();
  });
});

describe('todoBadge', () => {
  it('counts only the To do column', () => {
    const tasks = [t(1, 'todo', 1), t(2, 'todo', 2), t(3, 'doing', 3), t(4, 'done', 4), t(5, 'backlog', 5)];
    expect(todoBadge(tasks, 'api')).toEqual({ value: 2, tooltip: '2 to do in api' });
  });
  it('shows no badge when nothing is in To do', () => {
    expect(todoBadge([t(1, 'doing', 1)], 'api')).toBeUndefined();
    expect(todoBadge([], 'api')).toBeUndefined();
  });
});
