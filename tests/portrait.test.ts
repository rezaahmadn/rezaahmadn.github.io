import { describe, it, expect } from 'vitest';
import { fitWindow, spreadPins } from '../src/world/portrait';

const ASPECT = 1.5;

describe('portrait framing', () => {
  it.each([
    ['a tower', { minX: -2, maxX: 2, minY: 0, maxY: 14 }],
    ['a hall', { minX: -6, maxX: 7, minY: -2, maxY: 4 }],
  ])('holds %s whole, centred, with more sky above than ground below', (_name, e) => {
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
  // The card's window on a desktop, on a phone, and on a short phone, with their number blocks.
  const FRAMES = [
    { width: 590, height: 510, number: 38 },
    { width: 340, height: 200, number: 30 },
    { width: 310, height: 150, number: 27 },
  ];
  type Point = { x: number; y: number };

  it('leaves numbers alone when they are apart and inside', () => {
    const pins = [{ x: 0.2, y: 0.5 }, { x: 0.7, y: 0.4 }];
    spreadPins(pins, FRAMES[0]).forEach((p, i) => {
      expect(p.x).toBeCloseTo(pins[i].x);
      expect(p.y).toBeCloseTo(pins[i].y);
    });
  });

  it.each(FRAMES)('separates numbers that would cover each other, even on one point ($width wide)', (frame) => {
    const pins = spreadPins([{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.51, y: 0.52 }], frame);
    expect(pins).toHaveLength(3);
    const gap = (a: Point, b: Point): number =>
      Math.hypot((a.x - b.x) * frame.width, (a.y - b.y) * frame.height);
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) expect(gap(pins[i], pins[j])).toBeGreaterThan(frame.number);
  });

  it.each(FRAMES)('keeps every number whole inside the picture ($width wide)', (frame) => {
    const half = { x: frame.number / 2 / frame.width, y: frame.number / 2 / frame.height };
    for (const p of spreadPins([{ x: -0.2, y: 0.01 }, { x: 1.3, y: 1.2 }], frame)) {
      expect(p.x).toBeGreaterThan(half.x);
      expect(p.x).toBeLessThan(1 - half.x);
      expect(p.y).toBeGreaterThan(half.y);
      expect(p.y).toBeLessThan(1 - half.y);
    }
  });
});
