import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { LAKE_CENTER, WATER_LEVEL, WORLD_SIZE } from '../src/config';
import { makeRng } from '../src/util/rng';
import { preparedWorldFactory, type PreparedWorld } from './helpers/fakeContext';

/** The grid behind sampleGround must agree with a straight-down raycast on what is drawn. */
describe('terrain sampleGround (grid) matches a downward raycast', () => {
  let world: PreparedWorld;

  beforeAll(async () => {
    world = (await preparedWorldFactory())(7);
  });

  it('returns the same height and normal at random points across the map', () => {
    const rng = makeRng(7);
    const raycaster = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const origin = new THREE.Vector3();

    for (let i = 0; i < 400; i++) {
      const x = (rng() - 0.5) * WORLD_SIZE * 0.99;
      const z = (rng() - 0.5) * WORLD_SIZE * 0.99;
      raycaster.set(origin.set(x, 50, z), down);
      const [hit] = raycaster.intersectObject(world.terrain.mesh, true);
      const s = world.terrain.sampleGround(x, z);
      expect(s.height).toBeCloseTo(hit.point.y, 4);
      expect(s.normal.x).toBeCloseTo(hit.face!.normal.x, 4);
      expect(s.normal.y).toBeCloseTo(hit.face!.normal.y, 4);
      expect(s.normal.z).toBeCloseTo(hit.face!.normal.z, 4);
    }
  });

  it('sees the lakebed below the water line and dry land at spawn', () => {
    const { terrain } = world;
    let bed = Infinity;
    for (let d = -9; d <= 9; d += 3) bed = Math.min(bed, terrain.sampleGround(LAKE_CENTER.x + d, LAKE_CENTER.z).height);
    expect(bed).toBeLessThan(WATER_LEVEL - 1);
    expect(terrain.sampleGround(0, 0).height).toBeGreaterThan(-0.9);
  });

  it('falls back to flat ground off the mesh', () => {
    const s = world.terrain.sampleGround(5 * WORLD_SIZE, 5 * WORLD_SIZE);
    expect(s.height).toBe(0);
    expect(s.normal.y).toBe(1);
  });
});
