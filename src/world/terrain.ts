/**
 * terrain.ts — ground mesh + the single height authority (PRD §5.1).
 *
 * createTerrain(scene, assets):
 *   - Extracts the 'terrain' mesh from the shared terrain GLB (which also
 *     contains the 'water' mesh — that one is owned by water.ts).
 *   - Re-parents it into the scene (preserving world transform) and enables
 *     shadow receiving.
 *   - Exposes sampleGround(x, z): the topmost upward-facing terrain surface under
 *     (x, z) — what a straight-down raycast would hit — returning
 *     { height, normal } with the face normal in world space. Off-mesh →
 *     { height: 0, up }. A precomputed xz triangle grid (heightGrid.ts) keeps
 *     each sample to a few triangle tests.
 *
 * This sampleGround is THE height authority consumed by tank, scatter, POI, and
 * projectile. No allocation per call.
 */

import * as THREE from 'three';
import type { AssetLibrary, GroundSample, TerrainSystem } from '../types';
import { createHeightGrid } from './heightGrid';

export function createTerrain(
  scene: THREE.Scene,
  assets: AssetLibrary,
): TerrainSystem {
  const group = assets.scene('terrain');

  // Make sure world matrices are current before we read/reparent.
  group.updateMatrixWorld(true);

  // The terrain exports as MULTIPLE primitives (grass + a separate sand/lakebed
  // primitive that dips to ~-4), which glTF splits into separate meshes under the
  // 'terrain' group. We must render AND raycast ALL of them — sampling only one
  // leaves the lakebed invisible to sampleGround (lake reads as flat y=0, which
  // silently drops decoration into the water and breaks tank wading). The 'water'
  // surface mesh is owned by water.ts, so exclude it (and anything under it).
  const isWater = (obj: THREE.Object3D): boolean => {
    for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
      if (o.name === 'water') return true;
    }
    return false;
  };

  const groundMeshes: THREE.Mesh[] = [];
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !isWater(obj)) groundMeshes.push(obj);
  });
  if (groundMeshes.length === 0) {
    throw new Error("terrain: no ground mesh found in low-poly-terrain.glb");
  }

  // Re-parent every ground primitive into the scene, preserving world transform.
  for (const gm of groundMeshes) {
    scene.attach(gm);
    gm.receiveShadow = true;
    gm.castShadow = false; // ground receives shadows, doesn't cast
    gm.updateMatrixWorld(true);
  }

  // The terrain never moves, so bucket its triangles into an xz grid once: a
  // sample then tests the few faces under (x, z) instead of raycasting all ~17k
  // (the minimap alone takes ~5k samples at boot; scatter and the tank more).
  const grid = createHeightGrid(groundMeshes);
  const UP = new THREE.Vector3(0, 1, 0);

  // Single reused sample + normal. Safe because every caller consumes the result
  // (height and/or normal) immediately, before the next sampleGround() call — no
  // caller retains a normal across calls. Avoids per-call heap churn (this is the
  // height authority, hit several times per frame).
  const outNormal = new THREE.Vector3(0, 1, 0);
  const out: GroundSample = { height: 0, normal: outNormal };

  function sampleGround(x: number, z: number): GroundSample {
    const hit = grid.sample(x, z);
    if (!hit) {
      out.height = 0;
      outNormal.copy(UP);
      return out;
    }
    out.height = hit.height;
    outNormal.set(hit.nx, hit.ny, hit.nz);
    return out;
  }

  return {
    sampleGround,
    mesh: groundMeshes[0],
    prepare: () => ({ distance: () => Infinity }),
  };
}
