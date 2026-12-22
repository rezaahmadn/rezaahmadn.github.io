/**
 * lotMarker.ts — four amber corners around one lot, showing which building the
 * radio is talking about (PRD §7.1).
 *
 * They run along the outside of the lot's kerb, an octagon turned with the
 * building (world/groundPaint.ts), where the ground is level and no grass
 * grows. One mesh for the whole world: it moves to the active lot.
 */

import * as THREE from 'three';
import { SITE_LOT_RADIUS } from '../config';
import type { GroundSample } from '../types';

const EIGHTH = Math.PI / 4;
/** Distance from the centre to the inner and outer edge of a corner's band. */
const INNER = SITE_LOT_RADIUS;
const OUTER = INNER + 0.32;
/** How far a corner reaches along the sides next to it. */
const HOOK = 1;
const LIFT = 0.05;
/**
 * The band is drawn as if this much nearer to the camera, so blades of grass
 * that lean over it do not cut it up. Buildings are further in front than this.
 */
const DEPTH_BIAS = 0.7;
const COLOR = 0xffb733;

export interface LotMarker {
  /** Lay the corners around a lot. */
  moveTo(x: number, z: number, yaw: number): void;
  /** 0 hides the marker. */
  setStrength(strength: number): void;
}

/** One corner's band as pairs of inner and outer xz points, around a side facing `angle`. */
function cornerBand(angle: number): [number, number][] {
  const half = Math.tan(EIGHTH / 2);
  /** `along` a side facing `a`, at distance `out` from the centre. */
  const at = (a: number, out: number, along: number): [number, number] => [
    Math.sin(a) * out + Math.cos(a) * along,
    Math.cos(a) * out - Math.sin(a) * along,
  ];
  const hookEnd = INNER * half - HOOK;
  return [INNER, OUTER]
    .map((out) => [
      at(angle - EIGHTH, out, hookEnd),
      at(angle, out, -out * half),
      at(angle, out, 0),
      at(angle, out, out * half),
      at(angle + EIGHTH, out, -hookEnd),
    ])
    .reduce<[number, number][]>((pairs, line, side) => {
      line.forEach((p, i) => (pairs[2 * i + side] = p));
      return pairs;
    }, []);
}

export function createLotMarker(
  scene: THREE.Scene,
  sampleGround: (x: number, z: number) => GroundSample,
): LotMarker {
  const bands = [1, 3, 5, 7].map((i) => cornerBand(i * EIGHTH));
  const flat = bands.flat();
  const index: number[] = [];
  let first = 0;
  for (const band of bands) {
    for (let i = first; i + 3 < first + band.length; i += 2) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    first += band.length;
  }
  const position = new THREE.BufferAttribute(new Float32Array(flat.length * 3), 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setIndex(index);

  const material = new THREE.MeshBasicMaterial({
    color: COLOR,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      mvPosition.xyz -= normalize(mvPosition.xyz) * ${DEPTH_BIAS.toFixed(2)};
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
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
      material.opacity = strength;
    },
  };
}
