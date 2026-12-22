/**
 * billboard.ts — ADX Asia (2022): a billboard yard. A big two-legged roadside
 * billboard over a zinc-fenced lot, a smaller panel where a fresh poster (a web
 * page layout) is half pasted over the old one, a pile of STACK crates and a
 * workshop hut.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Kit } from './kit';
import { GLOW, P } from './palette';
import { barrel, beam, lampPost, place, planter, rectPad } from './props';
import type { SignRequest } from './signs';

const BRAND = 0xdc5f1c;

/** What the two ADX Asia sites share: one accent and one way to paint the name. */
export const ADX = {
  accent: P.orange,
  /** The accent as an unlit colour, matching the sign board. */
  glow: new THREE.Color(BRAND),
  sign: { board: '#dc5f1c', ink: '#fff6e0', lit: true, frameless: true } satisfies SignRequest['style'],
};

const SKYLINE = new THREE.Color(0x7c2c14);
const DUSK = new THREE.Color(0xf6a93c);
const PAPER = new THREE.Color(0xf7ecd2);

const BOARD_W = 7.2;
const BOARD_H = 2.9;
const BOARD_Y = 3.1;
const BOARD_Z = -2.5;

function billboard(k: Kit): void {
  for (const sx of [-1, 1]) {
    const x = sx * 2.3;
    k.bevelBox(1.0, 0.45, 1.0, 0.1, P.concreteMid, { x, y: 0.16, z: BOARD_Z - 0.3 });
    k.box(0.36, BOARD_Y + 1.6, 0.36, ADX.accent, { x, y: 0.5, z: BOARD_Z - 0.3 });
    beam(k, [x, 0.4, BOARD_Z - 1.3], [x, BOARD_Y + 0.6, BOARD_Z - 0.45], 0.2, P.gunmetal);
  }
  beam(k, [-2.3, 0.7, BOARD_Z - 0.3], [2.3, 2.9, BOARD_Z - 0.3], 0.13, P.gunmetal);
  beam(k, [2.3, 0.7, BOARD_Z - 0.3], [-2.3, 2.9, BOARD_Z - 0.3], 0.13, P.gunmetal);

  k.bevelBox(BOARD_W, BOARD_H, 0.4, 0.08, P.gunmetal, { y: BOARD_Y, z: BOARD_Z });
  const face = BOARD_Z + 0.2;
  const w = BOARD_W - 0.3;
  const y0 = BOARD_Y + 0.15;
  k.sign(PLACES['billboard-yard'].sign, w, 1.75, { y: y0 + 0.85, z: face + 0.03 }, ADX.sign);
  // City skyline at dusk along the bottom of the ad.
  k.lit.box(w, 0.86, 0.04, DUSK, { y: y0, z: face });
  k.lit.prism([[-0.75, 0], [-0.65, 0.38], [-0.38, 0.65], [0, 0.75], [0.38, 0.65], [0.65, 0.38], [0.75, 0]], 0.02, PAPER, { x: 2.1, y: y0, z: face + 0.03 });
  k.lit.box(w, 0.22, 0.03, SKYLINE, { y: y0, z: face + 0.04 });
  const blocks = [0.45, 0.68, 0.38, 0.78, 0.56, 0.34, 0.64, 0.42, 0.74, 0.3, 0.36, 0.6];
  blocks.forEach((h, i) => k.lit.box(0.42, h, 0.03, SKYLINE, { x: -3.15 + i * 0.57, y: y0, z: face + 0.04 }));
  k.lit.box(w, 0.07, 0.03, PAPER, { y: y0, z: face + 0.07 });

  // Catwalk under the board, with floodlights on arms.
  k.box(BOARD_W, 0.08, 0.8, P.steel, { y: BOARD_Y - 0.12, z: BOARD_Z + 0.45 });
  k.box(BOARD_W, 0.14, 0.06, ADX.accent, { y: BOARD_Y - 0.15, z: BOARD_Z + 0.86 });
  for (const x of [-2.7, -0.9, 0.9, 2.7]) {
    beam(k, [x, BOARD_Y - 0.08, BOARD_Z + 0.7], [x, BOARD_Y - 0.02, BOARD_Z + 1.35], 0.07, P.gunmetal);
    k.bevelBox(0.46, 0.2, 0.3, 0.04, P.darkMetal, { x, y: BOARD_Y - 0.05, z: BOARD_Z + 1.4, rx: -0.5 });
    k.lit.box(0.36, 0.05, 0.2, GLOW.lamp, { x, y: BOARD_Y + 0.13, z: BOARD_Z + 1.32, rx: -0.5 });
  }
  // Aircraft-warning lights; they also lift the floating label clear of the name.
  for (const sx of [-1, 1]) {
    k.box(0.09, 1.1, 0.09, P.gunmetal, { x: sx * 3.2, y: BOARD_Y + BOARD_H, z: BOARD_Z });
    k.lit.ball(0.15, GLOW.beacon, { x: sx * 3.2, y: BOARD_Y + BOARD_H + 1.15, z: BOARD_Z });
  }
  // Service ladder on the left leg.
  for (const dx of [-0.2, 0.2]) k.box(0.05, BOARD_Y - 0.6, 0.05, P.steelLight, { x: -2.3 + dx, y: 0.5, z: BOARD_Z - 0.02 });
  for (let i = 0; i < 8; i++) k.box(0.4, 0.05, 0.05, P.steelLight, { x: -2.3, y: 0.7 + i * 0.3, z: BOARD_Z - 0.02 });
}

/** The half-pasted panel; returns the loose edge of the new poster. */
function posterPanel(k: Kit): Kit {
  const at = { x: 2.35, y: 0.16, z: 1.2, ry: -0.08 };
  const f = k.frame(at);
  for (const sx of [-1, 1]) f.box(0.2, 2.2, 0.2, P.woodDark, { x: sx * 1.25, z: -0.12 });
  f.bevelBox(3.3, 2.4, 0.18, 0.05, P.woodDark, { y: 0.7 });
  // The old poster: faded, with bare patches where it was scraped off.
  f.box(3.1, 2.2, 0.03, P.stoneDark, { y: 0.8, z: 0.09 });
  f.box(1.2, 0.5, 0.03, P.concreteMid, { x: 0.9, y: 2.3, z: 0.1 });
  f.box(0.5, 0.7, 0.03, P.stone, { x: 1.2, y: 1.5, z: 0.1, rz: 0.12 });
  f.box(0.7, 0.35, 0.03, P.stone, { x: 0.8, y: 0.95, z: 0.1, rz: -0.15 });
  // The new one, a web page: browser bar, picture, headline, button.
  const z = 0.12;
  f.lit.box(2.0, 2.2, 0.02, PAPER, { x: -0.55, y: 0.8, z });
  f.lit.box(2.0, 0.34, 0.02, ADX.glow, { x: -0.55, y: 2.66, z: z + 0.015 });
  for (let i = 0; i < 3; i++) f.lit.box(0.14, 0.14, 0.02, PAPER, { x: -1.38 + i * 0.23, y: 2.76, z: z + 0.03 });
  f.lit.box(0.8, 0.86, 0.02, new THREE.Color(0x2f8f88), { x: -1.02, y: 1.62, z: z + 0.015 });
  f.lit.prism([[-0.4, 0], [0.4, 0], [0.12, 0.5], [-0.1, 0.24], [-0.22, 0.38]], 0.02, new THREE.Color(0x1d5f5b), { x: -1.02, y: 1.62, z: z + 0.035 });
  for (const [y, w] of [[2.26, 0.78], [2.0, 0.78], [1.74, 0.5]] as const) {
    f.lit.box(w, 0.14, 0.02, SKYLINE, { x: -0.47 + w / 2, y, z: z + 0.015 });
  }
  f.lit.box(0.9, 0.34, 0.02, ADX.glow, { x: -0.97, y: 1.06, z: z + 0.015 });

  // Paste-up kit: ladder against the panel, bucket and brush, the rest of the roll.
  for (const dx of [-0.26, 0.26]) beam(f, [1.2 + dx, 0, 1.15], [1.2 + dx, 2.95, 0.2], 0.09, P.woodPale);
  for (let i = 1; i < 8; i++) f.box(0.54, 0.07, 0.07, P.woodPale, { x: 1.2, y: i * 0.37, z: 1.15 - i * 0.119 });
  f.cyl(0.3, 0.23, 0.46, 8, P.steelLight, { x: -0.1, z: 0.95 });
  f.cyl(0.25, 0.25, 0.03, 8, P.white, { x: -0.1, y: 0.45, z: 0.95 });
  beam(f, [-0.1, 0.4, 0.95], [0.18, 0.95, 0.85], 0.07, P.wood);
  f.cyl(0.21, 0.21, 1.5, 8, PAPER, { x: -1.6, y: 0.21, z: 1.2, rz: -Math.PI / 2, ry: 0.25 });
  f.cyl(0.225, 0.225, 0.2, 8, ADX.accent, { x: -1.4, y: 0.21, z: 1.15, rz: -Math.PI / 2, ry: 0.25 });

  const flap = k.part({ ...place(at, 0.45, 0.13), y: 0.96 });
  flap.box(0.42, 2.2, 0.025, PAPER, { x: 0.2, ry: -0.35 });
  flap.box(0.42, 2.2, 0.025, PAPER, { x: 0.52, z: 0.24, ry: -0.95 });
  return flap;
}

function stackCrates(k: Kit): void {
  const long = (x: number, y: number, z: number, ry: number): void => {
    const f = k.frame({ x, y, z, ry });
    f.bevelBox(2.3, 1.0, 1.2, 0.07, k.vary(P.woodPale, 0.08));
    for (const sx of [-1, 1]) f.box(0.2, 1.02, 1.24, P.wood, { x: sx * 0.98 });
    f.box(2.34, 0.1, 1.24, P.wood);
    k.sign('STACK', 1.7, 0.66, { ...place({ x, y, z, ry }, 0, 0.62), y: y + 0.2 }, { board: '#dc5f1c', ink: '#fff6e0', frameless: true });
  };
  long(-2.35, 0.16, 2.95, 0.12);
  long(-2.2, 1.17, 2.85, -0.06);
  k.bevelBox(0.8, 0.75, 0.8, 0.06, P.woodPale, { x: -0.55, y: 0.16, z: 3.15, ry: -0.35 });
  k.box(0.84, 0.14, 0.84, ADX.accent, { x: -0.55, y: 0.46, z: 3.15, ry: -0.35 });
}

function hut(k: Kit): void {
  const f = k.frame({ x: -3.0, y: 0.16, z: -0.55 });
  f.box(1.9, 1.75, 1.5, P.cream);
  f.box(1.96, 0.35, 1.56, P.concreteMid);
  f.box(0.6, 1.3, 0.08, P.teal, { x: 0.5, z: 0.75 });
  f.box(0.86, 0.72, 0.08, P.woodDark, { x: -0.4, y: 0.72, z: 0.75 });
  f.lit.box(0.7, 0.56, 0.06, GLOW.window, { x: -0.4, y: 0.8, z: 0.78 });
  // Lean-to roof of corrugated zinc.
  for (let i = 0; i < 8; i++) {
    f.box(0.29, 0.1, 2.2, i % 2 ? P.roofTile : ADX.accent, { x: -1.02 + i * 0.29, y: 1.82, z: 0.1, rx: 0.16 });
  }
}

export const buildBillboardYard: Builder = (k) => {
  rectPad(k, 8.3, 8.3, P.concrete, 0.16);
  // Tyre-worn drive and yard markings.
  k.box(2.2, 0.02, 3.4, P.concreteMid, { x: 0, y: 0.16, z: 2.4 });
  for (let i = 0; i < 4; i++) k.box(0.16, 0.02, 0.5, P.yellow, { x: 0, y: 0.18, z: 1.1 + i * 0.85 });

  // Zinc fence round the back.
  const zinc = [P.steelLight, P.steel, P.gravel];
  for (let i = 0; i < 16; i++) k.box(0.5, 1.15 + (i % 3) * 0.06, 0.1, zinc[i % 3], { x: -3.75 + i * 0.5, y: 0.1, z: -3.95 });
  for (let i = 0; i < 6; i++) {
    k.box(0.1, 1.15 + (i % 3) * 0.06, 0.5, zinc[(i + 1) % 3], { x: -3.98, y: 0.1, z: -3.7 + i * 0.5 });
    k.box(0.1, 1.15 + (i % 2) * 0.06, 0.5, zinc[i % 3], { x: 3.98, y: 0.1, z: -3.7 + i * 0.5 });
  }

  billboard(k);
  const flap = posterPanel(k);
  stackCrates(k);
  hut(k);
  barrel(k, { x: 3.4, y: 0.16, z: -1.6 }, P.teal);
  barrel(k, { x: 2.7, y: 0.16, z: -1.9 }, ADX.accent);
  planter(k, { x: 3.55, y: 0.16, z: 3.5 }, 0.8);
  lampPost(k, { x: -3.75, y: 0.16, z: 1.0 }, 2.4);

  return {
    collider: 3.6,
    clues: [
      [3.0, BOARD_Y - 0.1, BOARD_Z + 0.3],
      [-2.2, 2.2, 2.9],
      [1.9, 2.0, 1.35],
    ],
    update(time: number) {
      // The unpasted edge of the poster lifts in the wind.
      flap.node.rotation.y = -0.3 + Math.sin(time * 2.1) * 0.16 + Math.sin(time * 5.3) * 0.04;
    },
  };
};
