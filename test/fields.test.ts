import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const F = createRequire(import.meta.url)('../media/fields.js') as {
  parseTags: (t: string) => string[];
  tagHue: (t: string) => number;
  boardTags: (tasks: { tags?: string[] }[]) => string[];
  refOf: (w: { id: number; project?: string }, project: string) => string;
  excerpt: (t: string, max: number) => string;
  searchTasks: (tasks: { id: number; title: string; description?: string; tags?: string[] }[], q: string, exclude: number[], limit: number) => { id: number }[];
};

describe('parseTags', () => {
  it('trims, drops empties and duplicates', () => {
    expect(F.parseTags(' a, b ,,a ,c')).toEqual(['a', 'b', 'c']);
    expect(F.parseTags('')).toEqual([]);
  });
});

describe('refOf', () => {
  it('writes same-project tasks as the id and others as project#id', () => {
    expect(F.refOf({ id: 4, project: 'a' }, 'a')).toBe('4');
    expect(F.refOf({ id: 9, project: 'b' }, 'a')).toBe('b#9');
  });
});

describe('excerpt', () => {
  it('keeps short text and cuts long text with an ellipsis', () => {
    expect(F.excerpt('Short', 28)).toBe('Short');
    expect(F.excerpt('  a   spaced\ttitle ', 28)).toBe('a spaced title');
    const cut = F.excerpt('Escalation notifications: tell me in VS Code', 20);
    expect(cut.length).toBeLessThanOrEqual(20);
    expect(cut.endsWith('\u2026')).toBe(true);
  });
});

describe('searchTasks', () => {
  const tasks = [
    { id: 1, title: 'Search field', description: 'filter cards', tags: [] },
    { id: 2, title: 'Image paste', description: 'search the clipboard', tags: ['ui'] },
    { id: 3, title: 'Settings page', description: '', tags: [] },
    { id: 12, title: 'Priority', description: '', tags: [] },
  ];
  it('matches every word in title, description, tags or id', () => {
    expect(F.searchTasks(tasks, 'search', [], 8).map((t) => t.id)).toEqual([1, 2]);
    expect(F.searchTasks(tasks, 'clipboard search', [], 8).map((t) => t.id)).toEqual([2]);
    expect(F.searchTasks(tasks, 'ui', [], 8).map((t) => t.id)).toEqual([2]);
    expect(F.searchTasks(tasks, '#12', [], 8).map((t) => t.id)).toEqual([12]);
  });
  it('lists title matches before description matches, and leaves out excluded tasks', () => {
    expect(F.searchTasks(tasks, 'search', [], 8)[0].id).toBe(1);
    expect(F.searchTasks(tasks, 'search', [1], 8).map((t) => t.id)).toEqual([2]);
  });
  it('lists the newest tasks for an empty query, up to the limit', () => {
    expect(F.searchTasks(tasks, '', [], 2).map((t) => t.id)).toEqual([12, 3]);
  });
});

describe('tagHue', () => {
  it('is stable, case-insensitive and within 0-359', () => {
    expect(F.tagHue('bug')).toBe(F.tagHue('bug'));
    expect(F.tagHue('Bug')).toBe(F.tagHue('bug'));
    for (const g of ['a', 'ui', 'a much longer tag name']) {
      expect(F.tagHue(g)).toBeGreaterThanOrEqual(0);
      expect(F.tagHue(g)).toBeLessThan(360);
    }
    expect(F.tagHue('bug')).not.toBe(F.tagHue('ui'));
  });
});

describe('boardTags', () => {
  it('lists each tag once, most used first, then alphabetical', () => {
    expect(F.boardTags([{ tags: ['ui', 'bug'] }, { tags: ['bug'] }, { tags: ['api'] }, {}])).toEqual(['bug', 'api', 'ui']);
  });
});
