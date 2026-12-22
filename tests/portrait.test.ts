import { describe, it, expect } from 'vitest';
import { fitWindow, spreadPins } from '../src/world/portrait';

const ASPECT = 1.5;

describe('portrait framing', () => {
  it.each([
    ['a tower', { minX: -2, maxX: 2, minY: 0, maxY: 14 }],
    ['a hall', { minX: -6, maxX: 7, minY: -2, maxY: 4 }],
  ])('holds %s whole, centred, with room above for pins', (_name, e) => {
    const w = fitWindow(e, ASPECT);
    expect((w.maxX - w.minX) / (w.maxY - w.minY)).toBeCloseTo(ASPECT);
    expect(w.minX).toBeLessThan(e.minX);
    expect(w.maxX).toBeGreaterThan(e.maxX);
    expect(w.minY).toBeLessThan(e.minY);
    expect(w.maxY - e.maxY).toBeGreaterThan(e.minY - w.minY);
    expect((w.minX + w.maxX) / 2).toBeCloseTo((e.minX + e.maxX) / 2);
  });
});

describe('portrait pins', () => {
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
    Math.hypot(a.x - b.x, (a.y - b.y) / ASPECT);

  it('leaves pins alone when they are apart and inside', () => {
    const pins = [{ x: 0.2, y: 0.5 }, { x: 0.7, y: 0.4 }];
    expect(spreadPins(pins, ASPECT)).toEqual(pins);
  });

  it('separates pins that would cover each other, even on one point', () => {
    const pins = spreadPins([{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.51, y: 0.52 }], ASPECT);
    expect(pins).toHaveLength(3);
    // A number is about 0.05 of the picture wide on a desktop card, 0.07 on a phone.
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) expect(gap(pins[i], pins[j])).toBeGreaterThan(0.07);
  });

  it('keeps every pin inside the picture', () => {
    for (const p of spreadPins([{ x: -0.2, y: 0.01 }, { x: 1.3, y: 1.2 }], ASPECT)) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(1);
      expect(p.y).toBeGreaterThan(0.1); // its number hangs above the point
      expect(p.y).toBeLessThan(1);
    }
  });
});
