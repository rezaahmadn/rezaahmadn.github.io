import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createTerrain } from '../src/world/terrain';
import { makeRng } from '../src/util/rng';
import type { AssetLibrary, TerrainSystem } from '../src/types';
import { loadGlb } from './helpers/glb';

/**
 * The grid-accelerated sampleGround must agree with the straight-down raycast
 * it replaced, on the real terrain (grass + sand lakebed primitives).
 */
describe('terrain sampleGround (grid) matches a downward raycast', () => {
  let terrain: TerrainSystem;
  let groundMeshes: THREE.Mesh[];

  beforeAll(async () => {
    const group = await loadGlb('low-poly-terrain.glb');
    const assets: AssetLibrary = { scene: () => group, clone: () => group.clone(true) };
    const scene = new THREE.Scene();
    terrain = createTerrain(scene, assets);
    groundMeshes = scene.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh);
  });

  it('returns the same height and normal at random points across the map', () => {
    const rng = makeRng(7);
    const raycaster = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const origin = new THREE.Vector3();
    let compared = 0;

    for (let i = 0; i < 400; i++) {
      const x = (rng() * 2 - 1) * 49;
      const z = (rng() * 2 - 1) * 49;
      raycaster.set(origin.set(x, 50, z), down);
      const hits = raycaster.intersectObjects(groundMeshes, false);
      const s = terrain.sampleGround(x, z);
      if (hits.length === 0) {
        expect(s.height).toBe(0);
        continue;
      }
      const hit = hits[0];
      expect(s.height).toBeCloseTo(hit.point.y, 4);
      const n = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld);
      expect(s.normal.x).toBeCloseTo(n.x, 4);
      expect(s.normal.y).toBeCloseTo(n.y, 4);
      expect(s.normal.z).toBeCloseTo(n.z, 4);
      compared++;
    }
    expect(compared).toBeGreaterThan(350);
  });

  it('sees the lakebed below the water line and dry land at spawn', () => {
    expect(terrain.sampleGround(-25, -20).height).toBeLessThan(-1.2);
    expect(terrain.sampleGround(0, 0).height).toBeGreaterThan(-0.9);
  });

  it('falls back to flat ground off the mesh', () => {
    const s = terrain.sampleGround(500, 500);
    expect(s.height).toBe(0);
    expect(s.normal.y).toBe(1);
  });
});
