import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { nextCard } = createRequire(import.meta.url)('../media/nav.js') as {
  nextCard: (columns: number[][], id: number, key: string) => number | undefined;
};

// todo: 1,2,3   doing: (empty)   review: 4,5   done: 6
const cols = [[1, 2, 3], [], [4, 5], [6]];

describe('nextCard', () => {
  it('moves up and down within a column, stopping at the ends', () => {
    expect(nextCard(cols, 2, 'ArrowDown')).toBe(3);
    expect(nextCard(cols, 2, 'ArrowUp')).toBe(1);
    expect(nextCard(cols, 1, 'ArrowUp')).toBeUndefined();
    expect(nextCard(cols, 3, 'ArrowDown')).toBeUndefined();
  });

  it('Home/End jump to the ends of the column', () => {
    expect(nextCard(cols, 2, 'Home')).toBe(1);
    expect(nextCard(cols, 2, 'End')).toBe(3);
    expect(nextCard(cols, 1, 'Home')).toBeUndefined();
    expect(nextCard(cols, 3, 'End')).toBeUndefined();
  });

  it('left/right keep the same row and skip empty columns', () => {
    expect(nextCard(cols, 2, 'ArrowRight')).toBe(5); // skips empty doing, same row (2nd)
    expect(nextCard(cols, 5, 'ArrowLeft')).toBe(2);
    expect(nextCard(cols, 1, 'ArrowRight')).toBe(4);
  });

  it('clamps the row when the neighbour is shorter', () => {
    expect(nextCard(cols, 3, 'ArrowRight')).toBe(5); // 3rd row -> last of review
    expect(nextCard(cols, 5, 'ArrowRight')).toBe(6);
  });

  it('does nothing at the outer edges or for unknown input', () => {
    expect(nextCard(cols, 1, 'ArrowLeft')).toBeUndefined();
    expect(nextCard(cols, 6, 'ArrowRight')).toBeUndefined();
    expect(nextCard(cols, 99, 'ArrowDown')).toBeUndefined();
    expect(nextCard(cols, 1, 'Enter')).toBeUndefined();
  });
});
