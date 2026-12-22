/**
 * lotMarker.ts — four corner brackets on the ground around one lot, showing
 * which building the radio is talking about (PRD §7.1). One mesh for the whole
 * world: it moves to the active lot and drapes over the ground there.
 */

import * as THREE from 'three';
import type { GroundSample } from '../types';

/** Half the side of the square; its corners clear the props, which stay inside the lot circle. */
const HALF = 5.7;
const ARM = 1.7;
const THICKNESS = 0.2;
const STEPS = 5;
const LIFT = 0.09;
const COLOR = 0xffc15e;
const MAX_OPACITY = 0.9;

export interface LotMarker {
  /** Drape the brackets around a lot. */
  moveTo(x: number, z: number, yaw: number): void;
  /** 0 hides the marker. */
  setStrength(strength: number): void;
}

/** Bracket outline on a flat lot, as quads of xz corners. */
function bracketQuads(): Array<[number, number][]> {
  const quads: Array<[number, number][]> = [];
  const step = ARM / STEPS;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let i = 0; i < STEPS; i++) {
        const from = HALF - i * step;
        const to = from - step;
        const outer = HALF;
        const inner = HALF - THICKNESS;
        const alongX: [number, number][] = [[from, outer], [to, outer], [to, inner], [from, inner]];
        const alongZ: [number, number][] = [[outer, from], [outer, to], [inner, to], [inner, from]];
        for (const q of [alongX, alongZ]) quads.push(q.map(([x, z]) => [x * sx, z * sz]));
      }
    }
  }
  return quads;
}

export function createLotMarker(
  scene: THREE.Scene,
  sampleGround: (x: number, z: number) => GroundSample,
): LotMarker {
  const flat = bracketQuads().flat();
  const position = new THREE.BufferAttribute(new Float32Array(flat.length * 3), 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  const index: number[] = [];
  for (let i = 0; i < flat.length; i += 4) index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  geometry.setIndex(index);

  const material = new THREE.MeshBasicMaterial({
    color: COLOR,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'lot-marker';
  mesh.visible = false;
  scene.add(mesh);

  return {
    moveTo(x, z, yaw) {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      flat.forEach(([fx, fz], i) => {
        const wx = x + fx * cos + fz * sin;
        const wz = z - fx * sin + fz * cos;
        position.setXYZ(i, wx, sampleGround(wx, wz).height + LIFT, wz);
      });
      position.needsUpdate = true;
      geometry.computeBoundingSphere();
    },
    setStrength(strength) {
      mesh.visible = strength > 0.01;
      material.opacity = strength * MAX_OPACITY;
    },
  };
}
