/**
 * houses.ts — three small kampung houses, modelled with the building kit.
 *
 * Plain neighbours for the project buildings: one storey, about 4.5 units wide, no
 * glow and no signs. Roofs are courses of tiles because the roof is most of what the
 * camera sees. The front faces +Z. Walls are painted in WALL, which the scenery
 * replaces with a colour per house.
 *
 * Each house is drawn twice from the same plan: whole, as one closed shape, and in
 * pieces that look the same while they stand together but can fall apart (ruins.ts).
 */

import * as THREE from 'three';
import { createKit, type At, type Kit, type Shapes } from '../buildings/kit';
import { P } from '../buildings/palette';
import { beam } from '../buildings/props';
import { makeRng } from '../../util/rng';

/** Pure white marks a surface that takes the house's own paint. */
export const WALL = new THREE.Color(1, 1, 1);

const TILE = new THREE.Color(0xa9603f);
const TILE_OLD = new THREE.Color(0x8d5440);
const RIDGE = new THREE.Color(0xd9b99a);
const ZINC = new THREE.Color(0x93a0a3);
const STONE = new THREE.Color(0x7d6a5a);
const FLOOR = new THREE.Color(0xa65a45);
const SHUTTER = new THREE.Color(0x3f6f62);

const BRICK = new THREE.Color(0x9c5a41);

const WALL_H = 1.9;
/** Walls go below the ground so a slope never opens a gap under the house. */
const FOOT = 0.7;

/**
 * What a piece does when its house comes down: `base` stays, `heap` rises out of it,
 * `wall` and `post` tip over, `roof` drops.
 */
export type Role = 'base' | 'heap' | 'wall' | 'post' | 'roof';

/** Where a plan draws to: one kit for a whole house, or a new kit for every piece. */
interface Draft {
  readonly broken: boolean;
  piece(role: Role): Kit;
}

interface Slope {
  width: number;
  /** Width at the top; the same as `width` unless the roof is hipped. */
  top?: number;
  run: number;
  rise: number;
  color: THREE.Color;
  courses?: number;
}

/** One roof slope of overlapping tile courses, falling from `at` toward local +Z, in `parts` side by side. */
function tiles(d: Draft, at: At, { width, top = width, run, rise, color, courses = 7 }: Slope, parts: number): Kit[] {
  const n = d.broken ? parts : 1;
  const kits = Array.from({ length: n }, () => d.piece('roof'));
  const frames = kits.map((k) => k.frame(at));
  const step = run / courses;
  const pitch = Math.atan2(rise, run);
  const length = Math.hypot(run, rise) / courses;
  for (let i = 0; i < courses; i++) {
    const t = (i + 0.5) / courses;
    const w = top + (width - top) * Math.min(1, (i + 1) / courses);
    const tone = kits[0].vary(color, 0.09);
    frames.forEach((f, p) => {
      f.box(w / n, 0.09, length * 1.25, tone, { x: ((p + 0.5) / n - 0.5) * w, y: -rise * t, z: step * (i + 0.5), rx: pitch - 0.07 });
    });
  }
  return kits;
}

/** Gable roof with its ridge along X, centred on `at` at eaves height. */
function gable(d: Draft, w: number, depth: number, rise: number, color: THREE.Color, at: At): void {
  const over = 0.38;
  const run = depth / 2 + over;
  const drop = (rise * run) / (depth / 2);
  for (const x of [-1, 1]) {
    const f = d.piece('wall').frame(at);
    f.prism([[-depth / 2, 0], [depth / 2, 0], [0, rise]], 0.12, WALL, { x: x * (w / 2 - 0.06), ry: Math.PI / 2 });
    f.box(0.05, 0.42, 0.5, P.woodDark, { x: x * (w / 2 + 0.01), y: rise * 0.25 });
  }
  const m = { ...at, y: (at.y ?? 0) + rise + 0.05 };
  const slope = { width: w + 2 * over, run, rise: drop, color };
  const front = tiles(d, m, slope, 3);
  tiles(d, { ...m, ry: (at.ry ?? 0) + Math.PI }, slope, 3);
  const long = w + 2 * over + 0.1;
  front.forEach((k, p) => {
    const n = front.length;
    k.frame(at).bevelBox(long / n, 0.17, 0.26, 0.05, RIDGE, { x: ((p + 0.5) / n - 0.5) * long, y: rise + 0.03 });
  });
}

/** Hipped roof with pale ridges: stepped courses when whole, four slopes when it breaks. */
function hip(d: Draft, w: number, depth: number, rise: number, color: THREE.Color, y: number): void {
  const over = 0.45;
  const w0 = w + 2 * over;
  const d0 = depth + 2 * over;
  const ridge = (w0 - d0) / 2;
  const corner = (k: Shapes, sx: number, sz: number): void =>
    beam(k, [(sx * w0) / 2, y + 0.02, (sz * d0) / 2], [sx * ridge, y + rise, 0], 0.15, RIDGE);
  if (d.broken) {
    const at = { y: y + rise };
    const long = { width: w0, top: ridge * 2, run: d0 / 2, rise, color };
    const [left, right] = tiles(d, at, long, 2);
    tiles(d, { ...at, ry: Math.PI }, long, 2);
    for (const k of [left, right]) k.bevelBox(ridge + 0.12, 0.17, 0.24, 0.05, RIDGE, { x: (k === left ? -1 : 1) * (ridge / 2 + 0.06), y: y + rise - 0.1 });
    for (const sx of [-1, 1]) {
      const [end] = tiles(d, { ...at, x: sx * ridge, ry: (sx * Math.PI) / 2 }, { width: d0, top: 0.1, run: (w0 - 2 * ridge) / 2, rise, color }, 1);
      corner(end, sx, 1);
      corner(end, sx, -1);
    }
    return;
  }
  const k = d.piece('roof');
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
  k.bevelBox(ridge * 2 + 0.25, 0.17, 0.24, 0.05, RIDGE, { y: y + rise - 0.1 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) corner(k, sx, sz);
}

/** Thickness of a wall that has come apart. */
const THICK = 0.17;

/**
 * The four walls around `at`. Returns the kit that carries the wall at (x, z), for the
 * windows and doors in it.
 */
function walls(d: Draft, w: number, depth: number, at: { x?: number; z: number }): (x: number, z: number) => Kit {
  const { x: cx = 0, z: cz } = at;
  if (!d.broken) {
    const k = d.piece('wall');
    k.box(w, WALL_H + FOOT, depth, WALL, { ...at, y: -FOOT });
    k.box(w + 0.08, 0.42 + FOOT, depth + 0.08, STONE, { ...at, y: -FOOT });
    return () => k;
  }
  const base = d.piece('base');
  base.box(w + 0.08, 0.1 + FOOT, depth + 0.08, STONE, { ...at, y: -FOOT });
  base.box(w - 0.2, 0.03, depth - 0.2, FLOOR, { ...at, y: 0.1 });
  heap(d.piece('heap'), w, depth, cx, cz);

  const slabs: Array<{ kit: Kit; x: number; z: number }> = [];
  const side = (length: number, parts: number, x: number, z: number, ry: number): void => {
    const lean = [0.24, -0.2, 0.16];
    for (let i = 0; i < parts; i++) {
      const [a, b] = [i, i + 1].map((e) => (e / parts - 0.5) * length);
      // The cracks between slabs slant; the outer edges are the corners of the house.
      const [ta, tb] = [i, i + 1].map((e) => (e === 0 || e === parts ? 0 : lean[(e - 1) % 3]));
      const kit = d.piece('wall');
      const f = kit.frame({ x: cx + x, z: cz + z, ry });
      f.prism([[a - ta, 0.06], [b - tb, 0.06], [b + tb, WALL_H], [a + ta, WALL_H]], THICK, WALL, { z: -THICK / 2 });
      f.prism([[a - ta, 0.06], [b - tb, 0.06], [b - tb * 0.55, 0.42], [a - ta * 0.55, 0.42]], THICK + 0.05, STONE, { z: -THICK / 2 });
      const mid = (a + b) / 2;
      slabs.push({ kit, x: cx + x + mid * Math.cos(ry), z: cz + z - mid * Math.sin(ry) });
    }
  };
  side(w, 3, 0, depth / 2, 0);
  side(w, 3, 0, -depth / 2, Math.PI);
  side(depth, 2, w / 2, 0, Math.PI / 2);
  side(depth, 2, -w / 2, 0, -Math.PI / 2);
  return (x, z) =>
    slabs.reduce((best, s) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(best.x - x, best.z - z) ? s : best)).kit;
}

/** Height of the heap that a house leaves behind, in the middle. */
export const HEAP = 0.62;

/** A mound of broken wall and brick with lumps in it. */
function heap(k: Kit, w: number, depth: number, x: number, z: number): void {
  const rng = makeRng(5);
  const [rx, rz] = [w * 0.52, depth * 0.6];
  const dirt = STONE.clone().lerp(P.plaster, 0.35);
  k.cyl(0.55, 1, HEAP * 0.62, 9, dirt, { x, z, sx: rx, sz: rz });
  k.cyl(0.35, 0.62, HEAP * 0.38, 7, dirt.clone().multiplyScalar(1.1), { x: x + 0.15, z, y: HEAP * 0.6, sx: rx, sz: rz, ry: 0.4 });
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.95;
    const size = 0.16 + rng() * 0.26;
    k.box(size * 1.5, size * 0.6, size, [BRICK, WALL, STONE, TILE][i % 4], {
      x: x + Math.cos(a) * r * rx,
      z: z + Math.sin(a) * r * rz,
      y: HEAP * (1 - r * r) * 0.85,
      rx: rng() - 0.5,
      ry: rng() * 3,
      rz: rng() - 0.5,
    });
  }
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
function gableHouse(d: Draft): void {
  const w = 4.4;
  const depth = 3;
  const wall = walls(d, w, depth, { z: -0.4 });
  gable(d, w, depth, 1.05, TILE, { y: WALL_H, z: -0.4 });
  terrace(d.piece('base'), 2.5, 1.3, { x: -0.95, z: 1.72 });
  tiles(d, { x: -0.95, y: WALL_H + 0.02, z: 1.08 }, { width: 2.8, run: 1.42, rise: 0.42, color: TILE, courses: 3 }, 2);
  for (const x of [-2.05, 0.15]) d.piece('post').box(0.13, 1.5, 0.13, P.white, { x, y: 0.16, z: 2.2 });
  door(wall(-0.45, 1.1), -0.45, 1.1, P.wood);
  window(wall(-1.5, 1.1), { x: -1.5, z: 1.1 }, 0.8);
  window(wall(1.3, 1.1), { x: 1.3, z: 1.1 }, 1.15);
  const across = d.broken ? 0.3 : -0.4; // not across the crack
  window(wall(2.2, across), { x: 2.2, z: across, ry: Math.PI / 2 });
  window(wall(-2.2, across), { x: -2.2, z: across, ry: -Math.PI / 2 });
  tvAntenna(d.piece('post'), 1.2, WALL_H + 0.8, -0.5);
}

/** Limasan: hipped roof over a deep front terrace on four posts. */
function hipHouse(d: Draft): void {
  const w = 4.4;
  const wall = walls(d, w, 2.7, { z: -0.75 });
  terrace(d.piece('base'), w, 1.4, { z: 1.25 });
  if (d.broken) {
    for (const z of [-2, 2]) d.piece('post').box(w + 0.1, 0.22, 0.2, P.white, { y: WALL_H - 0.16, z });
  } else {
    d.piece('roof').box(w + 0.1, 0.22, 4.2, P.white, { y: WALL_H - 0.16 });
  }
  hip(d, w, 4.2, 1.35, TILE_OLD, WALL_H);
  for (const x of [-2.05, -0.72, 0.72, 2.05]) {
    const k = d.piece('post');
    k.box(0.14, WALL_H - 0.3, 0.14, P.white, { x, y: 0.16, z: 1.82 });
    k.box(0.26, 0.45, 0.26, STONE, { x, y: 0.16, z: 1.82 });
  }
  for (const x of [-1.38, 1.38]) d.piece('post').box(1.2, 0.07, 0.07, P.white, { x, y: 0.6, z: 1.82 });
  door(wall(0, 0.6), 0, 0.6, SHUTTER);
  window(wall(-1.35, 0.6), { x: -1.35, z: 0.6 }, 1);
  window(wall(1.35, 0.6), { x: 1.35, z: 0.6 }, 1);
  const across = d.broken ? -0.1 : -0.9;
  window(wall(2.2, across), { x: 2.2, z: across, ry: Math.PI / 2 });
  window(wall(-2.2, across), { x: -2.2, z: across, ry: -Math.PI / 2 });
}

/** Gable end to the street, a zinc carport beside it and an orange water tank behind. */
function carportHouse(d: Draft): void {
  const w = 2.9;
  const depth = 3.9;
  const x = -0.85;
  const wall = walls(d, w, depth, { x, z: -0.1 });
  gable(d, depth, w, 1.1, TILE, { x, y: WALL_H, z: -0.1, ry: Math.PI / 2 });
  const base = d.piece('base');
  terrace(base, 1.5, 0.7, { x: x - 0.6, z: 2.15 });
  door(wall(x - 0.6, 1.85), x - 0.6, 1.85, P.woodPale);
  window(wall(x + 0.7, 1.85), { x: x + 0.7, z: 1.85 }, 1);
  d.piece('roof').box(1.7, 0.05, 1, P.white, { x: x - 0.5, y: 1.72, z: 2.2, rx: 0.12 });
  window(wall(x - w / 2, -0.9), { x: x - w / 2, z: d.broken ? -1 : -0.4, ry: -Math.PI / 2 }, 1.1);

  base.box(1.8, 0.1 + FOOT, 3.6, P.concreteMid, { x: 1.55, y: -FOOT, z: 0.2 });
  for (const z of [-1.4, 1.8]) d.piece('post').box(0.1, 1.62, 0.1, P.gunmetal, { x: 2.3, y: 0.1, z });
  const sheets = [d.piece('roof'), d.piece('roof')];
  for (let i = 0; i < 6; i++) {
    sheets[i < 3 ? 0 : 1].box(1.9, 0.06, 0.6, sheets[0].vary(ZINC, 0.07), { x: 1.5, y: 1.74, z: -1.4 + i * 0.64, rz: -0.07 });
  }
  const tower = d.piece('post');
  for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
    tower.box(0.08, 2.5, 0.08, P.gunmetal, { x: 1.6 + dx, z: -2.05 + dz });
  }
  tower.box(1, 0.08, 1, P.woodDark, { x: 1.6, y: 2.5, z: -2.05 });
  const tank = d.piece('roof');
  tank.cyl(0.4, 0.42, 0.75, 8, P.orange, { x: 1.6, y: 2.58, z: -2.05 });
  tank.cyl(0.16, 0.38, 0.14, 8, P.orange, { x: 1.6, y: 3.33, z: -2.05 });
}

const PLANS = {
  'house-gable': { seed: 11, draw: gableHouse },
  'house-hip': { seed: 12, draw: hipHouse },
  'house-carport': { seed: 13, draw: carportHouse },
};
export type HouseName = keyof typeof PLANS;
export const HOUSE_NAMES = Object.keys(PLANS) as HouseName[];

/** A fresh kit with the whole house; the caller builds and instances it. */
export function houseKit(name: HouseName): Kit {
  const k = createKit(PLANS[name].seed);
  PLANS[name].draw({ broken: false, piece: () => k });
  return k;
}

/** The same house as the pieces it falls into. */
export function housePieces(name: HouseName): Array<{ role: Role; kit: Kit }> {
  const pieces: Array<{ role: Role; kit: Kit }> = [];
  const { seed, draw } = PLANS[name];
  draw({
    broken: true,
    piece(role) {
      const kit = createKit(seed + pieces.length);
      pieces.push({ role, kit });
      return kit;
    },
  });
  return pieces;
}
