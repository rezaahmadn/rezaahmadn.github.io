/**
 * transform.ts — placement of kit primitives and signs (shared by kit + signs).
 */

import * as THREE from 'three';

/** Where a primitive goes, relative to its kit (or part pivot). */
export interface At {
  x?: number;
  y?: number;
  z?: number;
  /** Rotations in radians, applied as yaw (ry) after tilt (rx, rz). */
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();

/** T · R(yaw after tilt) · S for a placement. */
export function matrixOf(at: At = {}): THREE.Matrix4 {
  _euler.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, 'YXZ');
  _quat.setFromEuler(_euler);
  _pos.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
  _scale.set(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1);
  return new THREE.Matrix4().compose(_pos, _quat, _scale);
}
