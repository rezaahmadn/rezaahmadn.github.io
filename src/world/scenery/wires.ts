/**
 * wires.ts — the cables that sag between neighbouring power poles, all in one mesh.
 * They are flat ribbons turned toward the camera, which never rotates. A span is
 * rebuilt while one of its poles moves.
 */

import * as THREE from 'three';
import { CAMERA_OFFSET } from '../../config';

/** What a cable needs to know about the pole that holds it. */
export interface WirePole {
  matrix: THREE.Matrix4;
  dirty: boolean;
}

/** Insulators on the crossarm of the power-pole model, in its own frame. */
const INSULATORS = [-0.52, -0.2, 0.5].map((z) => new THREE.Vector3(0.09, 5.36, z));
const SEGMENTS = 8;
const SAG = 0.055;
const HALF_WIDTH = 0.022;

const VIEW = new THREE.Vector3(CAMERA_OFFSET.x, CAMERA_OFFSET.y, CAMERA_OFFSET.z).normalize();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();
const _side = new THREE.Vector3();

export function createWires(spans: ReadonlyArray<readonly [WirePole, WirePole]>): { mesh: THREE.Mesh; update(): void } {
  const perCable = (SEGMENTS + 1) * 2;
  const perSpan = perCable * INSULATORS.length;
  const position = new THREE.BufferAttribute(new Float32Array(spans.length * perSpan * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  const index: number[] = [];
  for (let c = 0; c < spans.length * INSULATORS.length; c++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const v = c * perCable + s * 2;
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
  }

  function hang(i: number): void {
    const [from, to] = spans[i];
    let v = i * perSpan;
    for (const point of INSULATORS) {
      _a.copy(point).applyMatrix4(from.matrix);
      _b.copy(point).applyMatrix4(to.matrix);
      const sag = _a.distanceTo(_b) * SAG;
      _side.subVectors(_b, _a).cross(VIEW).setLength(HALF_WIDTH);
      for (let s = 0; s <= SEGMENTS; s++) {
        const t = s / SEGMENTS;
        _p.lerpVectors(_a, _b, t);
        _p.y -= sag * 4 * t * (1 - t);
        position.setXYZ(v++, _p.x + _side.x, _p.y + _side.y, _p.z + _side.z);
        position.setXYZ(v++, _p.x - _side.x, _p.y - _side.y, _p.z - _side.z);
      }
    }
  }

  for (let i = 0; i < spans.length; i++) hang(i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x23262b, side: THREE.DoubleSide }));
  mesh.name = 'power-lines';
  mesh.visible = spans.length > 0;
  mesh.frustumCulled = false;

  return {
    mesh,
    update() {
      for (let i = 0; i < spans.length; i++) {
        if (!spans[i][0].dirty && !spans[i][1].dirty) continue;
        hang(i);
        position.needsUpdate = true;
      }
    },
  };
}
