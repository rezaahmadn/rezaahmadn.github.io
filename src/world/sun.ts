/**
 * sun.ts — the shadow-casting sun, with a shadow box that follows the view.
 *
 * Instead of one shadow map stretched over the whole map (blurry, and
 * every caster on the map drawn into it every frame), the sun's orthographic
 * shadow camera covers only the area around what the camera is looking at.
 * Buildings, trees and rocks can then all cast shadows: the shadow pass only
 * draws the casters near the view, at about twice the texel density.
 *
 * The box centre is snapped to whole shadow-map texels in light space so
 * shadows don't shimmer as the camera glides.
 */

import * as THREE from 'three';

/**
 * Direction toward the sun: low in the afternoon and right of the camera, so
 * the faces that look at the camera are lit and shadows fall across the view.
 */
const SUN_OFFSET = new THREE.Vector3(42, 38, 8);
export const SUN_DIRECTION: Readonly<THREE.Vector3> = SUN_OFFSET.clone().normalize();
/** Shadow box half-size around the view centre, at camera zoom 1 (world units). */
export const SHADOW_HALF_EXTENT = 28;

export interface SunRig {
  light: THREE.DirectionalLight;
  /** Re-centre the shadow box on `center` (world, ground level). */
  update(center: THREE.Vector3): void;
}

export function createSun(scene: THREE.Scene, mapSize: number, halfExtent = SHADOW_HALF_EXTENT): SunRig {
  const light = new THREE.DirectionalLight(0xffdfb4, 2.9);
  light.castShadow = true;
  light.shadow.mapSize.set(mapSize, mapSize);
  const cam = light.shadow.camera;
  cam.near = 1;
  cam.far = 200;
  cam.left = -halfExtent;
  cam.right = halfExtent;
  cam.top = halfExtent;
  cam.bottom = -halfExtent;
  cam.updateProjectionMatrix();
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.02;
  scene.add(light);
  scene.add(light.target);

  // Light-space axes (fixed: the sun never moves relative to the world).
  const toSun = SUN_DIRECTION;
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toSun).normalize();
  const up = new THREE.Vector3().crossVectors(toSun, right).normalize();
  const texel = (2 * halfExtent) / mapSize;
  const snapped = new THREE.Vector3();

  function update(center: THREE.Vector3): void {
    const r = center.dot(right);
    const u = center.dot(up);
    const d = center.dot(toSun);
    snapped
      .copy(right)
      .multiplyScalar(Math.round(r / texel) * texel)
      .addScaledVector(up, Math.round(u / texel) * texel)
      .addScaledVector(toSun, d);
    light.target.position.copy(snapped);
    light.position.copy(snapped).add(SUN_OFFSET);
  }

  update(new THREE.Vector3());
  return { light, update };
}
