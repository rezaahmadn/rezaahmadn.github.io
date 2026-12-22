/**
 * hangar.ts — TrayFold: an arched hangar painted like the app's icon. The front
 * is a navy screen with a white menu bar, a black notch and the app's chevron.
 * Accordion doors fold aside, and on the apron the slate tray of coloured icons
 * folds its wings in and out. A big plug lies unplugged in front of its socket.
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
/** Base of the name board; the gap below it is where the popup's notch pin hangs. */
const SIGN_Y = PAD + FACADE_H + 0.95;
/** Resting fold of the accordion leaves; the doors scale away from it. */
const LEAF_ANGLE = Math.PI / 4;
const CYCLE = 9;

/**
 * The colours of the app icon: navy from light to dark, white bar, slate tray.
 * Bluer than the icon's own values, because the warm sun greys them.
 */
const NAVY = [0x34427a, 0x293562, 0x1f294c].map((c) => new THREE.Color(c));
const NOTCH = new THREE.Color(0x04060d);
const BAR = new THREE.Color(0xf4f6fc);
const SLATE = new THREE.Color(0x6b7bab);
const SLATE_DARK = new THREE.Color(0x4a578a);

/** Tray icons, [back, front] per column, left to right. */
const ICONS = [
  [0xff6b5e, 0x4da6ff],
  [0xffbf45, 0xa98cf8],
  [0x4fd984, 0xf4f6fc],
].map((column) => column.map((c) => new THREE.Color(c)));

/** The tray lies tilted on the apron; it is one fixed column and two hinged ones. */
const TRAY = { x: -0.15, y: 0.78, z: 2.6, tilt: 0.3, depth: 2.2, column: 1.18, thick: 0.18 };
const ICON_SIZE = 0.84;

type Point = readonly [number, number];

/** Outline of a w×h box centred on x with its base at y = 0; one radius per corner pair. */
function roundedBox(w: number, h: number, top: number, bottom: number, left = 1, right = 1): Point[] {
  const corners = [
    { x: w / 2, y: 0, r: bottom * right, from: -Math.PI / 2 },
    { x: w / 2, y: h, r: top * right, from: 0 },
    { x: -w / 2, y: h, r: top * left, from: Math.PI / 2 },
    { x: -w / 2, y: 0, r: bottom * left, from: Math.PI },
  ];
  return corners.flatMap(({ x, y, r, from }): Point[] => {
    if (r === 0) return [[x, y]];
    const cx = x - Math.sign(x) * r;
    const cy = y === 0 ? r : y - r;
    return [0, 1, 2, 3].map((i) => {
      const a = from + (i / 3) * (Math.PI / 2);
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    });
  });
}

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

function facade(k: Kit): void {
  const f = k.frame({ y: PAD, z: FRONT_Z });
  const barH = 0.78;
  const barY = FACADE_H - barH;
  f.prism(roundedBox(FACADE_W + 0.2, FACADE_H + 0.1, 0.6, 0), 0.3, SLATE, { z: -0.08 });
  // The screen, darker towards the ground, under a full-width menu bar.
  const band = barY / 3;
  NAVY.forEach((c, i) => f.box(FACADE_W, band, 0.36, c, { y: barY - (i + 1) * band }));
  f.prism(roundedBox(FACADE_W, barH, 0.55, 0), 0.36, BAR, { y: barY });
  f.lit.prism(roundedBox(FACADE_W, barH, 0.55, 0), 0.02, BAR, { y: barY, z: 0.19 });
  f.prism(roundedBox(1.7, 0.52, 0, 0.18), 0.5, NOTCH, { y: FACADE_H - 0.5, z: 0.05 });

  const mid = barY + barH / 2;
  const z = 0.21;
  f.lit.cyl(0.15, 0.15, 0.02, 10, NAVY[1], { x: -2.6, y: mid, z, rx: Math.PI / 2 });
  for (const [x, w] of [[-2.0, 0.56], [-1.3, 0.46]] as const) f.lit.box(w, 0.15, 0.02, NAVY[1], { x, y: mid - 0.075, z });
  // The app's chevron, first thing right of the notch.
  f.lit.prism([[-0.28, 0.17], [-0.28, 0.0], [0, -0.21], [0.28, 0.0], [0.28, 0.17], [0, -0.04]], 0.02, NAVY[1], { x: 1.35, y: mid, z });
  f.lit.cyl(0.13, 0.13, 0.02, 10, NAVY[1], { x: 1.98, y: mid, z, rx: Math.PI / 2 });
  f.lit.box(0.5, 0.15, 0.02, NAVY[1], { x: 2.52, y: mid - 0.075, z });

  // Doorway: lit work bay seen past the folded doors.
  f.box(DOOR_W, DOOR_H, 0.06, NOTCH, { y: 0.02, z: 0.17 });
  f.lit.box(DOOR_W - 0.7, 0.09, 0.04, GLOW.windowCool, { y: DOOR_H - 0.32, z: 0.2 });
  for (const x of [-1.2, 0, 1.2]) f.lit.box(0.7, 0.6, 0.03, SLATE_DARK, { x, y: 1.1, z: 0.2 });
}

/** An accordion door of two leaves, folded to LEAF_ANGLE, hinged at local x = 0. */
function door(k: Kit, dir: 1 | -1): void {
  const reach = (DOOR_W / 4) * Math.cos(LEAF_ANGLE);
  const len = DOOR_W / 4;
  for (const [i, tone] of [[0, SLATE], [1, SLATE_DARK]] as const) {
    const ry = dir * (i === 0 ? -LEAF_ANGLE : LEAF_ANGLE);
    const at = { x: dir * reach * (i + 0.5), z: reach / 2, ry };
    k.box(len, DOOR_H - 0.1, 0.09, tone, at);
    k.box(len * 0.8, 0.1, 0.13, BAR, { ...at, y: 1.0 });
  }
}

/** A spot (dx, dy, dz) on the tilted tray, in building space. */
function onTray(dx: number, dy: number, dz: number): At {
  const c = Math.cos(TRAY.tilt);
  const s = Math.sin(TRAY.tilt);
  return { x: TRAY.x + dx, y: TRAY.y + dy * c - dz * s, z: TRAY.z + dy * s + dz * c, rx: TRAY.tilt };
}

/** A flat slab of outline `points` lying on the tray, their +y towards the hangar. */
function slab(f: Shapes, points: readonly Point[], x: number, y: number, z: number, h: number, color: THREE.Color): void {
  f.prism(points, h, color, { x, y: y + h / 2, z, rx: -Math.PI / 2 });
}

function trayIcons(f: Shapes, column: readonly THREE.Color[], x: number, y: number): void {
  const outline = roundedBox(ICON_SIZE, ICON_SIZE, 0.22, 0.22);
  column.forEach((c, i) => slab(f, outline, x, y, (i ? 0.5 : -0.5) + ICON_SIZE / 2, 0.2, c));
}

/** The tray: the pointer and middle column stand still, the outer columns are hinged. */
function tray(k: Kit): [Kit, Kit] {
  const { x, z, depth, column, thick } = TRAY;
  const f = k.frame(onTray(0, 0, 0));
  f.box(column, thick, depth, SLATE);
  slab(f, [[-0.5, 0], [0.5, 0], [0.09, 0.52], [-0.09, 0.52]], 0, 0, -depth / 2, thick, SLATE);
  trayIcons(f, ICONS[1], 0, thick);
  k.box(1.0, 0.55, 1.0, NAVY[2], { x, y: PAD, z });
  k.box(1.7, 0.1, 1.5, SLATE_DARK, { x, y: PAD, z });
  return [-1, 1].map((s) => {
    const hinge = k.part(onTray((s * column) / 2, thick, 0));
    const mid = s * (column / 2 + 0.03);
    slab(hinge, roundedBox(column, depth, 0.38, 0.38, s < 0 ? 1 : 0, s > 0 ? 1 : 0), mid, -thick, depth / 2, thick, SLATE);
    trayIcons(hinge, ICONS[s + 1], mid - s * 0.05, 0);
    return hinge;
  }) as [Kit, Kit];
}

function plugAndSocket(k: Kit): void {
  // Socket block, facing the viewer.
  const s = k.frame({ x: 3.35, y: PAD, z: 1.0, ry: -0.05 });
  s.bevelBox(1.35, 1.6, 0.5, 0.08, BAR);
  s.cyl(0.52, 0.52, 0.06, 14, SLATE, { y: 0.85, z: 0.22, rx: Math.PI / 2 });
  s.cyl(0.43, 0.43, 0.06, 14, BAR, { y: 0.85, z: 0.24, rx: Math.PI / 2 });
  for (const sx of [-1, 1]) s.cyl(0.1, 0.1, 0.06, 8, P.darkMetal, { x: sx * 0.19, y: 0.85, z: 0.27, rx: Math.PI / 2 });

  // The plug, prongs towards the socket, and its cable snaking back to the hangar.
  const p = k.frame({ x: 3.05, y: PAD + 0.38, z: 3.0, ry: -0.3, rx: 0.12 });
  p.cyl(0.4, 0.3, 0.6, 10, BAR, { z: 0.3, rx: -Math.PI / 2 });
  p.cyl(0.42, 0.42, 0.14, 10, SLATE, { z: -0.26, rx: -Math.PI / 2 });
  for (const sx of [-1, 1]) p.cyl(0.09, 0.09, 0.7, 6, P.gold, { x: sx * 0.2, z: -0.32, rx: -Math.PI / 2 });
  const path: Array<[number, number]> = [[2.88, 3.5], [2.78, 3.75], [2.5, 3.85], [2.0, 3.95], [1.0, 3.98], [0, 3.95], [-1.4, 3.98], [-2.6, 3.9], [-3.3, 3.5], [-3.55, 2.8], [-3.5, 1.8], [-3.35, 0.9], [-3.15, 0.3]];
  for (let i = 1; i < path.length; i++) {
    const y = PAD + 0.09;
    beam(k, [path[i - 1][0], i === 1 ? PAD + 0.32 : y, path[i - 1][1]], [path[i][0], y, path[i][1]], 0.16, BAR);
  }
}

export const buildFoldHangar: Builder = (k) => {
  rectPad(k, 8.3, 8.3, P.concrete, PAD);
  stripe(k, DOOR_W + 0.4, 0.12, P.white, { y: PAD, z: FRONT_Z + 1.05 });
  for (const sx of [-1, 1]) stripe(k, 0.12, 2.6, P.white, { x: sx * 2.55 - 0.2, y: PAD, z: FRONT_Z + 2.3 });

  // --- Arched shell with ribs -------------------------------------------------
  k.prism(archPoints(W, H), D, NAVY[0], { y: PAD, z: ZC });
  for (let i = 0; i < 5; i++) {
    k.prism(archPoints(W + 0.16, H + 0.08), 0.14, SLATE_DARK, { y: PAD - 0.02, z: ZC - D / 2 + 0.2 + i * ((D - 0.6) / 4) });
  }
  k.box(0.9, 0.1, D - 0.9, NAVY[2], { y: H + 0.12, z: ZC });
  for (let i = 0; i < 4; i++) k.lit.box(0.62, 0.03, 0.62, GLOW.windowCool, { y: H + 0.21, z: ZC - 1.4 + i * 0.9 });
  for (const vz of [-1.2, 0.8]) {
    k.cyl(0.18, 0.18, 0.5, 6, P.gunmetal, { x: 1.75, y: H * 0.78, z: ZC + vz });
    k.cyl(0.3, 0.3, 0.1, 6, P.gunmetal, { x: 1.75, y: H * 0.78 + 0.5, z: ZC + vz });
  }

  facade(k);
  // Name on top of the screen.
  for (const sx of [-1, 1]) k.box(0.16, 1.2, 0.16, SLATE, { x: sx * 1.8, y: PAD + FACADE_H - 0.1, z: FRONT_Z });
  k.bevelBox(5.1, 1.35, 0.26, 0.08, SLATE, { y: SIGN_Y, z: FRONT_Z });
  k.sign(PLACES['fold-hangar'].sign, 4.85, 1.15, { y: SIGN_Y + 0.1, z: FRONT_Z + 0.14 }, { board: '#1a2240', ink: '#f4f6fc', lit: true, frameless: true });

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
      [0, PAD + FACADE_H - 0.6, FRONT_Z + 0.3],
      [TRAY.x, 1.0, TRAY.z],
      [3.1, 0.8, 2.6],
    ],
    update(time: number) {
      const fold = foldAmount(time);
      wings[0].node.rotation.z = -fold * 0.9;
      wings[1].node.rotation.z = fold * 0.9;
      // Doors shut a little as the tray tucks in: same leaf length, new angle.
      const a = 1.15 - fold * 0.55;
      for (const d of doors) d.node.scale.set(Math.cos(a) / Math.cos(LEAF_ANGLE), 1, Math.sin(a) / Math.sin(LEAF_ANGLE));
    },
  };
};
