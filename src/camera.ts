/**
 * camera.ts — pure follow camera rig (PRD §5, Camera).
 *
 * Small-FOV isometric feel: the camera trails the target by a fixed world-space
 * offset and eases toward it every frame, always looking at the target. The FOV
 * itself is set in main (CAMERA_FOV); this rig only handles position + aim.
 * The target's height is followed on a slow spring of its own, so rocks and bumps
 * rock the tank and not the picture.
 */

import * as THREE from 'three';
import { CAMERA_OFFSET, CAMERA_LERP, CAMERA_HEIGHT_TIME } from './config';
import type { CameraRig } from './types';

/** `zoom` scales the follow distance (1 = normal play; >1 only for ?showcase). */
export function createCameraRig(camera: THREE.PerspectiveCamera, zoom = 1): CameraRig {
  const offset = new THREE.Vector3(
    CAMERA_OFFSET.x,
    CAMERA_OFFSET.y,
    CAMERA_OFFSET.z,
  ).multiplyScalar(zoom);
  // Scratch vector reused each frame — no per-frame allocation.
  const desired = new THREE.Vector3();
  const focus = new THREE.Vector3();
  let climb = 0;
  let started = false;

  return {
    update(dt: number, target: THREE.Vector3): void {
      // desired = target + fixed offset
      if (!started) focus.y = target.y;
      started = true;
      // Critically damped: settles in about twice CAMERA_HEIGHT_TIME, without overshoot.
      const rate = 2 / CAMERA_HEIGHT_TIME;
      const behind = focus.y - target.y;
      const push = (climb + rate * behind) * dt;
      const decay = Math.exp(-rate * dt);
      climb = (climb - rate * push) * decay;
      focus.set(target.x, target.y + (behind + push) * decay, target.z);
      desired.copy(focus).add(offset);

      // Frame-rate-aware approximation of an exponential ease toward `desired`.
      // At 60fps (dt ≈ 1/60) alpha ≈ CAMERA_LERP, matching the plain lerp feel;
      // longer frames ease proportionally more so behaviour stays stable.
      const alpha = 1 - Math.pow(1 - CAMERA_LERP, Math.max(dt, 0) * 60);
      camera.position.lerp(desired, alpha);

      camera.lookAt(focus);
    },
  };
}
