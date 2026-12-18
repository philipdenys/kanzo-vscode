import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const P = createRequire(import.meta.url)('../media/priority.js') as {
  LABELS: string[];
  labelOf: (n: unknown) => string;
  rankOf: (n: unknown) => number;
  compareTasks: (a: { priority?: number; position: number }, b: { priority?: number; position: number }) => number;
};

describe('labelOf', () => {
  it('names 0..3 as P0..P3, including the falsy P0', () => {
    expect([0, 1, 2, 3].map(P.labelOf)).toEqual(['P0', 'P1', 'P2', 'P3']);
  });
  it('is empty when there is no priority', () => {
    for (const v of [undefined, null, -1, 4, 1.5, '1', NaN]) expect(P.labelOf(v)).toBe('');
  });
});

describe('rankOf', () => {
  it('counts an unset priority as P2', () => {
    expect(P.rankOf(undefined)).toBe(2);
    expect(P.rankOf(null)).toBe(2);
    expect(P.rankOf(0)).toBe(0);
  });
});

describe('compareTasks', () => {
  const t = (id: number, priority: number | undefined, position: number) => ({ id, priority, position });
  it('puts P0 first, unset between P1 and P3, and keeps column order within a priority', () => {
    const tasks = [t(1, 3, 1), t(2, undefined, 2), t(3, 0, 3), t(4, 1, 4), t(5, 2, 5)];
    expect(tasks.sort(P.compareTasks).map((x) => x.id)).toEqual([3, 4, 2, 5, 1]);
  });
});
