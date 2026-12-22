/**
 * landmarks.ts — buildings for the non-project sites:
 *   - AI workshop: an open assembly line with five stations along a belt
 *     (spec → plan → implement → verify → ship), a stop gate and a sign-off desk;
 *   - Résumé post office: a tiled cottage, a CV coming out of a giant envelope
 *     and a red mailbox;
 *   - Japan signpost: city arrows under a cherry tree, and a packed suitcase.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { At, Kit } from './kit';
import type { Builder } from './types';
import { along, nameBoard, polygon } from './boards';
import { GLOW, P } from './palette';
import { beam, bench, crate, crateStack, lampPost, octPad, place, planter, rectPad } from './props';

const TAU = Math.PI * 2;
const smooth = (t: number): number => THREE.MathUtils.smoothstep(t, 0, 1);

// --- AI workshop -------------------------------------------------------------------

type Icon = ReadonlyArray<ReadonlyArray<readonly [number, number]>>;

/** Icons are outlines on a 1×1 screen centred on the origin. */
const rect = (x: number, y: number, w: number, h: number): Array<[number, number]> => [
  [x, y], [x + w, y], [x + w, y + h], [x, y + h],
];
const STATIONS: ReadonlyArray<{ name: string; screen: THREE.Color; body: THREE.Color; icon: Icon }> = [
  // A written page.
  { name: 'SPEC', screen: GLOW.screenBlue, body: P.blue, icon: [rect(-0.4, 0.2, 0.5, 0.13), rect(-0.4, -0.04, 0.8, 0.1), rect(-0.4, -0.26, 0.65, 0.1)] },
  // A checklist.
  { name: 'PLAN', screen: GLOW.neonCyan, body: P.teal, icon: [0.16, -0.08, -0.32].flatMap((y) => [rect(-0.42, y, 0.16, 0.16), rect(-0.16, y + 0.03, 0.56, 0.1)]) },
  // Code brackets.
  { name: 'IMPLEMENT', screen: GLOW.gold, body: P.orange, icon: [
    [[-0.2, 0.36], [-0.5, 0], [-0.2, -0.36], [-0.1, -0.26], [-0.32, 0], [-0.1, 0.26]],
    [[0.2, 0.36], [0.1, 0.26], [0.32, 0], [0.1, -0.26], [0.2, -0.36], [0.5, 0]],
  ] },
  // A tick.
  { name: 'VERIFY', screen: GLOW.screenGreen, body: P.olive, icon: [[[-0.42, 0.02], [-0.28, 0.16], [-0.1, -0.04], [0.3, 0.36], [0.44, 0.22], [-0.1, -0.32]]] },
  // An arrow leaving.
  { name: 'SHIP', screen: GLOW.neonPink, body: P.plum, icon: [[[-0.44, -0.12], [-0.02, -0.12], [-0.02, -0.36], [0.46, 0], [-0.02, 0.36], [-0.02, 0.12], [-0.44, 0.12]]] },
];
const STATION_GAP = 1.6;
const STATION_X = -0.28;
const SCREEN_INK = new THREE.Color(0x14181f);
const FLOOR_Y = 0.16;
const BELT_Y = 0.72;
const BELT_Z = 0.3;
const BELT_START = -4.62;
const BELT_END = 4.05;
const BOX_COUNT = 5;
const BOX_SIZE = 0.62;
/** The name stands right of centre, clear of the chimneys. */
const NAME_X = 0.75;
/** The stop gate stands between IMPLEMENT and VERIFY. */
const GATE_X = STATION_X + STATION_GAP / 2;
/** Seconds between two boxes: they move for the first half, then wait at the gate. */
const CYCLE = 3.6;

export const buildAIWorkshop: Builder = (k) => {
  rectPad(k, 10.2, 5.6, P.concrete, FLOOR_Y);
  for (const z of [1.0, -0.45]) k.box(8.4, 0.02, 0.12, P.yellow, { x: -0.55, y: FLOOR_Y, z });

  // --- Back wall, open to the sky, with the name along its top -------------------
  const wallZ = -2.45;
  k.box(9.8, 2.3, 0.24, P.steelLight, { y: FLOOR_Y, z: wallZ });
  for (let i = 0; i < 17; i++) k.box(0.14, 2.3, 0.08, P.steel, { x: -4.64 + i * 0.58, y: FLOOR_Y, z: wallZ + 0.14 });
  k.box(10.0, 0.2, 0.44, P.gunmetal, { y: FLOOR_Y + 2.3, z: wallZ });
  for (const sx of [-1, 1]) {
    k.prism([[0, 0], [1.5, 0], [1.5, 0.5], [0, 2.3]], 0.2, P.steelLight, { x: sx * 4.85, y: FLOOR_Y, z: wallZ, ry: -Math.PI / 2 });
    k.box(0.24, 2.6, 0.24, P.gunmetal, { x: sx * 4.85, y: FLOOR_Y, z: wallZ });
    k.box(0.16, 1.5, 0.16, P.gunmetal, { x: NAME_X + sx * 2.6, y: FLOOR_Y + 2.4, z: wallZ - 0.36 });
  }
  nameBoard(k, PLACES['ai-workshop'].sign, 7.2, 1.3, { x: NAME_X, y: FLOOR_Y + 2.62, z: wallZ, rx: -0.12 }, { board: '#14181f', ink: '#9fe7ff', lit: true }, P.orange);

  for (const [x, h] of [[-4.5, 5.9], [-3.75, 5.0]]) {
    k.cyl(0.24, 0.32, h, 8, P.roofTile, { x, y: FLOOR_Y, z: wallZ - 0.02 });
    k.cyl(0.34, 0.34, 0.2, 8, P.white, { x, y: FLOOR_Y + h - 0.5, z: wallZ - 0.02 });
  }

  // --- Conveyor --------------------------------------------------------------------
  const beltLen = BELT_END - BELT_START;
  const beltX = (BELT_END + BELT_START) / 2;
  k.box(beltLen, 0.2, 1.0, P.steel, { x: beltX, y: BELT_Y - 0.2, z: BELT_Z });
  k.box(beltLen, 0.04, 0.82, P.darkMetal, { x: beltX, y: BELT_Y, z: BELT_Z });
  for (let i = 0; i < 7; i++) k.box(0.14, BELT_Y - 0.3, 0.9, P.gunmetal, { x: BELT_START + 0.4 + i * ((beltLen - 0.8) / 6), y: FLOOR_Y, z: BELT_Z });
  // Tunnels at both ends, where boxes come and go.
  for (const [x, trim] of [[BELT_START, P.blue], [BELT_END, P.plum]] as const) {
    k.bevelBox(0.8, 1.25, 1.2, 0.07, trim, { x, y: FLOOR_Y, z: BELT_Z });
    k.box(0.04, 0.6, 0.85, P.darkMetal, { x: x - Math.sign(x) * 0.4, y: BELT_Y, z: BELT_Z });
  }

  // --- Stations behind the belt ------------------------------------------------------
  STATIONS.forEach((st, i) => {
    const x = STATION_X + (i - 2) * STATION_GAP;
    k.bevelBox(1.5, 1.15, 0.95, 0.07, st.body, { x, y: FLOOR_Y, z: -1.45 });
    const screen = { x, y: FLOOR_Y + 1.12, z: -1.5, rx: -0.35 };
    const f = k.frame(screen);
    f.bevelBox(1.42, 1.12, 0.16, 0.05, P.darkMetal, { z: -0.06 });
    f.lit.box(1.24, 0.94, 0.02, st.screen, { y: 0.09, z: 0.03 });
    for (const outline of st.icon) f.lit.prism(outline, 0.02, SCREEN_INK, { y: 0.56, z: 0.05 });
    nameBoard(k, st.name, 1.42, 0.42, { x, y: FLOOR_Y + 0.66, z: -0.82, rx: -0.45 }, { board: '#14181f', ink: '#ffffff', frameless: true }, st.body);
  });

  // --- Boxes on the belt, and the gate that stops them ------------------------------
  // At rest the third box waits just short of the gate.
  const restX = GATE_X - 0.62 - 2 * STATION_GAP;
  const boxes = k.part({ x: restX, y: BELT_Y + 0.04, z: BELT_Z });
  for (let i = 0; i < BOX_COUNT; i++) {
    const at = { x: i * STATION_GAP };
    boxes.bevelBox(BOX_SIZE, BOX_SIZE * 0.85, BOX_SIZE, 0.03, P.woodPale, at);
    boxes.box(0.14, BOX_SIZE * 0.87, BOX_SIZE + 0.02, P.cream, at);
  }

  for (const sz of [-1, 1]) k.box(0.16, sz < 0 ? 1.0 : 1.4, 0.16, P.white, { x: GATE_X, y: FLOOR_Y, z: BELT_Z + sz * 0.68 });
  const gate = k.part({ x: GATE_X, y: BELT_Y + 0.08, z: BELT_Z });
  gate.box(0.26, 0.5, 1.18, P.red);
  for (const z of [-0.3, 0.3]) gate.box(0.28, 0.52, 0.24, P.white, { z });
  const stop = { x: GATE_X, y: FLOOR_Y + 0.85, z: BELT_Z + 0.9, rx: -0.4 };
  const plate = k.frame(stop);
  plate.prism(polygon(8, 0.62), 0.08, P.white, {});
  plate.prism(polygon(8, 0.55), 0.1, P.red, { z: 0.02 });
  k.sign('STOP', 0.9, 0.4, along(stop, 0, -0.2, 0.08), { board: '#c5261e', ink: '#ffffff', frameless: true });

  // Robot arm on the near side of IMPLEMENT, working on the box in front of it.
  const arm = k.part({ x: STATION_X - STATION_GAP / 2, y: FLOOR_Y, z: 1.5 });
  arm.cyl(0.34, 0.42, 0.3, 8, P.darkMetal);
  arm.cyl(0.24, 0.28, 0.25, 8, P.orange, { y: 0.3 });
  beam(arm, [0, 0.5, 0], [0, 1.35, 0.12], 0.24, P.orange);
  arm.ball(0.2, P.darkMetal, { y: 1.38, z: 0.12 }, 1);
  beam(arm, [0, 1.38, 0.12], [0, 1.72, -0.95], 0.18, P.orange);
  arm.box(0.34, 0.12, 0.2, P.darkMetal, { y: 1.58, z: -0.98 });
  for (const sx of [-1, 1]) arm.box(0.07, 0.26, 0.12, P.darkMetal, { x: sx * 0.14, y: 1.36, z: -0.98 });

  // --- Sign-off desk at the end of the line ------------------------------------------
  const desk = { x: 3.95, y: FLOOR_Y, z: 1.75 };
  const top = desk.y + 0.88;
  k.box(1.8, 0.1, 1.15, P.woodPale, { ...desk, y: top - 0.1 });
  k.box(1.6, 0.78, 0.95, P.woodDark, desk);
  k.sign('SIGN-OFF', 1.5, 0.42, { x: desk.x, y: desk.y + 0.2, z: desk.z + 0.48 }, { board: '#f3e4c2', ink: '#1d5c34' });
  k.box(0.85, 0.03, 0.8, P.white, { x: desk.x - 0.42, y: top, z: desk.z + 0.05, ry: 0.1 });
  k.prism([[-0.28, 0.02], [-0.18, 0.12], [-0.06, -0.02], [0.22, 0.26], [0.32, 0.16], [-0.06, -0.22]], 0.02, P.leafBright, { x: desk.x - 0.42, y: top + 0.04, z: desk.z + 0.05, rx: -Math.PI / 2 });
  k.cyl(0.07, 0.1, 0.95, 6, P.gunmetal, { x: desk.x - 0.75, y: top, z: desk.z - 0.42 });
  k.lit.ball(0.24, GLOW.screenGreen, { x: desk.x - 0.75, y: top + 1.05, z: desk.z - 0.42 }, 1);
  const stamp = k.part({ x: desk.x + 0.42, y: top, z: desk.z });
  stamp.box(0.74, 0.12, 0.6, P.leaf);
  stamp.bevelBox(0.7, 0.24, 0.56, 0.05, P.red, { y: 0.12 });
  stamp.cyl(0.11, 0.2, 0.5, 8, P.wood, { y: 0.34 });
  stamp.ball(0.27, P.wood, { y: 0.95 }, 1);

  crateStack(k, { x: -3.7, y: FLOOR_Y, z: 1.85, ry: 0.2 }, 0.62);
  lampPost(k, { x: -4.7, y: FLOOR_Y, z: 2.35 });

  return {
    collider: 3.6,
    clues: [
      [STATION_X - STATION_GAP, FLOOR_Y + 1.7, -1.3],
      [GATE_X, stop.y, stop.z + 0.1],
      [desk.x + 0.42, top + 0.5, desk.z + 0.3],
    ],
    update(time: number) {
      const u = (time / CYCLE) % 1;
      const moved = smooth(u / 0.5);
      boxes.node.position.x = restX + (moved - 1) * STATION_GAP;
      const lift = u < 0.5 ? 1 - smooth((u - 0.42) / 0.08) : smooth((u - 0.92) / 0.08);
      gate.node.position.y = BELT_Y + 0.08 + lift * 0.55;
      arm.node.rotation.y = Math.sin(moved * TAU) * 0.35;
      stamp.node.position.y = top + 0.55 * Math.sin(smooth((u - 0.55) / 0.3) * Math.PI);
    },
  };
};

// --- Résumé post office ------------------------------------------------------------

/** A CV page (photo, name, sections of text) rising out of an opened envelope. */
function curriculumVitae(k: Kit, at: At): void {
  const f = k.frame(at);
  for (const sx of [-0.8, 0.8]) f.box(0.16, 2.3, 0.16, P.woodDark, { x: sx, y: -0.6, z: -0.26 });
  f.box(2.7, 1.55, 0.1, P.khaki, { y: -0.12, z: -0.12 });
  f.prism([[-1.35, 0], [1.35, 0], [0, 1.0]], 0.06, P.khaki, { y: 1.42, z: -0.14 });

  f.box(2.2, 3.3, 0.08, P.white.clone().multiplyScalar(1.15), {});
  const ink = P.gunmetal;
  f.box(0.76, 0.92, 0.04, P.blue, { x: -0.6, y: 2.18, z: 0.05 });
  f.prism([[-0.32, 0], [0.32, 0], [0.24, 0.26], [-0.24, 0.26]], 0.04, P.darkMetal, { x: -0.6, y: 2.2, z: 0.07 });
  f.prism(polygon(8, 0.2), 0.04, P.woodPale, { x: -0.6, y: 2.68, z: 0.08 });
  f.box(1.0, 0.2, 0.04, ink, { x: 0.42, y: 2.84, z: 0.05 });
  f.box(0.72, 0.1, 0.04, P.red, { x: 0.28, y: 2.64, z: 0.05 });
  for (let i = 0; i < 3; i++) f.box([0.95, 0.8, 0.9][i], 0.07, 0.04, P.stoneGrey, { x: [0.395, 0.32, 0.37][i], y: 2.44 - i * 0.14, z: 0.05 });
  for (const [y, widths] of [[1.9, [1.75, 1.5]], [1.38, [1.65, 1.8]]] as const) {
    f.box(0.6, 0.12, 0.04, P.red, { x: -0.65, y, z: 0.05 });
    widths.forEach((w, i) => f.box(w, 0.07, 0.04, P.stoneGrey, { x: -0.95 + w / 2, y: y - 0.15 - i * 0.14, z: 0.05 }));
  }

  // The envelope's front pocket, with its flaps, airmail edge and wax seal.
  f.box(2.7, 1.1, 0.1, P.cream, { y: -0.12, z: 0.12 });
  for (const sx of [-1, 1]) beam(f, [sx * 1.32, 0.95, 0.18], [0, 0.32, 0.18], 0.06, P.stoneDark);
  for (let i = 0; i < 9; i++) f.box(0.2, 0.13, 0.03, i % 2 ? P.blue : P.red, { x: -1.2 + i * 0.3, y: -0.11, z: 0.18 });
  f.prism(polygon(9, 0.22), 0.1, P.red, { y: 0.36, z: 0.2 });
}

export const buildPostOffice: Builder = (k) => {
  octPad(k, 5.4, P.stone, 0.18, P.stoneDark);
  const cv = { x: -3.1, y: 0.6, z: 2.45, ry: 0.12, rx: -0.5 };
  k.box(1.5, 0.04, 2.9, P.stoneDark, { y: 0.17, z: 3.0 });

  // Cottage (front faces +Z).
  const zc = -1.3;
  const depth = 3.0;
  const front = zc + depth / 2;
  k.box(5.0, 0.45, depth + 0.3, P.stoneGrey, { y: 0.15, z: zc });
  k.box(4.7, 2.2, depth, P.plaster, { y: 0.55, z: zc });
  for (const px of [-2.32, 2.32]) for (const pz of [-1, 1]) k.box(0.2, 2.2, 0.2, P.woodDark, { x: px, y: 0.55, z: zc + (pz * depth) / 2 });
  k.box(4.9, 0.16, depth + 0.2, P.woodDark, { y: 2.68, z: zc });
  k.prism([[-2.35, 0], [2.35, 0], [0, 1.45]], depth + 0.02, P.plaster, { y: 2.76, z: zc });
  // Tiled roof: two slabs with courses, and a ridge.
  const pitch = Math.atan2(1.55, 2.5);
  for (const sx of [-1, 1]) {
    const slab = k.frame({ x: sx * 1.42, y: 3.42, z: zc, rz: -sx * pitch });
    slab.box(3.35, 0.16, depth + 0.7, P.roofTile);
    for (let i = 0; i < 5; i++) slab.box(0.1, 0.06, depth + 0.72, P.redDark, { x: -1.4 + i * 0.7, y: 0.14 });
  }
  k.box(0.34, 0.24, depth + 0.8, P.redDark, { y: 4.3, z: zc });
  k.bevelBox(0.62, 1.4, 0.62, 0.05, P.stoneGrey, { x: 1.35, y: 3.3, z: zc - 0.7 });
  k.box(0.76, 0.14, 0.76, P.stoneDark, { x: 1.35, y: 4.7, z: zc - 0.7 });

  k.box(1.15, 1.75, 0.08, P.woodDark, { y: 0.45, z: front + 0.02 });
  k.box(0.95, 1.6, 0.1, P.blue, { y: 0.45, z: front + 0.04 });
  k.lit.box(0.6, 0.55, 0.04, GLOW.window, { y: 1.3, z: front + 0.1 });
  k.box(1.4, 0.14, 0.5, P.stoneDark, { y: 0.18, z: front + 0.3 });
  for (const sx of [-1, 1]) {
    k.box(1.15, 1.05, 0.08, P.woodDark, { x: sx * 1.45, y: 0.98, z: front });
    k.lit.box(0.95, 0.85, 0.04, GLOW.window, { x: sx * 1.45, y: 1.08, z: front + 0.04 });
    k.box(0.06, 0.85, 0.04, P.woodDark, { x: sx * 1.45, y: 1.08, z: front + 0.06 });
    k.box(1.15, 0.22, 0.32, P.wood, { x: sx * 1.45, y: 0.82, z: front + 0.18 });
    for (let i = 0; i < 4; i++) k.ball(0.14, i % 2 ? P.sakura : P.yellow, { x: sx * 1.45 - 0.42 + i * 0.28, y: 1.08, z: front + 0.18 });
  }

  // The name across the gable.
  const signZ = front + 0.55;
  nameBoard(k, PLACES['post-office'].sign, 4.2, 1.35, { x: 0.3, y: 2.42, z: signZ, rx: -0.08 }, { board: '#f3e4c2', ink: '#8f2417' }, P.red);
  for (const sx of [-1, 1]) k.box(0.14, 0.14, 0.38, P.woodDark, { x: 0.3 + sx * 1.7, y: 2.9, z: front + 0.17 });

  curriculumVitae(k, cv);

  // Red mailbox: a round-topped pillar box taking a letter.
  const mb = { x: 2.75, y: 0.18, z: 2.35, ry: -0.15 };
  k.cyl(0.95, 1.0, 0.18, 12, P.stoneGrey, mb);
  k.cyl(0.8, 0.8, 0.28, 12, P.darkMetal, place(mb, 0, 0, 0.16));
  k.cyl(0.72, 0.72, 1.75, 12, P.red, place(mb, 0, 0, 0.4));
  k.cyl(0.84, 0.84, 0.16, 12, P.redDark, place(mb, 0, 0, 2.1));
  k.cyl(0.4, 0.84, 0.36, 12, P.red, place(mb, 0, 0, 2.26));
  k.cyl(0.12, 0.4, 0.14, 12, P.red, place(mb, 0, 0, 2.62));
  k.box(1.0, 0.36, 0.16, P.redDark, place(mb, 0, 0.68, 1.55));
  k.box(0.84, 0.16, 0.04, P.darkMetal, place(mb, 0, 0.77, 1.65));
  k.bevelBox(0.84, 0.68, 0.12, 0.03, P.cream, place(mb, 0, 0.7, 0.5));
  k.sign('POST', 0.74, 0.36, place(mb, 0, 0.77, 0.66), { board: '#f3e4c2', ink: '#8f2417', frameless: true });
  const slot = place(mb, 0, 0.8, 1.72);
  const letter = k.part(slot);
  letter.box(0.7, 0.05, 0.62, P.white, { z: 0.2, rx: 0.35 });
  letter.box(0.16, 0.06, 0.14, P.blue, { x: 0.2, y: -0.06, z: 0.32, rx: 0.35 });

  // Parcels on a hand cart, a planter and a lamp.
  const cart = { x: 3.75, y: 0.18, z: -0.4, ry: 0.5 };
  k.box(1.3, 0.12, 0.9, P.steel, place(cart, 0, 0, 0.3));
  for (const wx of [-0.45, 0.45]) for (const wz of [-0.42, 0.42]) k.ball(0.17, P.darkMetal, place(cart, wx, wz, 0.17));
  crate(k, place(cart, -0.3, 0, 0.42), 0.6, P.khaki);
  crate(k, place(cart, 0.33, 0.05, 0.42), 0.5, P.woodPale);
  crate(k, place({ ...cart, ry: 0.9 }, -0.15, -0.2, 1.02), 0.42, P.cream);
  planter(k, { x: -3.6, y: 0.18, z: -0.7 });
  const pole = { x: -3.3, y: 0.18, z: -2.9 };
  k.cyl(0.07, 0.1, 6.3, 6, P.white, pole);
  k.ball(0.14, P.gold, { ...pole, y: 6.5 });
  k.prism([[0, 0], [1.5, 0.42], [0, 0.9]], 0.05, P.red, { ...pole, y: 5.4, ry: 0.2 });
  lampPost(k, { x: 4.6, y: 0.18, z: 1.0, ry: Math.PI });

  return {
    collider: 2.8,
    clues: [
      along(cv, 0.1, 1.9, 0.1),
      place(mb, 0, 0.8, 2.25),
    ].map(({ x = 0, y = 0, z = 0 }) => [x, y, z] as const),
    update(time: number) {
      // The letter waits in the slot, then slides out to be picked up.
      const out = Math.max(0, Math.sin(time * 0.9));
      letter.node.position.z = (slot.z ?? 0) + out * 0.28 - 0.12;
    },
  };
};

// --- Japan signpost ----------------------------------------------------------------

const CITIES: ReadonlyArray<{ label: string; y: number; yaw: number; points: 'left' | 'right' }> = [
  { label: 'SAPPORO 札幌', y: 3.55, yaw: 0.1, points: 'right' },
  { label: 'TOKYO 東京', y: 3.2, yaw: -0.08, points: 'left' },
  { label: 'NAGOYA 名古屋', y: 2.45, yaw: -0.1, points: 'right' },
  { label: 'OSAKA 大阪', y: 2.1, yaw: 0.05, points: 'left' },
  { label: 'FUKUOKA 福岡', y: 1.0, yaw: 0.14, points: 'left' },
];
/** The post stands right of centre, clear of the tree. */
const POST_X = 0.6;
const ARROW_H = 0.78;
const ARROW: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [2.75, 0], [3.35, ARROW_H / 2], [2.75, ARROW_H], [0, ARROW_H],
];
/** Blossom clusters around the crown: x, y, z, radius. */
const BLOSSOMS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.1, 4.55, -0.2, 0.95], [-1.05, 4.1, 0.1, 0.85], [0.85, 4.2, 0.0, 0.75], [-0.35, 3.75, 0.75, 0.72],
  [-1.75, 3.5, 0.25, 0.62], [1.5, 3.65, 0.3, 0.55], [0.55, 3.55, 0.85, 0.5], [-1.15, 3.3, 0.95, 0.5],
  [-0.7, 4.95, -0.5, 0.55], [0.5, 4.95, 0.1, 0.5], [-2.15, 3.0, 0.45, 0.4], [1.95, 3.25, 0.55, 0.36],
  [0.2, 3.9, -1.0, 0.8], [-1.0, 3.7, -0.8, 0.7],
];

export const buildJapanSignpost: Builder = (k) => {
  octPad(k, 5.3, P.leaf.clone().multiplyScalar(1.7), 0.2, P.stoneGrey);
  k.cyl(1.35, 1.35, 0.06, 12, P.stone, { x: POST_X, y: 0.17, z: 0.2 });
  for (let i = 0; i < 4; i++) {
    k.cyl(0.42, 0.46, 0.07, 6, k.vary(P.stone, 0.1), { x: POST_X + 0.22 * (i % 2 ? 1 : -1), y: 0.17, z: 1.95 + i * 0.82, ry: i });
  }

  // Post, arrows and the roofed name board on top.
  k.box(0.36, 4.7, 0.36, P.woodDark, { x: POST_X, y: 0.18 });
  k.bevelBox(0.8, 0.4, 0.8, 0.08, P.stoneGrey, { x: POST_X, y: 0.18 });
  CITIES.forEach(({ label, y, yaw, points }, i) => {
    const flip = points === 'left' ? -1 : 1;
    const outline = flip < 0 ? ARROW.map(([px, py]): [number, number] => [-px, py]).reverse() : ARROW;
    const at = { x: POST_X, y, z: 0.26 + (i % 2) * 0.02, ry: yaw };
    k.prism(outline, 0.14, k.vary(P.woodPale, 0.08), at);
    k.sign(label, 2.65, 0.62, along(at, flip * 1.43, 0.08, 0.075), { board: '#8a5a30', ink: '#fff4dc', frameless: true });
  });
  const boardY = 4.75;
  nameBoard(k, PLACES['japan-signpost'].sign, 4.2, 1.2, { x: POST_X, y: boardY, z: 0.3, rx: -0.1 }, { board: '#b5291c', ink: '#fff4dc' }, P.woodDark);
  k.prism([[-0.5, 0], [0.42, 0], [0.06, 0.34], [-0.1, 0.34]], 4.9, P.roofSlate, { x: POST_X, y: boardY + 1.38, z: 0, ry: Math.PI / 2 });
  k.box(5.1, 0.14, 0.24, P.darkMetal, { x: POST_X, y: boardY + 1.68, z: 0 });

  // Cherry tree: a forked, leaning trunk under uneven blossom.
  const tree = { x: -3.0, z: -1.7 };
  const at = (x: number, y: number, z: number): [number, number, number] => [tree.x + x, y, tree.z + z];
  beam(k, at(0.1, 0.1, 0), at(-0.15, 1.5, 0), 0.5, P.woodDark);
  beam(k, at(-0.15, 1.4, 0), at(0.05, 2.6, 0), 0.4, P.woodDark);
  beam(k, at(0, 2.3, 0), at(-1.3, 3.5, 0.2), 0.26, P.woodDark);
  beam(k, at(0, 2.4, 0), at(1.2, 3.6, 0.2), 0.24, P.woodDark);
  beam(k, at(0, 2.5, 0), at(-0.1, 4.2, -0.2), 0.26, P.woodDark);
  beam(k, at(-0.1, 2.0, 0), at(-0.6, 3.5, 0.8), 0.18, P.woodDark);
  const pinks = [P.sakura, P.sakuraDeep, P.sakura.clone().lerp(P.white, 0.45)];
  BLOSSOMS.forEach(([x, y, z, r], i) =>
    k.ball(r, k.vary(pinks[i % 3], 0.05), { x: tree.x + x, y, z: tree.z + z, sy: 0.8, ry: i, rz: i * 0.7 }, 1),
  );
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39;
    const r = 0.5 + (i % 6) * 0.38;
    k.box(0.2, 0.02, 0.14, pinks[i % 3], { x: tree.x + Math.cos(a) * r, y: 0.21, z: tree.z + 0.5 + Math.sin(a) * r, ry: a });
  }

  // Stone lantern.
  const lantern = { x: 4.5, z: -0.5 };
  k.cyl(0.55, 0.65, 0.3, 6, P.stoneGrey, { ...lantern, y: 0.18 });
  k.cyl(0.2, 0.26, 1.1, 6, P.stoneGrey, { ...lantern, y: 0.46 });
  k.cyl(0.55, 0.4, 0.2, 6, P.stoneGrey, { ...lantern, y: 1.5 });
  k.lit.box(0.58, 0.5, 0.58, GLOW.lantern, { ...lantern, y: 1.7 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.16, 0.5, 0.16, P.stoneGrey, { x: lantern.x + sx * 0.27, y: 1.7, z: lantern.z + sz * 0.27 });
  k.cyl(0.12, 0.85, 0.48, 6, P.stoneGrey, { ...lantern, y: 2.2 });
  k.ball(0.17, P.stoneGrey, { ...lantern, y: 2.76 });

  // The suitcase: strapped, stickered and ready to go.
  const bag = { x: 3.0, y: 0.24, z: 2.3, ry: -0.12, rx: -0.1 };
  const c = k.frame(bag);
  c.bevelBox(2.3, 1.55, 0.85, 0.12, P.blue);
  for (const sx of [-1, 1]) {
    c.box(0.24, 1.6, 0.9, P.wood, { x: sx * 0.62, y: -0.02 });
    c.box(0.34, 0.24, 0.06, P.gold, { x: sx * 0.62, y: 0.9, z: 0.46 });
    c.bevelBox(0.34, 0.34, 0.92, 0.06, P.woodPale, { x: sx * 1.02, y: -0.03 });
    c.bevelBox(0.34, 0.34, 0.92, 0.06, P.woodPale, { x: sx * 1.02, y: 1.24 });
    c.box(0.12, 0.26, 0.16, P.woodDark, { x: sx * 0.3, y: 1.52 });
  }
  c.box(0.74, 0.14, 0.18, P.woodDark, { y: 1.72 });
  c.prism(polygon(10, 0.25), 0.04, P.white, { x: -0.12, y: 1.05, z: 0.44 });
  c.prism(polygon(10, 0.13), 0.05, P.red, { x: -0.12, y: 1.05, z: 0.45 });
  c.box(0.42, 0.3, 0.03, P.sakura, { x: 0.12, y: 0.36, z: 0.44, rz: 0.2 });

  bench(k, { x: -3.0, y: 0.2, z: 1.1, ry: 0.5 });

  // Two flurries of falling petals, half a fall apart.
  const flurries = [0, 1].map((n) => {
    const flurry = k.part({ x: tree.x, z: tree.z + 0.6 });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39 + n;
      flurry.box(0.17, 0.03, 0.12, pinks[i % 3], { x: Math.cos(a) * (0.6 + i * 0.2), y: (i % 3) * 0.4, z: Math.sin(a) * (0.6 + i * 0.14), rx: i, ry: a });
    }
    return flurry;
  });

  return {
    collider: 1.2,
    clues: [
      [POST_X + 1.5, 2.9, 0.5],
      [bag.x, 1.1, bag.z + 0.5],
    ],
    update(time: number) {
      flurries.forEach((flurry, n) => {
        const t = (time * 0.16 + n * 0.5) % 1;
        flurry.node.position.y = 3.0 - t * 3.0;
        flurry.node.rotation.y = t * 1.6 + n;
        flurry.node.scale.setScalar(Math.min(1, t * 6, (1 - t) * 6) + 0.001);
      });
    },
  };
};
