import { describe, it, expect, beforeAll } from 'vitest';
import { SITE_LOT_RADIUS, WATER_LEVEL, WORLD_BOUND, WORLD_SIZE } from '../src/config';
import type { PoiSpot } from '../src/types';
import { createLandform } from '../src/world/landform';
import { layRoads, type RoadLayout } from '../src/world/roads';
import { placeSites } from '../src/world/scatter';
import { breathe } from './helpers/breathe';
import { preparedWorldFactory, terrainContextFactory, type PreparedWorld } from './helpers/fakeContext';

/** Seeds that pack the lots so closely that one of them has no road of full width. */
const CROWDED = [668339987, 788458060, 126909542, 7435772];
const SEEDS = [7, ...CROWDED, ...Array.from({ length: 24 }, (_, i) => (i + 1) * 104729)];

/** Cells (0.5 units) a vehicle can reach from the spawn point without leaving the road. */
function driveFromSpawn(roads: RoadLayout): (x: number, z: number) => boolean {
  const n = 4 * WORLD_BOUND;
  const seen = new Uint8Array(n * n);
  const cell = (x: number, z: number): number => Math.floor((z + WORLD_BOUND) * 2) * n + Math.floor((x + WORLD_BOUND) * 2);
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
      if (roads.distance(((next % n) + 0.5) / 2 - WORLD_BOUND, (Math.floor(next / n) + 0.5) / 2 - WORLD_BOUND) > 0) continue;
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

  beforeAll(async () => {
    buildWorld = await preparedWorldFactory();
    worlds = [];
    for (const seed of SEEDS) {
      worlds.push(buildWorld(seed));
      await breathe();
    }
  });

  it('lead from the spawn point to every site', () => {
    expect(worlds.flatMap(({ seed, roads, spots }) => sitesWithoutRoad(seed, roads, spots))).toEqual([]);
  });

  it('leave no site out on any of 220 other seeds', async () => {
    const makeCtx = await terrainContextFactory();
    const without: string[] = [];
    for (let seed = 1; seed <= 220; seed++) {
      const ctx = makeCtx(seed);
      const spots = placeSites(ctx, createLandform(seed).isField);
      const roads = layRoads(spots, seed, (x, z) => ctx.sampleGround(x, z).height);
      without.push(...sitesWithoutRoad(seed, roads, spots));
      await breathe();
    }
    expect(without).toEqual([]);
  });

  it('stay out of the lots and the lake, and on the map', () => {
    const wrong: string[] = [];
    for (const { seed, ctx, spots, roads, terrain } of worlds) {
      for (let x = 0.25 - WORLD_SIZE / 2; x < WORLD_SIZE / 2; x += 0.5) {
        for (let z = 0.25 - WORLD_SIZE / 2; z < WORLD_SIZE / 2; z += 0.5) {
          if (roads.distance(x, z) > -0.05) continue;
          const where = `seed ${seed} at ${x},${z}`;
          const lotGap = Math.min(...spots.map(({ position: p }) => Math.hypot(x - p.x, z - p.z)));
          if (Math.min(ctx.sampleGround(x, z).height, terrain.landform.height(x, z)) <= WATER_LEVEL) wrong.push(`${where}: water`);
          if (lotGap <= SITE_LOT_RADIUS) wrong.push(`${where}: lot`);
          if (Math.max(Math.abs(x), Math.abs(z)) > WORLD_BOUND) wrong.push(`${where}: off the map`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('climb no steeper than 10 degrees', () => {
    const steep: string[] = [];
    for (const { seed, ctx, roads } of worlds) {
      for (const { points } of roads.paths) {
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]];
          const length = Math.hypot(b.x - a.x, b.z - a.z);
          const at = (s: number): number => ctx.sampleGround(a.x + ((b.x - a.x) * s) / length, a.z + ((b.z - a.z) * s) / length).height;
          for (let s = 0; s + 1 <= length; s += 0.5) {
            const grade = Math.abs(at(s + 1) - at(s));
            if (grade > Math.tan((10 * Math.PI) / 180)) steep.push(`seed ${seed} at ${a.x},${a.z}: ${grade.toFixed(2)}`);
          }
        }
      }
    }
    expect(steep).toEqual([]);
  });

  it('are the same for the same seed and differ between seeds', () => {
    expect(buildWorld(7).roads.paths).toEqual(worlds[0].roads.paths);
    expect(worlds[1].roads.paths).not.toEqual(worlds[0].roads.paths);
  });
});
