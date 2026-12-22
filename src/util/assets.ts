/**
 * assets.ts — GLTFLoader + LoadingManager wrapper (PRD §5, §9).
 * Loads the GLBs in FILES that this world needs from /assets/, exposes them by AssetKey.
 *   scene(key) → the shared loaded gltf.scene (do not mutate for reuse)
 *   clone(key) → a deep copy (.clone(true)) for independent placement
 *
 * Note: the terrain file contains BOTH the 'terrain' and 'water' meshes,
 * so both live inside scene('terrain').
 *
 * Every static model (all but the animated tank, the terrain/water and the scenery) is baked
 * on load into a single vertex-coloured mesh (util/bake.ts), so each placed
 * clone costs one draw call instead of one per exported part.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AssetKey, AssetLibrary } from '../types';
import { getGameSites, type Site } from '../data/sites';
import { bakeStatic } from './bake';

/** Kept exactly as loaded: animated nodes (tank), split meshes (terrain/water), many models in one file (scenery). */
const UNBAKED: ReadonlySet<AssetKey> = new Set<AssetKey>(['tank', 'terrain', 'scenery']);

const FILES: Record<AssetKey, string> = {
  tank: 'low-poly-tank.glb',
  terrain: 'low-poly-terrain.glb',
  'wrecked-building': 'wrecked-building.glb',
  'low-poly-house': 'low-poly-house.glb',
  scenery: 'scenery.glb',
};

/** Stand-ins for a project without a building of its own. */
const FALLBACK_BUILDINGS: ReadonlySet<string> = new Set<AssetKey>(['wrecked-building', 'low-poly-house']);

/** Every GLB, less the stand-ins that none of `sites` uses. */
export function neededAssets(sites: readonly Pick<Site, 'building'>[]): AssetKey[] {
  const used = new Set<string>(sites.map((s) => s.building));
  return (Object.keys(FILES) as AssetKey[]).filter((key) => !FALLBACK_BUILDINGS.has(key) || used.has(key));
}

// Resolve /assets relative to the app base so it works under sub-path hosting.
export const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`.replace(/\/{2,}/g, '/');

export function createAssetLibrary(): {
  load(onProgress: (f: number) => void): Promise<AssetLibrary>;
} {
  return {
    load(onProgress: (f: number) => void): Promise<AssetLibrary> {
      return new Promise((resolve, reject) => {
        const scenes = new Map<AssetKey, THREE.Group>();
        const keys = neededAssets(getGameSites());

        const manager = new THREE.LoadingManager();
        manager.onProgress = (_url, loaded, total) => {
          onProgress(total > 0 ? loaded / total : 0);
        };
        manager.onError = (url) => {
          reject(new Error(`Failed to load asset: ${url}`));
        };

        const loader = new GLTFLoader(manager);
        let remaining = keys.length;

        for (const key of keys) {
          loader.load(
            `${ASSET_BASE}${FILES[key]}`,
            (gltf) => {
              scenes.set(key, UNBAKED.has(key) ? gltf.scene : bakeStatic(gltf.scene));
              remaining -= 1;
              if (remaining === 0) {
                onProgress(1);
                resolve(makeLibrary(scenes));
              }
            },
            undefined,
            (err) => reject(err instanceof Error ? err : new Error(String(err))),
          );
        }
      });
    },
  };
}

function makeLibrary(scenes: Map<AssetKey, THREE.Group>): AssetLibrary {
  const get = (key: AssetKey): THREE.Group => {
    const s = scenes.get(key);
    if (!s) throw new Error(`Asset not loaded: ${key}`);
    return s;
  };
  return {
    scene: get,
    clone: (key: AssetKey): THREE.Object3D => get(key).clone(true),
  };
}
