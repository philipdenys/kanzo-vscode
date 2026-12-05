import { describe, expect, it } from 'vitest';
import type { Task } from '../src/api/types';
import { groupByStatus, statusIcon, statusLabel, viewStateOf } from '../src/views/taskGroups';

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
