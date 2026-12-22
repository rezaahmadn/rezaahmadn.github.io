/**
 * towers.ts — the two tall landmarks:
 *   - Slice: a clock tower whose dials are the app's icon (a cream ring on red
 *     with one slice pulled out), with its menu bar timer under the clock and a
 *     big tomato on the roof that hops when a session ends;
 *   - pour: an open water tank that a pipe only ever fills, a heavy chain
 *     around it and a cloud above.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Kit, Shapes } from './kit';
import { nameBoard, polygon, ringPiece, roundedRect } from './boards';
import { GLOW, P } from './palette';
import { barrel, beam, bench, fence, lampPost, octPad, place } from './props';

const TAU = Math.PI * 2;

// --- Slice: clock tower ---------------------------------------------------------

const BASE_Y = 0.4;
const SHAFT_W = 2.6;
const STAGE_Y = 3.65;
const STAGE_H = 2.4;
const STAGE_W = 3.1;
const FACE_Y = STAGE_Y + STAGE_H / 2;
/** The dial is Slice's app icon: a cream ring on red, one piece pulled out of it. */
const PLATE = 2.2;
const RING_OUT = 0.8;
const RING_IN = 0.48;
const CREAM = new THREE.Color(0xfff6ee);
const MENU_BAR = new THREE.Color(0x14181f);
const ICON_RED = new THREE.Color(0xe23b3b);
/** The pulled piece runs from 12 o'clock to here, clockwise. */
const PIECE = TAU / 8;
/** How far the piece is pulled out (right, up), as a share of the ring's radius. */
const PULL = [0.13, 0.24] as const;
/** Seconds the hand takes around the dial, and for the bell after it. */
const SWEEP = 10;
const BELL = 1.6;

/** The broken ring and its pulled piece, as two outlines around the origin. */
function brokenRing(outer: number, inner: number): Array<Array<[number, number]>> {
  return [
    ringPiece(inner, outer, PIECE, TAU, 28),
    ringPiece(inner, outer, 0, PIECE, 5).map(([x, y]): [number, number] => [x + PULL[0] * outer, y + PULL[1] * outer]),
  ];
}

/** A dial on the +Z side of the stage (rotate the frame for others). */
function clockFace(f: Shapes & { lit: Shapes }): void {
  const y = FACE_Y;
  const z = STAGE_W / 2;
  f.prism(roundedRect(PLATE + 0.16, PLATE + 0.16, 0.5), 0.16, P.redDark, { y, z });
  f.lit.prism(roundedRect(PLATE, PLATE, 0.45), 0.02, ICON_RED, { y, z: z + 0.09 });
  const at = { x: -0.05, y: y - 0.08 };
  for (const outline of brokenRing(RING_OUT, RING_IN)) {
    f.prism(outline, 0.08, P.redDark, { ...at, z: z + 0.14 });
    f.lit.prism(outline, 0.02, CREAM, { ...at, z: z + 0.19 });
  }
  for (let i = 2; i < 12; i++) {
    const a = (i / 12) * TAU;
    const r = RING_OUT - 0.09;
    f.lit.box(0.05, 0.12, 0.02, ICON_RED, { x: at.x + Math.sin(a) * r, y: at.y + Math.cos(a) * r, z: z + 0.205, rz: -a });
  }
}

/** The hand of the dial on the side turned by `ry`; it turns with node.rotation.z. */
function clockHand(k: Kit, ry: number): Kit {
  const pivot = k.part({ ry }).part({ x: -0.05, y: FACE_Y - 0.08, z: STAGE_W / 2 + 0.24 });
  pivot.box(0.1, RING_OUT - 0.14, 0.04, P.darkMetal);
  pivot.prism(polygon(8, 0.13), 0.07, P.darkMetal);
  return pivot;
}

/** Staked tomato plants in a stone bed. */
function tomatoBed(k: Kit, x: number, z: number): void {
  k.bevelBox(0.9, 0.36, 1.9, 0.05, P.stoneDark, { x, y: 0.18, z });
  k.box(0.7, 0.04, 1.7, P.dirt, { x, y: 0.52, z });
  for (let i = 0; i < 3; i++) {
    const pz = z - 0.58 + i * 0.58;
    k.cyl(0.03, 0.03, 1.1, 4, P.woodPale, { x, y: 0.5, z: pz });
    k.ball(0.3, k.vary(P.leaf, 0.2), { x, y: 0.9, z: pz, sy: 1.2 });
    k.ball(0.12, P.tomato, { x: x + 0.2, y: 0.8, z: pz + 0.2 });
    k.ball(0.12, P.tomato, { x: x - 0.12, y: 1.08, z: pz + 0.24 });
  }
}

export const buildClockTower: Builder = (k) => {
  octPad(k, 4.6, P.stone, 0.2, P.stoneDark);
  k.cyl(2.9, 3.1, 0.3, 8, P.stoneDark, { y: 0.1, ry: TAU / 16 });
  k.box(1.5, 0.04, 2.0, P.stoneDark, { y: 0.18, z: 3.2 });

  // Shaft with corner quoins, a door and side windows.
  k.box(SHAFT_W, STAGE_Y - BASE_Y, SHAFT_W, P.plaster, { y: BASE_Y });
  const courses = 5;
  const course = (STAGE_Y - BASE_Y) / courses;
  for (const [qx, qz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    for (let i = 0; i < courses; i++) {
      const s = i % 2 ? 0.4 : 0.56;
      k.box(s, course - 0.04, s, k.vary(P.stone, 0.08), {
        x: qx * (SHAFT_W / 2 - 0.12),
        y: BASE_Y + i * course,
        z: qz * (SHAFT_W / 2 - 0.12),
      });
    }
  }
  const front = SHAFT_W / 2;
  k.box(1.1, 1.35, 0.14, P.stoneDark, { y: BASE_Y, z: front });
  k.box(0.86, 1.2, 0.18, P.redDark, { y: BASE_Y, z: front });
  k.ball(0.06, P.gold, { x: 0.28, y: BASE_Y + 0.6, z: front + 0.12 });
  for (const ry of [TAU / 4, -TAU / 4]) {
    const f = k.frame({ ry });
    f.box(0.85, 1.5, 0.08, P.woodDark, { y: 1.35, z: front });
    f.lit.box(0.62, 1.26, 0.04, GLOW.window, { y: 1.47, z: front + 0.05 });
    f.box(0.06, 1.26, 0.04, P.woodDark, { y: 1.47, z: front + 0.08 });
    f.box(1.0, 0.12, 0.2, P.stoneDark, { y: 1.24, z: front + 0.05 });
  }

  // Each thing on the front stands a little prouder than the one above it.
  const signZ = STAGE_W / 2 + 0.34;
  nameBoard(k, PLACES['clock-tower'].sign, 3.3, 1.15, { y: 1.72, z: signZ }, { board: '#b5291c', ink: '#fffaf0', lit: true }, P.woodDark);
  for (const sx of [-1, 1]) k.box(0.2, 0.9, signZ - front, P.woodDark, { x: sx * 1.1, y: 1.85, z: (signZ + front) / 2 - 0.1 });

  // The menu bar, a timer at its right end.
  const bar = { y: 3.02, z: STAGE_W / 2 + 0.18 };
  k.bevelBox(4.9, 0.66, 0.34, 0.08, P.darkMetal, { ...bar, z: bar.z - 0.06 });
  k.box(4.4, 0.3, 0.5, P.stoneDark, { y: bar.y + 0.1, z: STAGE_W / 2 - 0.35 });
  const menu = { board: '#14181f', ink: '#f3f6ff', lit: true, frameless: true };
  k.sign('File  Edit  View', 2.2, 0.46, { x: -1.2, y: bar.y + 0.1, z: bar.z + 0.115 }, menu);
  k.lit.box(4.74, 0.56, 0.02, MENU_BAR, { y: bar.y + 0.05, z: bar.z + 0.105 });
  const pill = { x: 1.27, y: bar.y + 0.33, z: bar.z + 0.115 };
  k.lit.prism(roundedRect(2.2, 0.56, 0.24), 0.02, new THREE.Color(0xc3d3e4), pill);
  k.sign('24:44', 1.42, 0.48, { x: pill.x + 0.28, y: bar.y + 0.09, z: pill.z + 0.01 }, { ...menu, board: '#c3d3e4', ink: '#14181f' });
  for (const outline of brokenRing(0.19, 0.11)) k.lit.prism(outline, 0.02, MENU_BAR, { x: pill.x - 0.7, y: pill.y - 0.03, z: pill.z + 0.02 });

  // Clock stage and cornice.
  k.bevelBox(STAGE_W, STAGE_H, STAGE_W, 0.1, P.stone, { y: STAGE_Y });
  for (const [cx, cz] of [[-1, 1], [1, 1], [1, -1]]) {
    k.box(0.3, STAGE_H, 0.3, P.stoneDark, { x: cx * (STAGE_W / 2 - 0.08), y: STAGE_Y, z: cz * (STAGE_W / 2 - 0.08) });
  }
  const sides = [0, TAU / 4, -TAU / 4];
  for (const ry of sides) clockFace(k.frame({ ry }));
  const hands = sides.map((ry) => clockHand(k, ry));
  const roofY = STAGE_Y + STAGE_H;
  k.bevelBox(3.6, 0.26, 3.6, 0.08, P.stoneDark, { y: roofY });
  k.frustum(3.3, 3.3, 1.7, 1.7, 0.3, P.roofTile, { y: roofY + 0.26 });

  // The tomato: ribbed by its facets, with a leaf crown and stem.
  const tomato = k.part({ y: roofY + 0.5 });
  tomato.ball(1.2, P.tomato, { y: 0.88, sy: 0.8 }, 2);
  tomato.cyl(0.85, 0.6, 0.2, 10, P.tomatoDark, { y: 0 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    tomato.prism([[-0.17, 0], [0.17, 0], [0, 0.85]], 0.06, P.leafBright, { y: 1.88, ry: a, rx: Math.PI / 2 + 0.3 });
  }
  tomato.cyl(0.08, 0.12, 0.4, 5, P.leaf, { y: 1.82, rz: 0.2 });

  bench(k, { x: -2.3, y: 0.2, z: 2.6, ry: 0.5 });
  lampPost(k, { x: 2.6, y: 0.2, z: 2.6, ry: Math.PI * 1.25 });
  lampPost(k, { x: -3.0, y: 0.2, z: -2.4, ry: Math.PI * 0.25 });
  tomatoBed(k, -3.4, 0.2);
  tomatoBed(k, 3.4, 0.2);

  return {
    collider: 2.2,
    clues: [
      [0, roofY + 1.7, 1.2],
      [0.32, FACE_Y + 0.7, STAGE_W / 2 + 0.22],
      [-1.3, bar.y + 0.2, bar.z + 0.2],
    ],
    update(time: number) {
      const t = time % (SWEEP + BELL);
      const bell = Math.max(0, (t - SWEEP) / BELL);
      const done = Math.min(1, t / SWEEP);
      for (const h of hands) h.node.rotation.z = -done * TAU;
      const hop = Math.abs(Math.sin(bell * TAU)) * (1 - bell);
      tomato.node.position.y = roofY + 0.5 + hop * 0.45;
      tomato.node.rotation.z = Math.sin(bell * TAU * 2) * 0.12 * (1 - bell);
    },
  };
};

// --- pour: water tower -------------------------------------------------------------

const DECK_Y = 2.2;
const LEG_FOOT = 1.85;
const LEG_TOP = 1.45;
const TANK_R = 2.05;
const TANK_H = 2.7;
const TANK_Y = DECK_Y + 0.16;
const WATER_Y = TANK_Y + TANK_H - 0.4;
const STAVES = 14;
const WATER = new THREE.Color(0x6cc3d8);
const CLOUD = new THREE.Color(0xf2f7ff).multiplyScalar(1.3);
const FOAM = new THREE.Color(0xd9f4f7);

const LINKS = 20;
const LINK: ReadonlyArray<readonly [number, number, number]> = [
  [-0.24, 0.25, 0], [0.24, 0.25, 0], [0.46, 0, 0], [0.24, -0.25, 0], [-0.24, -0.25, 0], [-0.46, 0, 0],
];

export const buildWaterTower: Builder = (k) => {
  octPad(k, 4.9, P.gravel.clone().multiplyScalar(1.5), 0.16, P.dirt);

  // Four splayed legs on concrete footings, X-braced on every side.
  const corners: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const legAt = (cx: number, cz: number, y: number): [number, number, number] => {
    const r = LEG_FOOT + (LEG_TOP - LEG_FOOT) * (y / DECK_Y);
    return [cx * r, y, cz * r];
  };
  for (const [cx, cz] of corners) {
    k.bevelBox(0.8, 0.45, 0.8, 0.06, P.concreteMid, { x: cx * LEG_FOOT, y: 0.05, z: cz * LEG_FOOT });
    beam(k, legAt(cx, cz, 0.4), legAt(cx, cz, DECK_Y), 0.32, P.woodDark);
  }
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    beam(k, legAt(ax, az, 0.5), legAt(bx, bz, 2.0), 0.13, P.wood);
    beam(k, legAt(bx, bz, 0.5), legAt(ax, az, 2.0), 0.13, P.wood);
  }
  k.cyl(TANK_R + 0.65, TANK_R + 0.55, 0.18, STAVES, P.woodDark, { y: DECK_Y - 0.04 });
  k.cyl(TANK_R + 0.6, TANK_R + 0.6, 0.04, STAVES, P.wood, { y: DECK_Y + 0.13 });

  // Open tank: painted staves, iron hoops, water a little under the rim.
  const staveW = 2 * TANK_R * Math.tan(Math.PI / STAVES) + 0.06;
  for (let i = 0; i < STAVES; i++) {
    const a = (i / STAVES) * TAU;
    const at = { x: Math.sin(a) * TANK_R, y: TANK_Y, z: Math.cos(a) * TANK_R, ry: a };
    k.box(staveW, TANK_H, 0.16, i % 2 ? P.teal : P.teal.clone().multiplyScalar(0.86), at);
    for (const hy of [0.08, 1.02, TANK_H - 0.1]) k.box(staveW + 0.04, 0.12, 0.26, P.darkMetal, { ...at, y: TANK_Y + hy });
  }
  k.cyl(TANK_R, TANK_R, 0.05, STAVES, WATER, { y: WATER_Y });

  nameBoard(k, PLACES['water-tower'].sign, 3.3, 1.45, { y: TANK_Y + 1.18, z: TANK_R + 0.32 }, { board: '#f3e4c2', ink: '#1d5552' }, P.woodDark);

  // The chain: big links around the tank, each turned a quarter from the last.
  const chainY = TANK_Y + 0.52;
  for (let i = 0; i < LINKS; i++) {
    const a = (i / LINKS) * TAU;
    const r = TANK_R + 0.44;
    const f = k.frame({ x: Math.sin(a) * r, y: chainY, z: Math.cos(a) * r, ry: a, rx: i % 2 ? 0.75 : -0.75 });
    LINK.forEach((p, j) => beam(f, p, LINK[(j + 1) % LINK.length], 0.14, i % 2 ? P.yellow : P.gold));
  }

  // The inlet: pump house, riser, and a spout over the open top.
  const pipe = P.signalRed;
  const riser = { x: 3.35, z: -0.2 };
  const topY = 6.35;
  const spoutX = 0.45;
  const shed = { ...riser, z: 0.35, ry: 0 };
  k.box(1.7, 1.2, 1.9, P.wood, { ...shed, y: 0.16 });
  k.frustum(2.1, 2.3, 1.5, 0.3, 0.55, P.roofTile, { ...shed, y: 1.36 });
  k.box(0.6, 0.95, 0.06, P.woodDark, place({ ...shed, y: 0.16 }, 0, 0.96));
  k.cyl(0.24, 0.24, topY - 0.3, 10, pipe, { ...riser, y: 0.3 });
  for (const y of [2.4, 4.3]) k.cyl(0.34, 0.34, 0.16, 10, P.darkMetal, { ...riser, y });
  k.ball(0.33, pipe, { ...riser, y: topY }, 1);
  k.cyl(0.24, 0.24, riser.x - spoutX, 10, pipe, { ...riser, y: topY, rz: Math.PI / 2 });
  k.ball(0.33, pipe, { x: spoutX, y: topY, z: riser.z }, 1);
  k.cyl(0.24, 0.36, 0.55, 10, pipe, { x: spoutX, y: topY - 0.6, z: riser.z });
  k.cyl(0.4, 0.4, 0.12, 10, P.darkMetal, { x: spoutX, y: topY - 0.66, z: riser.z });
  k.bevelBox(1.3, 0.62, 0.62, 0.06, P.darkMetal, { x: 2.05, y: topY - 0.31, z: riser.z });
  k.sign('← IN', 1.15, 0.5, { x: 2.05, y: topY - 0.25, z: riser.z + 0.32 }, { board: '#f3e4c2', ink: '#b5291c' });

  const spoutY = topY - 0.62;
  const stream = k.part({ x: spoutX, y: spoutY, z: riser.z });
  stream.cyl(0.27, 0.36, spoutY - WATER_Y, 8, WATER.clone().lerp(FOAM, 0.45), { y: WATER_Y - spoutY });
  for (const [dx, dz] of [[0.2, 0.24], [-0.2, 0.2]]) stream.box(0.08, spoutY - WATER_Y, 0.08, FOAM, { x: dx, y: WATER_Y - spoutY, z: dz });
  const ripple = k.part({ x: spoutX, y: WATER_Y + 0.06, z: riser.z });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    ripple.box(0.44, 0.03, 0.12, FOAM, { x: Math.sin(a) * 0.62, z: Math.cos(a) * 0.62, ry: a });
  }

  // The cloud: lobes that share one flat underside.
  const cloudY = 6.75;
  const cloud = k.part({ x: -0.75, y: cloudY, z: -1.0 });
  const lobes: Array<[number, number, number, number]> = [
    [0, 0, 0, 1.15], [-1.25, 0.05, 0.15, 0.8], [1.2, 0, 0.1, 0.85], [-0.5, 0.1, 0.65, 0.7], [0.62, 0.05, 0.6, 0.72], [2.0, 0, 0.2, 0.5], [-1.95, 0.05, 0.1, 0.48],
  ];
  for (const [x, y, z, r] of lobes) cloud.ball(r, k.vary(CLOUD, 0.03), { x, y: y + r * 0.6, z, sy: 0.82, ry: x * 2 }, 1);

  // Ladder, barrels, bench and a fence round the back.
  for (const lz of [-0.28, 0.28]) beam(k, [-3.1, 0.16, lz], [-2.6, DECK_Y + 0.1, lz], 0.09, P.steel);
  for (let i = 1; i < 6; i++) k.box(0.08, 0.07, 0.56, P.steel, { x: -3.1 + (0.5 * i) / 6, y: 0.16 + (DECK_Y * i) / 6 });
  barrel(k, { x: -2.9, y: 0.16, z: 2.2 }, P.steel);
  barrel(k, { x: -2.2, y: 0.16, z: 2.7 }, P.teal);
  bench(k, { x: 0.2, y: 0.16, z: 3.5 });
  lampPost(k, { x: 2.7, y: 0.16, z: 3.1, ry: Math.PI });
  fence(k, 1.2, -4.1, 3.4, -2.9);

  return {
    collider: 2.6,
    clues: [
      [spoutX + 0.3, topY - 0.3, riser.z + 0.3],
      [-1.35, chainY, TANK_R + 0.15],
      [-0.8, cloudY + 0.9, 0.35],
    ],
    update(time: number) {
      const wobble = 1 + Math.sin(time * 9) * 0.08;
      stream.node.scale.set(wobble, 1, 2 - wobble);
      const t = (time * 0.8) % 1;
      ripple.node.scale.set(0.5 + t * 1.3, 1, 0.5 + t * 1.3);
      ripple.node.visible = t < 0.9;
      cloud.node.position.x = -0.75 + Math.sin(time * 0.4) * 0.25;
      cloud.node.position.y = cloudY + Math.sin(time * 0.9) * 0.08;
    },
  };
};
