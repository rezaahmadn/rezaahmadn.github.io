import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { generateWorld, SITE_MIN_SPACING } from '../src/world/scatter';
import { getGameSites } from '../src/data/sites';
import {
  DECO_MIN_FROM_SPAWN,
  DECO_ROAD_MARGIN,
  POI_MAX_FROM_ORIGIN,
  SITE_LOT_RADIUS,
  WATER_LEVEL,
} from '../src/config';
import { createLandform } from '../src/world/landform';
import type { GameContext, ScatterResult } from '../src/types';
import { flatContext, terrainContextFactory } from './helpers/fakeContext';
import { CROSSROADS, siteRoads } from './helpers/fakeRoads';

/** Site positions of seed 7 since the map grew to 140 units. Shared links rely on them: add rows, never change one. */
const SEED_7: ReadonlyArray<readonly [string, number, number, number]> = [
  ['jwallet-mobile', 25.3526, 1.7666, 0.9113],
  ['jwallet-miniapp', -41.2036, 1.5323, 0.9358],
  ['jwallet-backend', -1.8620, -43.7898, 0.9942],
  ['easyidrbot', 20.2076, 41.6020, 0.9654],
  ['adx-asia-2026', -10.4952, 16.4303, 0.5308],
  ['adx-asia', 27.9475, -27.5366, 0.9828],
  ['commander-hq', 2.8534, -16.8593, 0.8198],
  ['kikitori', -34.4305, 29.0100, 0.9132],
  ['trayfold', 41.2014, 21.1222, 1.0089],
  ['dumb-dumb-man', 11.7706, 21.8758, 0.6192],
  ['slice', -7.1262, 45.2535, 0.4272],
  ['pour', 44.7685, -5.8484, 1.1253],
  ['ai-workshop', -20.1212, -42.1092, 1.0381],
  ['resume-post-office', -24.2246, 4.9193, 0.9490],
  ['japan-signpost', 17.1967, -43.9955, 0.9056],
  ['benteng', -44.9870, 16.5923, 0.4920],
];

/** Every site placed, lots apart, and decoration kept out of every lot. */
function expectReadableLayout(r: ScatterResult, ctx: GameContext): void {
  const expected = getGameSites().map((s) => s.id);
  expect(r.poiSpots.map((s) => s.site.id)).toEqual(expected);

  const spots = r.poiSpots;
  for (let i = 0; i < spots.length; i++) {
    const a = spots[i].position;
    expect(Math.hypot(a.x, a.z)).toBeLessThanOrEqual(POI_MAX_FROM_ORIGIN);
    // Dry land under the whole lot centre.
    expect(ctx.sampleGround(a.x, a.z).height).toBeGreaterThan(WATER_LEVEL);
    for (let j = i + 1; j < spots.length; j++) {
      const d = Math.hypot(a.x - spots[j].position.x, a.z - spots[j].position.z);
      expect(d, `${spots[i].site.id} ↔ ${spots[j].site.id}`).toBeGreaterThanOrEqual(SITE_MIN_SPACING);
    }
  }
  expect(SITE_MIN_SPACING).toBeGreaterThan(2 * SITE_LOT_RADIUS);

  // Nothing solid reaches into a lot.
  for (const c of r.colliders) {
    for (const s of spots) {
      const d = Math.hypot(c.x - s.position.x, c.z - s.position.z);
      expect(d, `deco at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) vs ${s.site.id}`).toBeGreaterThanOrEqual(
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

    it('keeps solid things off the roads, the spawn and the lake', () => {
      for (let seed = 1; seed <= 8; seed++) {
        for (const lay of [siteRoads, () => CROSSROADS]) {
          const ctx = makeCtx(seed);
          let roads = CROSSROADS;
          const world = generateWorld(ctx, { prepare: (spots) => (roads = lay(spots)) });
          expectReadableLayout(world, ctx);
          expect(world.colliders.length).toBeGreaterThan(80);
          for (const c of world.colliders) {
            const at = `seed ${seed} (${c.x.toFixed(1)}, ${c.z.toFixed(1)})`;
            expect(roads.distance(c.x, c.z), at).toBeGreaterThanOrEqual(DECO_ROAD_MARGIN + c.radius - 1e-6);
            expect(Math.hypot(c.x, c.z), at).toBeGreaterThanOrEqual(DECO_MIN_FROM_SPAWN);
            expect(ctx.sampleGround(c.x, c.z).height, at).toBeGreaterThan(WATER_LEVEL);
          }
        }
      }
    });

    it('leaves every site of seed 7 where it was, with or without roads', () => {
      for (const works of [undefined, { prepare: siteRoads }]) {
        const { poiSpots } = generateWorld(makeCtx(7), works, createLandform(7).isField);
        expect(poiSpots.map((s) => s.site.id)).toEqual(SEED_7.map(([id]) => id));
        poiSpots.forEach((s, i) => {
          const [, x, z, yaw] = SEED_7[i];
          expect(s.position.x).toBeCloseTo(x, 3);
          expect(s.position.z).toBeCloseTo(z, 3);
          expect(s.yaw).toBeCloseTo(yaw, 3);
        });
      }
    });
  });
});
