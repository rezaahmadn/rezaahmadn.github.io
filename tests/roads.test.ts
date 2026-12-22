import { describe, it, expect, beforeAll } from 'vitest';
import { SITE_LOT_RADIUS, WATER_LEVEL, WORLD_SIZE } from '../src/config';
import type { PoiSpot } from '../src/types';
import { layRoads, type RoadLayout } from '../src/world/roads';
import { placeSites } from '../src/world/scatter';
import { preparedWorldFactory, terrainContextFactory, type PreparedWorld } from './helpers/fakeContext';

/** Seeds that pack the lots so closely that one of them has no road of full width. */
const CROWDED = [668339987, 788458060, 126909542, 7435772];
const SEEDS = [7, ...CROWDED, ...Array.from({ length: 24 }, (_, i) => (i + 1) * 104729)];

/** Cells (0.5 units) a vehicle can reach from the spawn point without leaving the road. */
function driveFromSpawn(roads: RoadLayout): (x: number, z: number) => boolean {
  const n = 200;
  const seen = new Uint8Array(n * n);
  const cell = (x: number, z: number): number => Math.floor((z + 50) * 2) * n + Math.floor((x + 50) * 2);
  // The road passes within a tank's length of the spawn point.
  const queue: number[] = [];
  for (let a = 0; a < 16; a++) {
    const x = Math.cos((a / 8) * Math.PI) * 2;
    const z = Math.sin((a / 8) * Math.PI) * 2;
    if (roads.distance(x, z) < 0) queue.push(cell(x, z));
  }
  for (const c of queue) seen[c] = 1;
  for (let head = 0; head < queue.length; head++) {
    for (const step of [1, -1, n, -n]) {
      const next = queue[head] + step;
      if (next < 0 || next >= n * n || seen[next]) continue;
      if (roads.distance(((next % n) + 0.5) / 2 - 50, (Math.floor(next / n) + 0.5) / 2 - 50) > 0) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return (x, z) => seen[cell(x, z)] === 1;
}

function sitesWithoutRoad(seed: number, roads: RoadLayout, spots: readonly PoiSpot[]): string[] {
  const reached = driveFromSpawn(roads);
  const r = SITE_LOT_RADIUS + 0.75;
  const ring = Array.from({ length: 64 }, (_, a) => [Math.cos((a / 32) * Math.PI) * r, Math.sin((a / 32) * Math.PI) * r]);
  return spots
    .filter(({ position: p }) => !ring.some(([x, z]) => reached(p.x + x, p.z + z)))
    .map(({ site }) => `seed ${seed}: ${site.id}`);
}

describe('roads on the real terrain', () => {
  let buildWorld: (seed: number) => PreparedWorld;
  let worlds: PreparedWorld[];
  let naturalHeight: (x: number, z: number) => number;

  beforeAll(async () => {
    buildWorld = await preparedWorldFactory();
    worlds = SEEDS.map(buildWorld);
    const natural = (await terrainContextFactory())(1);
    naturalHeight = (x, z) => natural.sampleGround(x, z).height;
  }, 30000);

  it('lead from the spawn point to every site', () => {
    expect(worlds.flatMap(({ seed, roads, spots }) => sitesWithoutRoad(seed, roads, spots))).toEqual([]);
  });

  it('leave no site out on any of 220 other seeds', async () => {
    const makeCtx = await terrainContextFactory();
    // Roads are planned on the heights of the terrain's own vertices.
    const cell = WORLD_SIZE / 90;
    const vertex = (v: number): number => Math.round((v + WORLD_SIZE / 2) / cell) * cell - WORLD_SIZE / 2;
    const without: string[] = [];
    for (let seed = 1; seed <= 220; seed++) {
      const spots = placeSites(makeCtx(seed));
      const roads = layRoads(spots, seed, (x, z) => naturalHeight(vertex(x), vertex(z)));
      without.push(...sitesWithoutRoad(seed, roads, spots));
    }
    expect(without).toEqual([]);
  }, 60000);

  it('stay out of the lots and the lake, and on the map', () => {
    const wrong: string[] = [];
    for (const { seed, ctx, spots, roads } of worlds) {
      for (let x = -49.75; x < 50; x += 0.5) {
        for (let z = -49.75; z < 50; z += 0.5) {
          if (roads.distance(x, z) > -0.05) continue;
          const where = `seed ${seed} at ${x},${z}`;
          const lotGap = Math.min(...spots.map(({ position: p }) => Math.hypot(x - p.x, z - p.z)));
          if (Math.min(ctx.sampleGround(x, z).height, naturalHeight(x, z)) <= WATER_LEVEL) wrong.push(`${where}: water`);
          if (lotGap <= SITE_LOT_RADIUS) wrong.push(`${where}: lot`);
          if (Math.max(Math.abs(x), Math.abs(z)) > 49) wrong.push(`${where}: off the map`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('are the same for the same seed and differ between seeds', () => {
    expect(buildWorld(7).roads.paths).toEqual(worlds[0].roads.paths);
    expect(worlds[1].roads.paths).not.toEqual(worlds[0].roads.paths);
  });
});
