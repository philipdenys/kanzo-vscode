import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { geometry, scrollLeftFor } = createRequire(import.meta.url)('../media/minimap.js') as {
  geometry: (a: { scrollWidth: number; clientWidth: number; scrollLeft: number; width: number }) => {
    visible: boolean; left: number; width: number;
  };
  scrollLeftFor: (a: { pointerX: number; width: number; scrollWidth: number; clientWidth: number }) => number;
};

describe('geometry', () => {
  it('is hidden when everything fits', () => {
    expect(geometry({ scrollWidth: 800, clientWidth: 800, scrollLeft: 0, width: 120 }).visible).toBe(false);
    expect(geometry({ scrollWidth: 801, clientWidth: 800, scrollLeft: 0, width: 120 }).visible).toBe(false); // 1px rounding
    expect(geometry({ scrollWidth: 0, clientWidth: 0, scrollLeft: 0, width: 120 }).visible).toBe(false);
  });

  it('sizes the viewport in proportion and tracks scroll', () => {
    const start = geometry({ scrollWidth: 1200, clientWidth: 600, scrollLeft: 0, width: 120 });
    expect(start).toEqual({ visible: true, left: 0, width: 60 });
    const mid = geometry({ scrollWidth: 1200, clientWidth: 600, scrollLeft: 300, width: 120 });
    expect(mid.left).toBe(30);
    const end = geometry({ scrollWidth: 1200, clientWidth: 600, scrollLeft: 600, width: 120 });
    expect(end.left).toBe(60);
  });

  it('never draws outside the minimap and keeps a minimum size', () => {
    expect(geometry({ scrollWidth: 1200, clientWidth: 600, scrollLeft: 9999, width: 120 }).left).toBe(60);
    expect(geometry({ scrollWidth: 100000, clientWidth: 600, scrollLeft: 0, width: 120 }).width).toBe(8);
  });
});

describe('scrollLeftFor', () => {
  const base = { width: 120, scrollWidth: 1200, clientWidth: 600 };
  it('centres the viewport on the pointer', () => {
    expect(scrollLeftFor({ ...base, pointerX: 60 })).toBe(300);
  });
  it('clamps at both ends', () => {
    expect(scrollLeftFor({ ...base, pointerX: 0 })).toBe(0);
    expect(scrollLeftFor({ ...base, pointerX: 120 })).toBe(600);
  });
  it('is 0 when nothing can scroll', () => {
    expect(scrollLeftFor({ pointerX: 50, width: 120, scrollWidth: 500, clientWidth: 600 })).toBe(0);
  });
});
