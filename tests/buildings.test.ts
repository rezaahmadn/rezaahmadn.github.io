import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createBuilding } from '../src/world/buildings';
import { getGameProjects } from '../src/data/projects';
import { SITE_LOT_RADIUS } from '../src/config';
import { bakeStatic } from '../src/util/bake';
import type { AssetKey, AssetLibrary } from '../src/types';
import { loadGlb } from './helpers/glb';

const GLB_FILES: Partial<Record<AssetKey, string>> = {
  'low-poly-bank': 'low-poly-bank.glb',
  watchtower: 'watchtower.glb',
  'concrete-bunker': 'concrete-bunker.glb',
  'relay-station': 'relay-station.glb',
  'billboard-tower': 'billboard-tower.glb',
  'command-post': 'command-post.glb',
};
/** Draw calls one building may cost in the main pass (static + glow + parts). */
const MAX_MESHES_PER_BUILDING = 9;

describe('project buildings', () => {
  let assets: AssetLibrary;

  beforeAll(async () => {
    const baked = new Map<AssetKey, THREE.Group>();
    for (const [key, file] of Object.entries(GLB_FILES) as Array<[AssetKey, string]>) {
      baked.set(key, bakeStatic(await loadGlb(file)));
    }
    const get = (k: AssetKey): THREE.Group => {
      const g = baked.get(k);
      if (!g) throw new Error(`not loaded: ${k}`);
      return g;
    };
    assets = { scene: get, clone: (k) => get(k).clone(true) };
  });

  it('builds every project building inside its lot, with a core collider and a top', () => {
    for (const site of getGameProjects()) {
      const b = createBuilding(site.building ?? 'wrecked-building', assets);
      expect(b.radius, site.id).toBeGreaterThan(1);
      expect(b.radius, site.id).toBeLessThanOrEqual(SITE_LOT_RADIUS);
      expect(b.height, site.id).toBeGreaterThan(2.5);
      expect(b.collider, site.id).toBeGreaterThan(0.5);
      expect(b.collider, site.id).toBeLessThanOrEqual(b.radius);
    }
  });

  it('keeps each building to a handful of draw calls', () => {
    for (const site of getGameProjects()) {
      const b = createBuilding(site.building ?? 'wrecked-building', assets);
      let meshes = 0;
      b.object.traverse((o) => {
        if (o instanceof THREE.Mesh) meshes++;
      });
      expect(meshes, site.id).toBeLessThanOrEqual(MAX_MESHES_PER_BUILDING);
    }
  });

  it('animations run without throwing and stay inside the lot', () => {
    for (const site of getGameProjects()) {
      const b = createBuilding(site.building ?? 'wrecked-building', assets);
      for (const t of [0, 1.7, 4.2, 9.9]) b.update?.(t);
      const box = new THREE.Box3().setFromObject(b.object, true);
      const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
      expect(reach, site.id).toBeLessThanOrEqual(SITE_LOT_RADIUS + 0.5);
    }
  });
});
