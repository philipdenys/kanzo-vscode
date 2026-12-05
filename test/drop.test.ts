import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { pickBefore } = createRequire(import.meta.url)('../media/drop.js') as {
  pickBefore: (cards: { id: number; mid: number }[], y: number, draggedId: number) => number | undefined;
};

const cards = [
  { id: 1, mid: 20 },
  { id: 2, mid: 60 },
  { id: 3, mid: 100 },
];

describe('pickBefore', () => {
  it('drops before the first card when above its midpoint', () => {
    expect(pickBefore(cards, 5, 99)).toBe(1);
  });
  it('drops between cards', () => {
    expect(pickBefore(cards, 70, 99)).toBe(3);
  });
  it('appends (undefined) when below the last card', () => {
    expect(pickBefore(cards, 500, 99)).toBeUndefined();
  });
  it('appends to an empty column', () => {
    expect(pickBefore([], 10, 99)).toBeUndefined();
  });
  it('ignores the dragged card itself', () => {
    expect(pickBefore(cards, 50, 2)).toBe(3);
    expect(pickBefore(cards, 110, 3)).toBeUndefined();
  });
});
