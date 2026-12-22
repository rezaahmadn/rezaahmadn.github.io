/**
 * office.ts — ADX Asia internal apps (2026): the company's head office, itself a
 * piece of ad space. A floodlit billboard on a steel frame towers over the roof
 * and a videotron with charts hangs on the facade. Before it, a gate with a
 * guard booth and a giant rubber stamp approving a document.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Kit } from './kit';
import { ADX, billboardHead, ledScreen } from './billboard';
import { GLOW, P } from './palette';
import { beam, lampPost, octPad, place, planter, smallTree } from './props';

const FLOOR_H = 1.08;
const FLOORS = 2;
const PODIUM = { w: 7.0, h: 1.1, d: 3.4, z: -2.0 };
const TOWER = { x: -0.35, z: -2.15, w: 5.4, d: 2.6 };
const PAD = 0.18;
const TOWER_Y = PAD + PODIUM.h;
const ROOF_Y = TOWER_Y + FLOORS * FLOOR_H;
const SCREEN_X = TOWER.x - 0.5;
const BOARD = { x: 0, y: ROOF_Y + 1.1, z: -0.95, w: 7.4, h: 2.3 };

/** Rise and press of the stamp (seconds). */
const STAMP_CYCLE = 6;
const STAMP_LIFT = 1.0;

/** The videotron: bars and a trend line across a 6×4 wall of LED modules. */
function chartScreen(k: Kit, x: number, y: number, z: number): void {
  const f = k.frame({ x, y, z });
  ledScreen(f, 4.3, 2.35, 6, 4);
  f.lit.box(3.8, 0.05, 0.03, ADX.white, { y: 0.42, z: 0.24 });
  const bars = [0.4, 0.65, 0.54, 0.86, 1.08, 1.36];
  const colors = [ADX.pink, ADX.pink, ADX.yellow, ADX.pink, ADX.yellow, ADX.red];
  const at = (i: number): number => -1.62 + i * 0.65;
  bars.forEach((h, i) => f.lit.box(0.42, h, 0.05, colors[i], { x: at(i), y: 0.47, z: 0.24 }));
  bars.slice(1).forEach((h, i) => beam(f.lit, [at(i), 0.72 + bars[i], 0.27], [at(i + 1), 0.72 + h, 0.27], 0.08, ADX.white));
}

/** The rooftop billboard on its trestle of steel. */
function roofBillboard(k: Kit): void {
  const { x, y, z, w, h } = BOARD;
  const foot = ROOF_Y + 0.15;
  for (const px of [-2.4, -0.8, 0.8, 2.4]) {
    const lx = x + TOWER.x / 2 + px;
    k.box(0.16, y + 0.4 - foot, 0.16, ADX.white, { x: lx, y: foot, z: z + 0.1 });
    beam(k, [lx, foot, TOWER.z - 1.1], [lx, y + h * 0.7, z - 0.25], 0.14, ADX.white);
  }
  for (const px of [-2.4, -0.8, 0.8]) {
    const lx = x + TOWER.x / 2 + px;
    beam(k, [lx, foot, z + 0.1], [lx + 1.6, y, z + 0.1], 0.1, ADX.white);
    beam(k, [lx + 1.6, foot, z + 0.1], [lx, y, z + 0.1], 0.1, ADX.white);
  }
  billboardHead(k, x, y, z, w, h, PLACES['office-hq'].sign);
}

/** Wave over 0..1: up and holding, then a quick press and a hold on the paper. */
function stampLift(time: number): number {
  const t = (time % STAMP_CYCLE) / STAMP_CYCLE;
  if (t < 0.3) return THREE.MathUtils.smoothstep(t, 0, 0.3);
  if (t < 0.78) return 1;
  if (t < 0.84) return 1 - ((t - 0.78) / 0.06) ** 2;
  return 0;
}

function approvalDesk(k: Kit): Kit {
  const at = { x: 2.35, y: PAD, z: 2.05, ry: 0.06 };
  const f = k.frame(at);
  f.bevelBox(3.0, 0.5, 2.5, 0.08, P.gunmetal);
  f.box(3.04, 0.1, 2.54, ADX.red, { y: 0.12 });
  // The document: heading, a few lines, and the box waiting for the stamp.
  f.box(2.6, 0.05, 2.15, ADX.white, { y: 0.5 });
  f.box(1.1, 0.02, 0.2, P.gunmetal, { x: -0.6, y: 0.55, z: -0.75 });
  for (let i = 0; i < 4; i++) f.box(i % 2 ? 0.8 : 1.05, 0.02, 0.1, P.stoneGrey, { x: i % 2 ? -0.72 : -0.6, y: 0.55, z: -0.4 + i * 0.25 });
  k.sign('APPROVED', 2.0, 0.5, { ...place(at, -0.1, 0.8, 0.56), rx: -Math.PI / 2, ry: at.ry + 0.06 }, { board: '#f3eee4', ink: '#e32219' });

  const stamp = k.part(place(at, 0.62, -0.25, 0.56));
  stamp.box(1.2, 0.14, 1.0, ADX.deep);
  stamp.bevelBox(1.3, 0.34, 1.1, 0.07, ADX.red, { y: 0.13 });
  stamp.box(1.32, 0.09, 1.12, ADX.white, { y: 0.24 });
  stamp.cyl(0.2, 0.36, 0.25, 8, P.woodDark, { y: 0.47 });
  stamp.cyl(0.17, 0.2, 0.55, 8, P.wood, { y: 0.7 });
  stamp.ball(0.4, P.wood, { y: 1.5 }, 1);
  return stamp;
}

function gate(k: Kit): Kit {
  // Guard booth, seen from its open window.
  const f = k.frame({ x: -3.55, y: PAD, z: 2.0 });
  f.box(1.3, 0.8, 1.3, ADX.white);
  f.box(1.34, 0.18, 1.34, ADX.red, { y: 0.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.12, 1.0, 0.12, ADX.white, { x: sx * 0.58, y: 0.8, z: sz * 0.58 });
  f.box(1.0, 0.95, 1.0, P.glassDark, { y: 0.8 });
  f.lit.box(0.9, 0.62, 0.04, GLOW.window, { y: 0.98, z: 0.52 });
  f.lit.box(0.04, 0.62, 0.9, GLOW.window, { x: 0.52, y: 0.98 });
  f.bevelBox(1.75, 0.2, 1.75, 0.06, ADX.red, { y: 1.8 });
  f.box(1.2, 0.1, 1.2, ADX.white, { y: 1.98 });

  // Barrier: motor post, catch post, and the arm on its own pivot.
  k.bevelBox(0.5, 1.1, 0.5, 0.06, P.gunmetal, { x: -3.0, y: PAD, z: 3.45 });
  k.box(0.56, 0.1, 0.56, ADX.red, { x: -3.0, y: PAD + 1.1, z: 3.45 });
  k.lit.ball(0.13, GLOW.beacon, { x: -3.0, y: PAD + 1.3, z: 3.45 });
  k.box(0.2, 0.85, 0.2, P.gunmetal, { x: 0.55, y: PAD, z: 3.45 });
  const arm = k.part({ x: -3.0, y: PAD + 0.92, z: 3.76 });
  const step = 0.52;
  for (let i = 0; i < 7; i++) arm.box(step, 0.22, 0.14, i % 2 ? ADX.white : ADX.red, { x: 0.1 + i * step, y: -0.11 });
  arm.box(0.5, 0.36, 0.2, P.darkMetal, { x: -0.3, y: -0.18 });
  return arm;
}

export const buildOfficeHQ: Builder = (k) => {
  octPad(k, 5.7, P.concrete.clone().multiplyScalar(1.15), PAD);
  k.box(2.2, 0.03, 5.0, P.concreteMid, { x: -1.2, y: PAD, z: 2.6 });

  // --- Podium with the glazed lobby --------------------------------------------
  const front = PODIUM.z + PODIUM.d / 2;
  k.bevelBox(PODIUM.w, PODIUM.h, PODIUM.d, 0.1, ADX.white, { y: PAD, z: PODIUM.z });
  k.box(PODIUM.w + 0.08, 0.2, PODIUM.d + 0.08, ADX.red, { y: TOWER_Y - 0.26, z: PODIUM.z });
  k.lit.box(6.2, 0.6, 0.05, GLOW.windowCool, { y: 0.4, z: front });
  for (let i = 0; i < 8; i++) k.box(0.1, 0.72, 0.1, ADX.white, { x: -3.15 + i * 0.9, y: 0.35, z: front + 0.02 });
  k.lit.box(1.3, 0.75, 0.08, GLOW.window, { x: -1.2, y: 0.2, z: front + 0.02 });
  k.box(2.2, 0.14, 0.9, ADX.white, { x: -1.2, y: 0.94, z: front + 0.45 });
  for (const sx of [-1, 1]) k.cyl(0.06, 0.06, 0.78, 6, P.steelLight, { x: -1.2 + sx * 0.95, y: PAD, z: front + 0.8 });

  // --- Tower ---------------------------------------------------------------------
  const face = TOWER.z + TOWER.d / 2;
  k.box(TOWER.w, FLOORS * FLOOR_H, TOWER.d, P.glassDark, { x: TOWER.x, y: TOWER_Y, z: TOWER.z });
  for (let f = 0; f <= FLOORS; f++) {
    k.box(TOWER.w + 0.18, 0.14, TOWER.d + 0.18, ADX.white, { x: TOWER.x, y: TOWER_Y + f * FLOOR_H - 0.07, z: TOWER.z });
  }
  for (let f = 0; f < FLOORS; f++) {
    const y = TOWER_Y + f * FLOOR_H + 0.25;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        k.lit.box(0.04, 0.66, 0.66, (f + i) % 2 ? GLOW.window : GLOW.windowCool, { x: TOWER.x + sx * (TOWER.w / 2), y, z: TOWER.z - 0.82 + i * 0.82 });
      }
    }
    k.lit.box(0.6, 0.66, 0.04, f ? GLOW.windowCool : GLOW.window, { x: TOWER.x + 2.25, y, z: face });
  }
  for (const x of [-2.7, 1.8, 2.7]) k.box(0.16, FLOORS * FLOOR_H, 0.2, ADX.white, { x: TOWER.x + x, y: TOWER_Y, z: face });
  k.box(TOWER.w + 0.3, 0.2, TOWER.d + 0.3, ADX.white, { x: TOWER.x, y: ROOF_Y, z: TOWER.z });
  chartScreen(k, SCREEN_X, TOWER_Y - 0.12, face + 0.15);
  roofBillboard(k);

  // --- Podium terrace beside the tower ------------------------------------------------
  k.box(1.15, 0.08, 2.9, P.leaf, { x: 2.8, y: TOWER_Y, z: PODIUM.z });
  smallTree(k, { x: 2.8, y: TOWER_Y + 0.05, z: -2.8 }, P.leafBright, 0.6);
  k.ball(0.35, P.leafBright, { x: 2.75, y: TOWER_Y + 0.3, z: -1.1 });

  // --- Plaza ------------------------------------------------------------------------------
  const arm = gate(k);
  const stamp = approvalDesk(k);
  planter(k, { x: -2.9, y: PAD, z: 0.35 }, 0.75);
  planter(k, { x: 0.35, y: PAD, z: 0.35 }, 0.75);
  planter(k, { x: 1.3, y: PAD, z: 4.4 }, 0.75);
  lampPost(k, { x: -4.6, y: PAD, z: 0.4 });

  return {
    collider: 3.7,
    clues: [
      [BOARD.x + 1.8, BOARD.y + BOARD.h, BOARD.z],
      [2.95, 1.7, 2.5],
      [-3.0, 1.6, 3.0],
      [SCREEN_X, TOWER_Y + 1.1, face + 0.4],
    ],
    update(time: number) {
      stamp.node.position.y = PAD + 0.56 + stampLift(time) * STAMP_LIFT;
      // The barrier lets someone through once per stamp cycle.
      arm.node.rotation.z = Math.max(0, Math.sin((time / STAMP_CYCLE) * Math.PI)) ** 6 * 0.8;
    },
  };
};
