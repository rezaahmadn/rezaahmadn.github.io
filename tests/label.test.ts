import { afterEach, describe, it, expect, vi } from 'vitest';
import { createLabel, plateSize, placeInView, type Obstacles, type ViewRect } from '../src/world/label';

const limits = { minX: -10, maxX: 10, minY: -8, maxY: 8 };
const label = (x: number, y: number): ViewRect => ({ x, y, halfW: 3, halfH: 0.7 });
const list = (rects: ViewRect[]): Obstacles => ({ rects, count: rects.length });
const place = (l: ViewRect, { signs = [], hud = [] }: { signs?: ViewRect[]; hud?: ViewRect[] } = {}): ViewRect => {
  placeInView(l, limits, list(hud), list(signs));
  return l;
};
const overlap = (a: ViewRect, b: ViewRect): boolean =>
  Math.abs(a.x - b.x) < a.halfW + b.halfW && Math.abs(a.y - b.y) < a.halfH + b.halfH;

describe('label plate', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A page whose canvas text is `textWidth()` wide. */
  const stubPage = (textWidth: () => number, fonts?: object): void => {
    const painter = new Proxy(
      {},
      {
        get: (_, name) =>
          name === 'roundRect' ? undefined : name === 'measureText' ? () => ({ width: textWidth() }) : () => {},
        set: () => true,
      },
    );
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => painter }), fonts });
  };

  it('is painted without roundRect, which Safari 15 lacks', () => {
    stubPage(() => 80);
    expect(createLabel('Title', 'Place', 48).width).toBeGreaterThan(1);
  });

  it('is there before the web font and fits it once it arrives', async () => {
    let textWidth = 80;
    stubPage(() => textWidth, { check: () => false, load: () => Promise.resolve([]) });
    const label = createLabel('Title', 'Place', 48);
    const before = label.width;
    expect(before).toBeGreaterThan(1);
    textWidth = 120;
    await vi.waitFor(() => expect(label.width).toBeGreaterThan(before));
  });

  it('keeps its fallback font when the web font fails', async () => {
    stubPage(() => 80, { check: () => false, load: () => Promise.reject(new Error('offline')) });
    const label = createLabel('Title', 'Place', 48);
    await new Promise((done) => setTimeout(done));
    expect(label.width).toBeGreaterThan(1);
  });

  it('hugs its text: wider only for a longer line or the visited check', () => {
    const short = plateSize(40, 70, false);
    expect(plateSize(220, 70, false).w).toBeGreaterThan(short.w);
    expect(plateSize(60, 70, false).w).toBe(short.w); // the place line is still the widest
    expect(plateSize(220, 70, true).w).toBeGreaterThan(plateSize(220, 70, false).w);
  });

  it('is one line high without a place', () => {
    expect(plateSize(100, 0, false).h).toBeLessThan(plateSize(100, 70, false).h);
  });
});

describe('label placement', () => {
  const inView = (l: ViewRect): void => {
    expect(l.x - l.halfW).toBeGreaterThanOrEqual(limits.minX - 1e-9);
    expect(l.x + l.halfW).toBeLessThanOrEqual(limits.maxX + 1e-9);
    expect(l.y - l.halfH).toBeGreaterThanOrEqual(limits.minY - 1e-9);
    expect(l.y + l.halfH).toBeLessThanOrEqual(limits.maxY + 1e-9);
  };
  const radar = { x: 8, y: 5, halfW: 2, halfH: 3 };
  const legend = { x: -7, y: 7, halfW: 3, halfH: 1 };

  it('does not move a label that is free', () => {
    expect(place(label(1, 2), { hud: [radar, legend] })).toEqual(label(1, 2));
  });

  it('brings a label back inside the view from any side', () => {
    for (const [x, y] of [[9, 12], [-14, 0], [30, -20], [0, 9]]) inView(place(label(x, y)));
  });

  it('keeps clear of the HUD wherever the building is', () => {
    for (let x = -14; x <= 14; x += 1.5) {
      for (let y = -12; y <= 14; y += 1.5) {
        const l = place(label(x, y), { hud: [radar, legend] });
        inView(l);
        expect(overlap(l, radar) || overlap(l, legend), `from ${x}, ${y}`).toBe(false);
      }
    }
  });

  it('does not cover painted signs', () => {
    const signs = [
      { x: 0, y: 4.5, halfW: 2, halfH: 0.6 },
      { x: 0, y: 7, halfW: 2, halfH: 0.6 },
    ];
    const l = place(label(0, 12), { signs, hud: [radar] });
    inView(l);
    for (const s of [...signs, radar]) expect(overlap(l, s)).toBe(false);
  });

  it('covers a sign rather than the HUD when there is no room for both', () => {
    const l = place(label(9, 12), { signs: [{ x: 0, y: 0, halfW: 10, halfH: 8 }], hud: [radar] });
    inView(l);
    expect(overlap(l, radar)).toBe(false);
  });

  it('centres a label wider than the view', () => {
    expect(place({ x: 5, y: 0, halfW: 20, halfH: 1 }).x).toBe(0);
  });
});
