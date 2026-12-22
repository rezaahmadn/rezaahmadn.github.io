/**
 * boards.ts — name boards and the outlines and placements they need: points on
 * a tilted board, regular polygons and pie slices for prisms.
 */

import * as THREE from 'three';
import type { Kit } from './kit';
import { P } from './palette';
import type { SignRequest } from './signs';
import { matrixOf, type At } from './transform';

const TAU = Math.PI * 2;
const _p = new THREE.Vector3();

/** The placement (dx, dy, dz) away from `at` along its own, possibly tilted, axes. */
export function along(at: At, dx: number, dy: number, dz = 0): At {
  _p.set(dx, dy, dz).applyMatrix4(matrixOf(at));
  return { ...at, x: _p.x, y: _p.y, z: _p.z };
}

/** A framed text board: w×h of text facing local +Z, base centred at `at`. */
export function nameBoard(
  k: Kit,
  text: string,
  w: number,
  h: number,
  at: At,
  style: SignRequest['style'],
  frame: THREE.Color = P.woodDark,
): void {
  const rim = 0.1;
  k.box(w + rim * 2, h + rim * 2, 0.16, frame, along(at, 0, -rim, -0.1));
  for (const sy of [-rim, h]) k.box(w + rim * 2, rim, 0.12, frame, along(at, 0, sy, 0.02));
  for (const sx of [-1, 1]) k.box(rim, h, 0.12, frame, along(at, (sx * (w + rim)) / 2, 0, 0.02));
  k.sign(text, w, h, at, style);
}

/** Outline of a regular polygon standing on a flat side, centred on the origin. */
export function polygon(sides: number, r: number): Array<[number, number]> {
  return Array.from({ length: sides }, (_, i): [number, number] => {
    const a = ((i + 0.5) / sides) * TAU - Math.PI / 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

/** Outline of a pie slice from 12 o'clock, `angle` radians clockwise. */
export function slice(r: number, angle: number, steps = 12): Array<[number, number]> {
  const rim = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const a = (i / steps) * angle;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  return [[0, 0], ...rim];
}
