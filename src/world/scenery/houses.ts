/**
 * houses.ts — three small kampung houses, modelled with the building kit.
 *
 * Plain neighbours for the project buildings: one storey, about 4.5 units wide, no
 * glow and no signs. Roofs are courses of tiles because the roof is most of what the
 * camera sees. The front faces +Z. Walls are painted in WALL, which the scenery
 * replaces with a colour per house.
 */

import * as THREE from 'three';
import { createKit, type At, type Kit, type Shapes } from '../buildings/kit';
import { P } from '../buildings/palette';
import { beam } from '../buildings/props';

/** Pure white marks a surface that takes the house's own paint. */
export const WALL = new THREE.Color(1, 1, 1);

const TILE = new THREE.Color(0xa9603f);
const TILE_OLD = new THREE.Color(0x8d5440);
const RIDGE = new THREE.Color(0xd9b99a);
const ZINC = new THREE.Color(0x93a0a3);
const STONE = new THREE.Color(0x7d6a5a);
const FLOOR = new THREE.Color(0xa65a45);
const SHUTTER = new THREE.Color(0x3f6f62);

const WALL_H = 1.9;
/** Walls go below the ground so a slope never opens a gap under the house. */
const FOOT = 0.7;

/** One roof slope of overlapping tile courses, falling from `at` toward local +Z. */
function tiles(k: Kit, at: At, width: number, run: number, rise: number, color: THREE.Color, courses = 7): void {
  const f = k.frame(at);
  const step = run / courses;
  const pitch = Math.atan2(rise, run);
  const length = Math.hypot(run, rise) / courses;
  for (let i = 0; i < courses; i++) {
    const t = (i + 0.5) / courses;
    f.box(width, 0.09, length * 1.25, k.vary(color, 0.09), { y: -rise * t, z: step * (i + 0.5), rx: pitch - 0.07 });
  }
}

/** Gable roof with its ridge along X, centred on `at` at eaves height. */
function gable(k: Kit, w: number, d: number, rise: number, color: THREE.Color, at: At): void {
  const over = 0.38;
  const run = d / 2 + over;
  const drop = (rise * run) / (d / 2);
  const f = k.frame(at);
  for (const x of [-1, 1]) {
    f.prism([[-d / 2, 0], [d / 2, 0], [0, rise]], 0.12, WALL, { x: x * (w / 2 - 0.06), ry: Math.PI / 2 });
    f.box(0.05, 0.42, 0.5, P.woodDark, { x: x * (w / 2 + 0.01), y: rise * 0.25 });
  }
  const m = { ...at, y: (at.y ?? 0) + rise + 0.05 };
  tiles(k, m, w + 2 * over, run, drop, color);
  tiles(k, { ...m, ry: (at.ry ?? 0) + Math.PI }, w + 2 * over, run, drop, color);
  f.bevelBox(w + 2 * over + 0.1, 0.17, 0.26, 0.05, RIDGE, { y: rise + 0.03 });
}

/** Hipped roof of stepped courses with pale ridges. */
function hip(k: Kit, w: number, d: number, rise: number, color: THREE.Color, y: number): void {
  const over = 0.45;
  const w0 = w + 2 * over;
  const d0 = d + 2 * over;
  const top = 0.12;
  const courses = 7;
  const at = (t: number): number => (d0 - top) * t;
  for (let i = 0; i < courses; i++) {
    const t = i / courses;
    const u = (i + 1) / courses;
    k.frustum(w0 - at(t), d0 - at(t), w0 - at(u) + 0.1, d0 - at(u) + 0.1, rise / courses, k.vary(color, 0.09), {
      y: y + rise * t - 0.04,
    });
  }
  const ridge = (w0 - d0) / 2;
  k.bevelBox(ridge * 2 + 0.25, 0.17, 0.24, 0.05, RIDGE, { y: y + rise - 0.1 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      beam(k, [(sx * w0) / 2, y + 0.02, (sz * d0) / 2], [sx * ridge, y + rise, 0], 0.15, RIDGE);
    }
  }
}

function walls(k: Shapes, w: number, d: number, at: At = {}): void {
  k.box(w, WALL_H + FOOT, d, WALL, { ...at, y: -FOOT });
  k.box(w + 0.08, 0.42 + FOOT, d + 0.08, STONE, { ...at, y: -FOOT });
}

/** Window with a frame, two panes and a sill, on a wall that faces local +Z. */
function window(k: Shapes, at: At, w = 0.9, h = 0.8): void {
  const f = (dx: number, y: number, dz: number): At => ({ ...at, x: (at.x ?? 0) + dx * Math.cos(at.ry ?? 0) + dz * Math.sin(at.ry ?? 0), y: (at.y ?? 0.72) + y, z: (at.z ?? 0) - dx * Math.sin(at.ry ?? 0) + dz * Math.cos(at.ry ?? 0) });
  k.box(w, h, 0.08, P.white, f(0, 0, 0.02));
  k.box(w * 0.42, h - 0.14, 0.06, P.glassDark, f(-w * 0.23, 0.07, 0.05));
  k.box(w * 0.42, h - 0.14, 0.06, P.glassDark, f(w * 0.23, 0.07, 0.05));
  k.box(w + 0.16, 0.07, 0.2, P.white, f(0, -0.07, 0.07));
}

function door(k: Shapes, x: number, z: number, color: THREE.Color): void {
  k.box(0.86, 1.52, 0.08, P.woodDark, { x, y: 0.12, z: z + 0.02 });
  k.box(0.66, 1.4, 0.08, color, { x, y: 0.14, z: z + 0.05 });
}

/** Terrace slab with two steps' worth of foundation. */
function terrace(k: Shapes, w: number, d: number, at: At): void {
  k.box(w, 0.16 + FOOT, d, P.concrete, { ...at, y: -FOOT });
  k.box(w - 0.16, 0.03, d - 0.16, FLOOR, { ...at, y: 0.16 });
}

function tvAntenna(k: Shapes, x: number, y: number, z: number): void {
  k.box(0.05, 0.95, 0.05, P.steel, { x, y, z });
  k.box(0.9, 0.04, 0.04, P.steelLight, { x, y: y + 0.85, z });
  for (const [dx, len] of [[-0.4, 0.62], [-0.13, 0.5], [0.13, 0.42], [0.4, 0.32]]) {
    k.box(0.04, 0.04, len, P.steelLight, { x: x + dx, y: y + 0.87, z });
  }
}

/** Ridge along the street, terrace on the left half under its own lean-to. */
function gableHouse(k: Kit): void {
  const w = 4.4;
  const d = 3;
  walls(k, w, d, { z: -0.4 });
  gable(k, w, d, 1.05, TILE, { y: WALL_H, z: -0.4 });
  terrace(k, 2.5, 1.3, { x: -0.95, z: 1.72 });
  tiles(k, { x: -0.95, y: WALL_H + 0.02, z: 1.08 }, 2.8, 1.42, 0.42, TILE, 3);
  for (const x of [-2.05, 0.15]) k.box(0.13, 1.5, 0.13, P.white, { x, y: 0.16, z: 2.2 });
  door(k, -0.45, 1.1, P.wood);
  window(k, { x: -1.5, z: 1.1 }, 0.8);
  window(k, { x: 1.3, z: 1.1 }, 1.15);
  window(k, { x: 2.2, z: -0.4, ry: Math.PI / 2 });
  window(k, { x: -2.2, z: -0.4, ry: -Math.PI / 2 });
  tvAntenna(k, 1.2, WALL_H + 0.8, -0.5);
}

/** Limasan: hipped roof over a deep front terrace on four posts. */
function hipHouse(k: Kit): void {
  const w = 4.4;
  const d = 2.7;
  walls(k, w, d, { z: -0.75 });
  terrace(k, w, 1.4, { z: 1.25 });
  k.box(w + 0.1, 0.22, 4.2, P.white, { y: WALL_H - 0.16 });
  hip(k, w, 4.2, 1.35, TILE_OLD, WALL_H);
  for (const x of [-2.05, -0.72, 0.72, 2.05]) {
    k.box(0.14, WALL_H - 0.3, 0.14, P.white, { x, y: 0.16, z: 1.82 });
    k.box(0.26, 0.45, 0.26, STONE, { x, y: 0.16, z: 1.82 });
  }
  for (const x of [-1.38, 1.38]) k.box(1.2, 0.07, 0.07, P.white, { x, y: 0.6, z: 1.82 });
  door(k, 0, 0.6, SHUTTER);
  window(k, { x: -1.35, z: 0.6 }, 1);
  window(k, { x: 1.35, z: 0.6 }, 1);
  window(k, { x: 2.2, z: -0.9, ry: Math.PI / 2 });
  window(k, { x: -2.2, z: -0.9, ry: -Math.PI / 2 });
}

/** Gable end to the street, a zinc carport beside it and an orange water tank behind. */
function carportHouse(k: Kit): void {
  const w = 2.9;
  const d = 3.9;
  const x = -0.85;
  walls(k, w, d, { x, z: -0.1 });
  gable(k, d, w, 1.1, TILE, { x, y: WALL_H, z: -0.1, ry: Math.PI / 2 });
  terrace(k, 1.5, 0.7, { x: x - 0.6, z: 2.15 });
  door(k, x - 0.6, 1.85, P.woodPale);
  window(k, { x: x + 0.7, z: 1.85 }, 1);
  k.box(1.7, 0.05, 1, P.white, { x: x - 0.5, y: 1.72, z: 2.2, rx: 0.12 });
  window(k, { x: x - w / 2, z: -0.4, ry: -Math.PI / 2 }, 1.1);

  k.box(1.8, 0.1 + FOOT, 3.6, P.concreteMid, { x: 1.55, y: -FOOT, z: 0.2 });
  for (const z of [-1.4, 1.8]) k.box(0.1, 1.62, 0.1, P.gunmetal, { x: 2.3, y: 0.1, z });
  for (let i = 0; i < 6; i++) {
    k.box(1.9, 0.06, 0.6, k.vary(ZINC, 0.07), { x: 1.5, y: 1.74, z: -1.4 + i * 0.64, rz: -0.07 });
  }
  for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
    k.box(0.08, 2.5, 0.08, P.gunmetal, { x: 1.6 + dx, z: -2.05 + dz });
  }
  k.box(1, 0.08, 1, P.woodDark, { x: 1.6, y: 2.5, z: -2.05 });
  k.cyl(0.4, 0.42, 0.75, 8, P.orange, { x: 1.6, y: 2.58, z: -2.05 });
  k.cyl(0.16, 0.38, 0.14, 8, P.orange, { x: 1.6, y: 3.33, z: -2.05 });
}

/** A fresh kit per house; the caller builds and instances it. */
export function houseKits(): Record<'house-gable' | 'house-hip' | 'house-carport', Kit> {
  const build = (seed: number, draw: (k: Kit) => void): Kit => {
    const k = createKit(seed);
    draw(k);
    return k;
  };
  return {
    'house-gable': build(11, gableHouse),
    'house-hip': build(12, hipHouse),
    'house-carport': build(13, carportHouse),
  };
}
