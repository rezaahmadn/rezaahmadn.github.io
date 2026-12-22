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
import type { GameContext, ScatterResult } from '../src/types';
import { flatContext, terrainContextFactory } from './helpers/fakeContext';
import { CROSSROADS, siteRoads } from './helpers/fakeRoads';

/** Site positions of seed 7 at commit af8911a. Shared links rely on them. */
const SEED_7: ReadonlyArray<readonly [string, number, number, number]> = [
  ['jwallet-mobile', -39.0636, -35.0433, 1.0402],
  ['jwallet-miniapp', 30.1044, 38.6253, 0.4335],
  ['jwallet-backend', -34.6075, 17.6286, 1.051],
  ['easyidrbot', 20.2099, -31.6374, 0.7999],
  ['adx-asia-2026', 3.2181, 12.7595, 0.9415],
  ['adx-asia', 38.1047, 0.6258, 0.8455],
  ['commander-hq', -8.0334, -17.529, 0.9275],
  ['kikitori', -11.6717, 38.5226, 0.4746],
  ['trayfold', -8.8911, -39.8032, 1.0257],
  ['dumb-dumb-man', 11.0673, -7.3918, 0.8882],
  ['slice', -37.9215, -7.9001, 0.5018],
  ['pour', 39.0334, -19.3613, 0.9714],
  ['ai-workshop', -39.0769, 39.3099, 0.9419],
  ['resume-post-office', -17.9214, 3.1307, 1.0425],
  ['japan-signpost', 11.4891, 30.8481, 0.7383],
];

/** Every site placed, lots apart, and decoration kept out of every lot. */
function expectReadableLayout(r: ScatterResult, ctx: GameContext): void {
  const expected = getGameSites().map((s) => s.id);
  expect(r.poiSpots.map((s) => s.site.id)).toEqual(expected);

  const spots = r.poiSpots;
  for (let i = 0; i < spots.length; i++) {
    const a = spots[i].position;
    expect(Math.abs(a.x)).toBeLessThanOrEqual(POI_MAX_FROM_ORIGIN);
    expect(Math.abs(a.z)).toBeLessThanOrEqual(POI_MAX_FROM_ORIGIN);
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
          const world = generateWorld(ctx, (spots) => (roads = lay(spots)));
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
      for (const prepare of [undefined, siteRoads]) {
        const { poiSpots } = generateWorld(makeCtx(7), prepare);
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
