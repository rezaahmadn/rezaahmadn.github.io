/**
 * buildings/index.ts — build the landmark for a site.
 *
 * Every site has its own procedural building, modelled with the kit from the
 * clues in data/places.ts. A project without a `building` falls back to one of
 * the scenery GLBs (house, wreck), scaled so its largest side is GLB_MAX_DIM.
 */

import * as THREE from 'three';
import type { AssetLibrary } from '../../types';
import { isSiteBuilding, type SiteBuilding } from '../../data/places';
import type { PoiBuilding, SceneryBuilding } from '../../data/projects';
import { buildKit, createKit } from './kit';
import type { Builder, Building } from './types';
import { buildWalletBank, buildWalletBranch, buildWalletVault } from './wallet';
import { buildBotStation } from './bot';
import { buildBillboardYard } from './billboard';
import { buildCommandPost } from './command';
import { buildListeningBooth } from './booth';
import { buildFoldHangar } from './hangar';
import { buildArcadeHall } from './arcade';
import { buildOfficeHQ } from './office';
import { buildBrickFort } from './fort';
import { buildClockTower, buildWaterTower } from './towers';
import { buildAIWorkshop, buildJapanSignpost, buildPostOffice } from './landmarks';

export type { Building } from './types';

/**
 * GLB landmarks normalise so their LARGEST dimension ≈ this — not their height.
 * Normalising by height alone stretches a low, wide asset (e.g. low-poly-house
 * is 8.7×2.4×8.5) into a giant box; the max dimension keeps proportions.
 */
const GLB_MAX_DIM = 8;

const PROCEDURAL: Record<SiteBuilding, Builder> = {
  'wallet-bank': buildWalletBank,
  'wallet-branch': buildWalletBranch,
  'wallet-vault': buildWalletVault,
  'bot-station': buildBotStation,
  'billboard-yard': buildBillboardYard,
  'command-post': buildCommandPost,
  'listening-booth': buildListeningBooth,
  'fold-hangar': buildFoldHangar,
  'arcade-hall': buildArcadeHall,
  'office-hq': buildOfficeHQ,
  'clock-tower': buildClockTower,
  'water-tower': buildWaterTower,
  'brick-fort': buildBrickFort,
  'ai-workshop': buildAIWorkshop,
  'post-office': buildPostOffice,
  'japan-signpost': buildJapanSignpost,
};

/** Stable small integer from a string (seeds per-building colour jitter). */
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Exact xz radius / height of every vertex under `root`, in root space. */
function measure(root: THREE.Object3D): { radius: number; height: number } {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  let radius = 0;
  let height = 0;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      radius = Math.max(radius, Math.hypot(v.x, v.z));
      height = Math.max(height, v.y);
    }
  });
  return { radius, height };
}

function createGlbBuilding(kind: SceneryBuilding, assets: AssetLibrary): Building {
  const model = assets.clone(kind);
  model.updateMatrixWorld(true);
  const box0 = new THREE.Box3().setFromObject(model, true);
  const size0 = box0.getSize(new THREE.Vector3());
  const s = GLB_MAX_DIM / (Math.max(size0.x, size0.y, size0.z) || 1);
  model.scale.setScalar(s);
  model.position.y = -box0.min.y * s; // base on y = 0
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  const root = new THREE.Group();
  root.name = kind;
  root.add(model);

  const { radius, height } = measure(root);
  const collider = (Math.max(size0.x, size0.z) * s) / 2;
  return { object: root, radius, height, collider, clues: [] };
}

function createProceduralBuilding(kind: SiteBuilding): Building {
  const kit = createKit(hashSeed(kind));
  const { collider, clues, update } = PROCEDURAL[kind](kit);
  const built = buildKit(kit);
  built.object.name = kind;
  return {
    object: built.object,
    radius: built.radius,
    height: built.height,
    collider,
    clues: clues.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    update,
  };
}

/** The landmark building for `kind`, at world scale, centred on its local origin. */
export function createBuilding(kind: PoiBuilding, assets: AssetLibrary): Building {
  return isSiteBuilding(kind) ? createProceduralBuilding(kind) : createGlbBuilding(kind, assets);
}
