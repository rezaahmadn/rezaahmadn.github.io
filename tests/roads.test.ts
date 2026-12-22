import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createTerrain } from '../src/world/terrain';
import { generateWorld } from '../src/world/scatter';
import { SITE_LOT_RADIUS, WATER_LEVEL } from '../src/config';
import type { AssetLibrary, GameContext, PoiSpot } from '../src/types';
import { layRoads, type RoadLayout } from '../src/world/roads';
import { terrainContextFactory } from './helpers/fakeContext';

const SEEDS = [7, ...Array.from({ length: 24 }, (_, i) => (i + 1) * 104729)];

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

describe('roads on the real terrain', () => {
  let worlds: { seed: number; ctx: GameContext; spots: PoiSpot[]; roads: RoadLayout }[];

  beforeAll(async () => {
    const makeCtx = await terrainContextFactory();
    worlds = SEEDS.map((seed) => {
      const ctx = makeCtx(seed);
      const spots = generateWorld(ctx).poiSpots;
      return { seed, ctx, spots, roads: layRoads(spots, seed, (x, z) => ctx.sampleGround(x, z).height) };
    });
  });

  it('lead from the spawn point to every site', () => {
    for (const { seed, spots, roads } of worlds) {
      const reached = driveFromSpawn(roads);
      for (const { site, position: p } of spots) {
        let arrives = false;
        for (let a = 0; a < 64; a++) {
          const r = SITE_LOT_RADIUS + 0.75;
          arrives ||= reached(p.x + Math.cos((a / 32) * Math.PI) * r, p.z + Math.sin((a / 32) * Math.PI) * r);
        }
        expect(arrives, `seed ${seed}: ${site.id}`).toBe(true);
      }
    }
  });

  it('stay out of the lots and the lake, and on the map', () => {
    const wrong: string[] = [];
    for (const { seed, ctx, spots, roads } of worlds) {
      for (let x = -49.75; x < 50; x += 0.5) {
        for (let z = -49.75; z < 50; z += 0.5) {
          if (roads.distance(x, z) > -0.05) continue;
          const where = `seed ${seed} at ${x},${z}`;
          const lotGap = Math.min(...spots.map(({ position: p }) => Math.hypot(x - p.x, z - p.z)));
          if (ctx.sampleGround(x, z).height <= WATER_LEVEL) wrong.push(`${where}: water`);
          if (lotGap <= SITE_LOT_RADIUS) wrong.push(`${where}: lot`);
          if (Math.max(Math.abs(x), Math.abs(z)) > 49) wrong.push(`${where}: off the map`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('are the same for the same seed and differ between seeds', () => {
    const [{ seed, ctx, spots, roads }] = worlds;
    const heightAt = (x: number, z: number): number => ctx.sampleGround(x, z).height;
    expect(layRoads(spots, seed, heightAt).paths).toEqual(roads.paths);
    expect(layRoads(spots, seed + 1, heightAt).paths).not.toEqual(roads.paths);
  });
});
