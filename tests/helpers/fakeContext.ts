/**
 * Fake GameContexts for placement tests: flat ground with unit-box assets, or
 * the real terrain and scenery GLBs.
 */
import * as THREE from 'three';
import { makeRng } from '../../src/util/rng';
import { createTerrain } from '../../src/world/terrain';
import type { AssetKey, AssetLibrary, Collider, GameContext, GroundSample } from '../../src/types';
import { loadGlb } from './glb';

const unitBoxAsset = (_key: AssetKey): THREE.Object3D => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
  return g;
};

function baseContext(seed: number, sampleGround: GameContext['sampleGround']): GameContext {
  const colliders: Collider[] = [];
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    // Placement never touches the renderer.
    renderer: {} as THREE.WebGLRenderer,
    assets: { scene: () => new THREE.Group(), clone: unitBoxAsset },
    rng: makeRng(seed),
    seed,
    sampleGround,
    colliders,
  };
}

export function flatContext(seed: number): GameContext {
  const up = new THREE.Vector3(0, 1, 0);
  const sample: GroundSample = { height: 0.5, normal: up };
  return baseContext(seed, () => sample);
}

/** Returns a factory of contexts on the real terrain (loaded once). */
export async function terrainContextFactory(): Promise<(seed: number) => GameContext> {
  const group = await loadGlb('low-poly-terrain.glb');
  const terrainAssets: AssetLibrary = { scene: () => group, clone: () => group.clone(true) };
  const terrain = createTerrain(new THREE.Scene(), terrainAssets);
  const scenery = await loadGlb('scenery.glb');
  return (seed) => {
    const ctx = baseContext(seed, (x, z) => terrain.sampleGround(x, z));
    return { ...ctx, assets: { ...ctx.assets, scene: () => scenery } };
  };
}
