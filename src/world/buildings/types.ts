/**
 * types.ts — the contract between building builders and the POI system.
 */

import type * as THREE from 'three';
import type { Kit } from './kit';

/** What a procedural builder reports after adding its geometry to a kit. */
export interface BuilderResult {
  /** Radius of the solid core the tank collides with (props outside are drive-through). */
  collider: number;
  /**
   * Where each clue of the site's Place (data/places.ts) stands, in the same
   * order: a point on the prop, building space. The popup pins its numbers here.
   */
  clues: ReadonlyArray<readonly [x: number, y: number, z: number]>;
  /** Idle animation, called every frame with the elapsed time in seconds. */
  update?: (time: number) => void;
}

export type Builder = (k: Kit) => BuilderResult;

/** A ready-to-place building: local origin = ground at its centre, +Y up. */
export interface Building {
  object: THREE.Object3D;
  /** Highest point (local y) — label anchor and the shell hit ceiling. */
  height: number;
  /** Largest xz distance of any geometry from the origin (any yaw) — the lot. */
  radius: number;
  collider: number;
  clues: readonly THREE.Vector3[];
  update?: (time: number) => void;
}
