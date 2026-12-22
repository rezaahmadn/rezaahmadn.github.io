import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createBuilding } from '../src/world/buildings';
import { getGameSites } from '../src/data/sites';
import { SITE_LOT_RADIUS } from '../src/config';
import type { AssetLibrary } from '../src/types';

/** Draw calls one building may cost in the main pass (static + glow + parts). */
const MAX_MESHES_PER_BUILDING = 9;

describe('site buildings', () => {
  // No site uses a scenery GLB, so loading one here is a mistake.
  const noGlb = (): never => {
    throw new Error('site buildings are procedural');
  };
  const assets: AssetLibrary = { scene: noGlb, clone: noGlb };

  it('builds every site building inside its lot, with a core collider and a top', () => {
    for (const site of getGameSites()) {
      const b = createBuilding(site.building, assets);
      expect(b.radius, site.building).toBeGreaterThan(1);
      expect(b.radius, site.building).toBeLessThanOrEqual(SITE_LOT_RADIUS);
      expect(b.height, site.building).toBeGreaterThan(2.5);
      expect(b.collider, site.building).toBeGreaterThan(0.5);
      expect(b.collider, site.building).toBeLessThanOrEqual(b.radius);
    }
  });

  it('models every clue the popup lists, on the building and within the lot', () => {
    for (const site of getGameSites()) {
      const b = createBuilding(site.building, assets);
      expect(b.clues.length, site.building).toBe(site.place?.clues.length);
      for (const c of b.clues) {
        expect(Math.hypot(c.x, c.z), site.building).toBeLessThanOrEqual(SITE_LOT_RADIUS);
        expect(c.y, site.building).toBeGreaterThanOrEqual(0);
        expect(c.y, site.building).toBeLessThanOrEqual(b.height);
      }
    }
  });

  it('keeps each building to a handful of draw calls', () => {
    for (const site of getGameSites()) {
      const b = createBuilding(site.building, assets);
      let meshes = 0;
      b.object.traverse((o) => {
        if (o instanceof THREE.Mesh) meshes++;
      });
      expect(meshes, site.building).toBeLessThanOrEqual(MAX_MESHES_PER_BUILDING);
    }
  });

  it('animations run without throwing and stay inside the lot', () => {
    for (const site of getGameSites()) {
      const b = createBuilding(site.building, assets);
      for (const t of [0, 1.7, 4.2, 9.9]) b.update?.(t);
      const box = new THREE.Box3().setFromObject(b.object, true);
      const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
      expect(reach, site.building).toBeLessThanOrEqual(SITE_LOT_RADIUS + 0.5);
    }
  });
});
