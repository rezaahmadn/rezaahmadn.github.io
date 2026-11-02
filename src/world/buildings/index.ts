/**
 * buildings/index.ts — build the landmark for a site.
 *
 * Two families share one result shape (Building):
 *   - Reza's hand-modelled GLBs (bank, watchtower, bunker, relay, billboard,
 *     command post, plus the generic house/wreck fallbacks): the baked model,
 *     scaled so its largest side is GLB_MAX_DIM, plus procedural dressing
 *     (lamps, crates, antennas…) merged into one extra mesh;
 *   - procedural buildings (src/world/buildings/*.ts) built with the kit.
 */

import * as THREE from 'three';
import type { AssetKey, AssetLibrary } from '../../types';
import type { PoiBuilding } from '../../data/projects';
import { buildKit, createKit } from './kit';
import type { Builder, Building } from './types';
import { DRESSING, type GlbDims } from './dressing';
import { buildListeningBooth } from './booth';
import { buildFoldHangar } from './hangar';
import { buildArcadeHall } from './arcade';
import { buildOfficeHQ } from './office';
import { buildClockTower, buildWaterTower } from './towers';
import { buildAIWorkshop, buildJapanSignpost, buildPostOffice } from './landmarks';

export type { Building } from './types';

/**
 * GLB landmarks normalise so their LARGEST dimension ≈ this — not their height.
 * Normalising by height alone stretches a low, wide asset (e.g. low-poly-house
 * is 8.7×2.4×8.5) into a giant box; the max dimension keeps proportions.
 */
const GLB_MAX_DIM = 8;

type GlbBuilding = Extract<PoiBuilding, AssetKey>;

const PROCEDURAL: Record<Exclude<PoiBuilding, GlbBuilding>, Builder> = {
  'listening-booth': buildListeningBooth,
  'fold-hangar': buildFoldHangar,
  'arcade-hall': buildArcadeHall,
  'office-hq': buildOfficeHQ,
  'clock-tower': buildClockTower,
  'water-tower': buildWaterTower,
  'ai-workshop': buildAIWorkshop,
  'post-office': buildPostOffice,
  'japan-signpost': buildJapanSignpost,
};

function isProcedural(kind: PoiBuilding): kind is Exclude<PoiBuilding, GlbBuilding> {
  return kind in PROCEDURAL;
}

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

/** Highest vertex of `model`, in its parent's space (e.g. a mast tip). */
function peakOf(model: THREE.Object3D): { x: number; y: number; z: number } {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const best = new THREE.Vector3(0, -Infinity, 0);
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (v.y > best.y) best.copy(v);
    }
  });
  return { x: best.x, y: best.y, z: best.z };
}

function createGlbBuilding(kind: GlbBuilding, assets: AssetLibrary): Building {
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

  const dims: GlbDims = {
    minX: box0.min.x * s,
    maxX: box0.max.x * s,
    minZ: box0.min.z * s,
    maxZ: box0.max.z * s,
    height: size0.y * s,
    peak: peakOf(model),
  };
  const dress = DRESSING[kind];
  let update: ((time: number) => void) | undefined;
  if (dress) {
    const kit = createKit(hashSeed(kind));
    update = dress(kit, dims);
    root.add(buildKit(kit).object);
  }

  const { radius, height } = measure(root);
  // Solid core: the model's own footprint (its pad included), not the dressing.
  const collider = Math.max(dims.maxX - dims.minX, dims.maxZ - dims.minZ) / 2;
  return { object: root, radius, height, collider, update };
}

function createProceduralBuilding(kind: Exclude<PoiBuilding, GlbBuilding>): Building {
  const kit = createKit(hashSeed(kind));
  const { collider, update } = PROCEDURAL[kind](kit);
  const built = buildKit(kit);
  built.object.name = kind;
  return { object: built.object, radius: built.radius, height: built.height, collider, update };
}

/** The landmark building for `kind`, at world scale, centred on its local origin. */
export function createBuilding(kind: PoiBuilding, assets: AssetLibrary): Building {
  return isProcedural(kind) ? createProceduralBuilding(kind) : createGlbBuilding(kind, assets);
}
