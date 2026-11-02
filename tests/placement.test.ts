import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { generateWorld, SITE_MIN_SPACING } from '../src/world/scatter';
import { getGameProjects } from '../src/data/projects';
import { POI_MAX_FROM_ORIGIN, SITE_LOT_RADIUS, WATER_LEVEL } from '../src/config';
import type { GameContext, ScatterResult } from '../src/types';
import { flatContext, terrainContextFactory } from './helpers/fakeContext';

/** Every site placed, lots apart, and decoration kept out of every lot. */
function expectReadableLayout(r: ScatterResult, ctx: GameContext): void {
  const expected = getGameProjects().map((p) => p.id);
  expect(r.poiSpots.map((s) => s.project.id)).toEqual(expected);

  const spots = r.poiSpots;
  for (let i = 0; i < spots.length; i++) {
    const a = spots[i].position;
    expect(Math.abs(a.x)).toBeLessThanOrEqual(POI_MAX_FROM_ORIGIN);
    expect(Math.abs(a.z)).toBeLessThanOrEqual(POI_MAX_FROM_ORIGIN);
    // Dry land under the whole lot centre.
    expect(ctx.sampleGround(a.x, a.z).height).toBeGreaterThan(WATER_LEVEL);
    for (let j = i + 1; j < spots.length; j++) {
      const d = Math.hypot(a.x - spots[j].position.x, a.z - spots[j].position.z);
      expect(d, `${spots[i].project.id} ↔ ${spots[j].project.id}`).toBeGreaterThanOrEqual(SITE_MIN_SPACING);
    }
  }
  expect(SITE_MIN_SPACING).toBeGreaterThan(2 * SITE_LOT_RADIUS);

  // Rocks, trees and the ambience houses/wrecks never reach into a lot.
  for (const c of r.colliders) {
    for (const s of spots) {
      const d = Math.hypot(c.x - s.position.x, c.z - s.position.z);
      expect(d, `deco at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) vs ${s.project.id}`).toBeGreaterThanOrEqual(
        SITE_LOT_RADIUS + c.radius,
      );
    }
  }
}

describe('site placement keeps every lot readable (no overlaps)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('on flat ground, across many seeds', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const ctx = flatContext(seed * 7919);
      expectReadableLayout(generateWorld(ctx), ctx);
    }
    expect(console.warn).not.toHaveBeenCalled();
  });

  describe('on the real terrain (lake, slopes)', () => {
    let makeCtx: (seed: number) => GameContext;
    beforeAll(async () => {
      makeCtx = await terrainContextFactory();
    });

    it('across many seeds', () => {
      for (let seed = 1; seed <= 25; seed++) {
        const ctx = makeCtx(seed * 104729);
        expectReadableLayout(generateWorld(ctx), ctx);
      }
      expect(console.warn).not.toHaveBeenCalled();
    });
  });
});
