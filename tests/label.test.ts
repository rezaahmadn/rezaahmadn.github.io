import { describe, it, expect } from 'vitest';
import { pillSize, placeInView, type ViewRect } from '../src/world/label';

const limits = { minX: -10, maxX: 10, minY: -8, maxY: 8 };
const label = (x: number, y: number): ViewRect => ({ x, y, halfW: 3, halfH: 0.7 });
const place = (l: ViewRect, signs: ViewRect[] = []): ViewRect => {
  placeInView(l, limits, signs);
  return l;
};
const overlap = (a: ViewRect, b: ViewRect): boolean =>
  Math.abs(a.x - b.x) < a.halfW + b.halfW && Math.abs(a.y - b.y) < a.halfH + b.halfH;

describe('label pill', () => {
  it('hugs its text: wider only for a longer line or the visited check', () => {
    const short = pillSize(40, 70, false);
    expect(pillSize(220, 70, false).w).toBeGreaterThan(short.w);
    expect(pillSize(60, 70, false).w).toBe(short.w); // the place line is still the widest
    expect(pillSize(220, 70, true).w).toBeGreaterThan(pillSize(220, 70, false).w);
  });

  it('is one line high without a place', () => {
    expect(pillSize(100, 0, false).h).toBeLessThan(pillSize(100, 70, false).h);
  });
});

describe('label placement', () => {
  it('does not move a label that is in view', () => {
    expect(place(label(1, 2), [{ x: 1, y: 2, halfW: 2, halfH: 1 }])).toEqual(label(1, 2));
  });

  it('brings a label above a tall building back inside the view', () => {
    const l = place(label(9, 12));
    expect(l.x + l.halfW).toBeLessThanOrEqual(limits.maxX);
    expect(l.y + l.halfH).toBeLessThanOrEqual(limits.maxY);
  });

  it('then slides below painted signs instead of covering them', () => {
    const signs = [
      { x: 0, y: 4.5, halfW: 2, halfH: 0.6 },
      { x: 0, y: 7, halfW: 2, halfH: 0.6 },
    ];
    const l = place(label(0, 12), signs);
    for (const s of signs) expect(overlap(l, s)).toBe(false);
  });

  it('stays in view when signs leave no room', () => {
    const l = place(label(0, 12), [{ x: 0, y: 0, halfW: 9, halfH: 7.9 }]);
    expect(l.y - l.halfH).toBeGreaterThanOrEqual(limits.minY);
    expect(l.y + l.halfH).toBeLessThanOrEqual(limits.maxY);
  });

  it('centres a label wider than the view', () => {
    expect(place({ x: 5, y: 0, halfW: 20, halfH: 1 }).x).toBe(0);
  });
});
