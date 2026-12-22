/**
 * hangar.ts — TrayFold: an arched hangar whose front is a notched laptop
 * screen, menu bar and all. Accordion doors fold aside, and on the apron a tray
 * of chunky icons folds its wings in and out. A big plug lies unplugged in
 * front of its socket.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { At, Kit, Shapes } from './kit';
import { GLOW, P } from './palette';
import { beam, crateStack, lampPost, rectPad, stripe } from './props';

const PAD = 0.16;
const W = 6.0; // arch span
const H = 3.7; // arch height
const D = 4.3; // hangar depth
const ARCH_SEGMENTS = 9;
const FRONT_Z = 0.35;
const ZC = FRONT_Z - D / 2;
const DOOR_W = 4.4;
const DOOR_H = 2.45;
const FACADE_W = 6.5;
const FACADE_H = 3.6;
/** Resting fold of the accordion leaves; the doors scale away from it. */
const LEAF_ANGLE = Math.PI / 4;
const CYCLE = 9;

const BAR = new THREE.Color(0xcfe4f5);
const BAR_INK = new THREE.Color(0x24344a);

const TRAY = { x: -0.45, y: 0.62, z: 2.65, tilt: 0.24, depth: 2.0, center: 2.0, wing: 1.05 };

function archPoints(w: number, h: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= ARCH_SEGMENTS; i++) {
    const a = (i / ARCH_SEGMENTS) * Math.PI;
    pts.push([Math.cos(a) * (w / 2), Math.sin(a) * h]);
  }
  return pts;
}

/** 0 → 1 → 0 over CYCLE: fold in, hold, fold out, hold for longer. */
function foldAmount(time: number): number {
  const t = (time % CYCLE) / CYCLE;
  if (t < 0.45) return 0;
  if (t < 0.6) return THREE.MathUtils.smoothstep(t, 0.45, 0.6);
  if (t < 0.8) return 1;
  return 1 - THREE.MathUtils.smoothstep(t, 0.8, 0.95);
}

type IconPainter = (f: Shapes) => void;

/** Invented icon shapes, raised off a coloured tile. Local +Y is up off the tray. */
const ICONS: readonly IconPainter[] = [
  // Drop
  (f) => {
    tile(f, P.blue);
    f.cyl(0.2, 0.2, 0.14, 10, P.white, { y: 0.2, z: 0.07 });
    f.box(0.26, 0.14, 0.26, P.white, { y: 0.2, z: -0.06, ry: Math.PI / 4 });
  },
  // Bars
  (f) => {
    tile(f, P.teal);
    [0.2, 0.34, 0.5].forEach((h, i) => f.box(0.13, 0.14, h, P.white, { x: -0.19 + i * 0.19, y: 0.2, z: 0.25 - h / 2 }));
  },
  // Sun
  (f) => {
    tile(f, P.orange);
    f.cyl(0.15, 0.15, 0.16, 10, P.cream, { y: 0.2 });
    for (let i = 0; i < 4; i++) f.box(0.56, 0.1, 0.07, P.cream, { y: 0.2, ry: (i * Math.PI) / 4 });
  },
  // Play
  (f) => {
    tile(f, P.red);
    f.prism([[-0.18, -0.23], [0.25, 0], [-0.18, 0.23]], 0.14, P.white, { y: 0.27, rx: -Math.PI / 2 });
  },
  // Plus
  (f) => {
    tile(f, P.leafBright);
    f.box(0.5, 0.14, 0.16, P.white, { y: 0.2 });
    f.box(0.16, 0.14, 0.5, P.white, { y: 0.2 });
  },
  // Ring
  (f) => {
    tile(f, P.plum);
    f.cyl(0.25, 0.25, 0.14, 12, P.sakura, { y: 0.2 });
    f.cyl(0.12, 0.12, 0.03, 10, P.plum, { y: 0.33 });
  },
  // Grid
  (f) => {
    tile(f, P.gold);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.18, 0.14, 0.18, P.darkMetal, { x: sx * 0.13, y: 0.2, z: sz * 0.13 });
  },
  // Lines
  (f) => {
    tile(f, P.cream);
    for (let i = 0; i < 3; i++) f.box(0.48, 0.12, 0.09, P.indigo, { y: 0.2, z: -0.18 + i * 0.18 });
  },
];

function tile(f: Shapes, color: THREE.Color): void {
  f.bevelBox(0.76, 0.22, 0.76, 0.07, color);
}

function facade(k: Kit): void {
  const f = k.frame({ y: PAD, z: FRONT_Z });
  f.bevelBox(FACADE_W + 0.24, FACADE_H + 0.12, 0.3, 0.12, P.steelLight, { z: -0.08 });
  f.bevelBox(FACADE_W, FACADE_H, 0.36, 0.14, P.darkMetal);
  // The menu bar across the top of the screen, with the notch cut into it.
  const barY = DOOR_H + 0.22;
  f.lit.box(FACADE_W - 0.4, 0.62, 0.05, BAR, { y: barY, z: 0.18 });
  f.bevelBox(1.7, 0.66, 0.34, 0.12, P.darkMetal, { y: barY + 0.1, z: 0.2 });
  f.box(1.7, 0.4, 0.34, P.darkMetal, { y: barY + 0.4, z: 0.2 });
  f.lit.box(0.14, 0.14, 0.03, GLOW.screenGreen, { y: barY + 0.32, z: 0.38 });
  const z = 0.215;
  f.lit.cyl(0.16, 0.16, 0.03, 8, BAR_INK, { x: -2.75, y: barY + 0.31, z, rx: Math.PI / 2 });
  for (const [x, w] of [[-2.15, 0.6], [-1.4, 0.5]] as const) f.lit.box(w, 0.16, 0.03, BAR_INK, { x, y: barY + 0.23, z });
  f.lit.box(0.26, 0.26, 0.03, P.orange, { x: 1.25, y: barY + 0.18, z });
  f.lit.cyl(0.15, 0.15, 0.03, 8, P.teal, { x: 1.7, y: barY + 0.31, z, rx: Math.PI / 2 });
  f.lit.prism([[-0.17, 0], [0.17, 0], [0, 0.28]], 0.03, P.red, { x: 2.15, y: barY + 0.17, z });
  f.lit.box(0.44, 0.16, 0.03, BAR_INK, { x: 2.65, y: barY + 0.23, z });

  // Doorway: lit work bay seen past the folded doors.
  f.box(DOOR_W, DOOR_H, 0.06, P.glassDark, { y: 0.02, z: 0.17 });
  f.lit.box(DOOR_W - 0.7, 0.1, 0.04, GLOW.lamp, { y: DOOR_H - 0.32, z: 0.2 });
  for (const x of [-1.2, 0, 1.2]) f.lit.box(0.7, 0.6, 0.03, GLOW.screenBlue, { x, y: 1.1, z: 0.2 });
}

/** An accordion door of two leaves, folded to LEAF_ANGLE, hinged at local x = 0. */
function door(k: Kit, dir: 1 | -1): void {
  const reach = (DOOR_W / 4) * Math.cos(LEAF_ANGLE);
  const len = DOOR_W / 4;
  for (const [i, tone] of [[0, P.steelLight], [1, P.steel]] as const) {
    const ry = dir * (i === 0 ? -LEAF_ANGLE : LEAF_ANGLE);
    const at = { x: dir * reach * (i + 0.5), z: reach / 2, ry };
    k.box(len, DOOR_H - 0.1, 0.09, tone, at);
    k.box(len * 0.8, 0.14, 0.13, P.orange, { ...at, y: 1.0 });
  }
}

/** A spot (dx, dy, dz) on the tilted tray, in building space. */
function onTray(dx: number, dy: number, dz: number): At {
  const c = Math.cos(TRAY.tilt);
  const s = Math.sin(TRAY.tilt);
  return { x: TRAY.x + dx, y: TRAY.y + dy * c - dz * s, z: TRAY.z + dy * s + dz * c, rx: TRAY.tilt };
}

/** The tray: a fixed middle and two hinged wings, each carrying icons. */
function tray(k: Kit): [Kit, Kit] {
  const { x, z, depth, center, wing } = TRAY;
  const f = k.frame(onTray(0, 0, 0));
  f.bevelBox(center, 0.16, depth, 0.05, P.gunmetal);
  f.box(center, 0.1, 0.1, P.steelLight, { y: 0.14, z: depth / 2 - 0.05 });
  f.box(center, 0.1, 0.1, P.steelLight, { y: 0.14, z: -depth / 2 + 0.05 });
  k.box(1.5, 0.55, 1.0, P.darkMetal, { x, y: PAD, z });
  k.box(2.2, 0.1, 1.5, P.concreteDark, { x, y: PAD, z });
  for (let i = 0; i < 4; i++) ICONS[i](k.frame(onTray(i % 2 ? 0.46 : -0.46, 0.15, i < 2 ? -0.45 : 0.45)));
  return [-1, 1].map((s) => {
    const hinge = k.part(onTray((s * center) / 2, 0.1, 0));
    hinge.bevelBox(wing, 0.14, depth, 0.05, P.steel, { x: s * (wing / 2 + 0.03), y: -0.08 });
    hinge.box(0.1, 0.12, depth, P.steelLight, { x: s * (wing - 0.02), y: 0.05 });
    for (const j of [0, 1]) ICONS[4 + j + (s > 0 ? 2 : 0)](hinge.frame({ x: s * (wing / 2 + 0.01), y: 0.05, z: j ? 0.45 : -0.45 }));
    return hinge;
  }) as [Kit, Kit];
}

function plugAndSocket(k: Kit): void {
  // Socket block, facing the viewer.
  const s = k.frame({ x: 3.35, y: PAD, z: 1.0, ry: -0.05 });
  s.bevelBox(1.35, 1.6, 0.5, 0.08, P.cream);
  s.cyl(0.52, 0.52, 0.06, 14, P.white, { y: 0.85, z: 0.22, rx: Math.PI / 2 });
  s.cyl(0.43, 0.43, 0.06, 14, P.stoneGrey, { y: 0.85, z: 0.24, rx: Math.PI / 2 });
  for (const sx of [-1, 1]) s.cyl(0.1, 0.1, 0.06, 8, P.darkMetal, { x: sx * 0.19, y: 0.85, z: 0.27, rx: Math.PI / 2 });

  // The plug, prongs towards the socket, and its cable snaking back to the hangar.
  const p = k.frame({ x: 3.05, y: PAD + 0.38, z: 3.0, ry: -0.3, rx: 0.12 });
  p.cyl(0.4, 0.3, 0.6, 10, P.darkMetal, { z: 0.3, rx: -Math.PI / 2 });
  p.cyl(0.42, 0.42, 0.14, 10, P.orange, { z: -0.26, rx: -Math.PI / 2 });
  for (const sx of [-1, 1]) p.cyl(0.09, 0.09, 0.7, 6, P.gold, { x: sx * 0.2, z: -0.32, rx: -Math.PI / 2 });
  const path: Array<[number, number]> = [[2.88, 3.5], [2.78, 3.75], [2.5, 3.85], [2.0, 3.95], [1.0, 3.98], [0, 3.95], [-1.4, 3.98], [-2.6, 3.9], [-3.3, 3.5], [-3.55, 2.8], [-3.5, 1.8], [-3.35, 0.9], [-3.15, 0.3]];
  for (let i = 1; i < path.length; i++) {
    const y = PAD + 0.09;
    beam(k, [path[i - 1][0], i === 1 ? PAD + 0.32 : y, path[i - 1][1]], [path[i][0], y, path[i][1]], 0.16, P.orange);
  }
}

export const buildFoldHangar: Builder = (k) => {
  rectPad(k, 8.3, 8.3, P.concrete, PAD);
  stripe(k, DOOR_W + 0.4, 0.12, P.yellow, { y: PAD, z: FRONT_Z + 1.05 });
  for (const sx of [-1, 1]) stripe(k, 0.12, 2.6, P.yellow, { x: sx * 2.55 - 0.2, y: PAD, z: FRONT_Z + 2.3 });

  // --- Arched shell with ribs -------------------------------------------------
  k.prism(archPoints(W, H), D, P.steelLight, { y: PAD, z: ZC });
  for (let i = 0; i < 5; i++) {
    k.prism(archPoints(W + 0.16, H + 0.08), 0.14, P.steel, { y: PAD - 0.02, z: ZC - D / 2 + 0.2 + i * ((D - 0.6) / 4) });
  }
  k.box(0.9, 0.1, D - 0.9, P.glassDark, { y: H + 0.12, z: ZC });
  for (let i = 0; i < 4; i++) k.lit.box(0.62, 0.03, 0.62, GLOW.window, { y: H + 0.21, z: ZC - 1.4 + i * 0.9 });
  for (const vz of [-1.2, 0.8]) {
    k.cyl(0.18, 0.18, 0.5, 6, P.gunmetal, { x: 1.75, y: H * 0.78, z: ZC + vz });
    k.cyl(0.3, 0.3, 0.1, 6, P.gunmetal, { x: 1.75, y: H * 0.78 + 0.5, z: ZC + vz });
  }

  facade(k);
  // Name on top of the screen.
  for (const sx of [-1, 1]) k.box(0.16, 0.5, 0.16, P.gunmetal, { x: sx * 1.8, y: PAD + FACADE_H - 0.1, z: FRONT_Z });
  k.bevelBox(5.1, 1.35, 0.26, 0.08, P.orange, { y: PAD + FACADE_H + 0.15, z: FRONT_Z });
  k.sign(PLACES['fold-hangar'].sign, 4.85, 1.15, { y: PAD + FACADE_H + 0.25, z: FRONT_Z + 0.14 }, { board: '#1d2632', ink: '#ffd166', lit: true, frameless: true });

  const doors = ([-1, 1] as const).map((s) => {
    const d = k.part({ x: s * (DOOR_W / 2), y: PAD, z: FRONT_Z + 0.24 });
    door(d, s === -1 ? 1 : -1);
    return d;
  });
  const wings = tray(k);
  plugAndSocket(k);

  crateStack(k, { x: 3.55, y: PAD, z: -1.0, ry: Math.PI / 2 }, 0.62);
  lampPost(k, { x: -3.75, y: PAD, z: -1.4 }, 3);

  return {
    collider: 3.7,
    clues: [
      [0, PAD + DOOR_H + 0.55, FRONT_Z + 0.4],
      [TRAY.x, 1.0, TRAY.z],
      [3.1, 0.8, 2.6],
    ],
    update(time: number) {
      const fold = foldAmount(time);
      wings[0].node.rotation.z = -fold * 1.75;
      wings[1].node.rotation.z = fold * 1.75;
      // Doors shut a little as the tray tucks in: same leaf length, new angle.
      const a = 1.15 - fold * 0.55;
      for (const d of doors) d.node.scale.set(Math.cos(a) / Math.cos(LEAF_ANGLE), 1, Math.sin(a) / Math.sin(LEAF_ANGLE));
    },
  };
};
