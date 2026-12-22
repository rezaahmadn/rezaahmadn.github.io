/**
 * arcade.ts — dumb-dumb-man: a neon arcade hall behind a raised board-game
 * plaza. A trapdoor gapes over spikes in the checkered floor, two cabinets are
 * joined by a glowing cable with moves running along it, the door is a phone,
 * and a giant die and pawn stand on the roof.
 */

import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Kit, Shapes } from './kit';
import { GLOW, P } from './palette';
import { beam, lampPost, rectPad } from './props';

const TILES = 8;
const BASE = 0.1;
/** Top of the raised plaza; the trapdoor pit goes down to BASE. */
const FLOOR = 0.62;
const HALL = { w: 6.6, h: 3.1, d: 3.5, z: -2.25 };
const FRONT = HALL.z + HALL.d / 2;
/** The pit: a 2×2 hole in the tiles. */
const PIT = { x: 2, z: 2 };
const DOOR_X = -1.45;
const CABINETS = [-3.15, 0.25] as const;
const CABINET_Z = 0.55;

/** A die with pips on its top, front (+Z) and right (+X) faces. */
function die(d: Shapes): void {
  const s = 1.5;
  d.bevelBox(s, s, s, 0.16, P.cream);
  const pip = (px: number, py: number, pz: number): void => d.ball(0.13, P.darkMetal, { x: px, y: py, z: pz });
  const o = s / 2 + 0.01;
  // Top: five.
  for (const [px, pz] of [[-0.4, -0.4], [0.4, -0.4], [0, 0], [-0.4, 0.4], [0.4, 0.4]]) pip(px, s + 0.01, pz);
  // Front: three (diagonal).
  for (const t of [-0.4, 0, 0.4]) pip(t, s / 2 + t, o);
  // Right: two.
  pip(o, s / 2 + 0.35, -0.35);
  pip(o, s / 2 - 0.35, 0.35);
}

/** A game pawn of height ~2 × `s`. */
function pawn(f: Shapes, s: number, color: typeof P.red): void {
  f.cyl(0.55 * s, 0.65 * s, 0.3 * s, 10, color);
  f.cyl(0.22 * s, 0.42 * s, 1.0 * s, 10, color, { y: 0.3 * s });
  f.ball(0.38 * s, color, { y: 1.55 * s }, 1);
}

function plaza(k: Kit): void {
  rectPad(k, 8.3, 8.3, P.darkMetal, BASE, P.concreteDark);
  const tone = (i: number, j: number): typeof P.red => ((i + j) % 2 === 0 ? P.cream : P.teal);
  for (let i = 0; i < TILES; i++) {
    for (let j = 0; j < TILES; j++) {
      const x = i - (TILES - 1) / 2;
      const z = j - (TILES - 1) / 2;
      const hole = Math.abs(x - PIT.x) < 1 && Math.abs(z - PIT.z) < 1;
      const underHall = z < FRONT - 1;
      if (hole || underHall) continue;
      k.box(0.96, 0.08, 0.96, k.vary(tone(i, j), 0.05), { x, y: FLOOR - 0.08, z });
    }
  }
  // Raised slab under the tiles, in four pieces round the pit.
  const slab = (x0: number, x1: number, z0: number, z1: number): void =>
    k.box(x1 - x0, FLOOR - BASE - 0.05, z1 - z0, P.gunmetal, { x: (x0 + x1) / 2, y: BASE, z: (z0 + z1) / 2 });
  slab(-4, PIT.x - 1, -4, 4);
  slab(PIT.x + 1, 4, -4, 4);
  slab(PIT.x - 1, PIT.x + 1, -4, PIT.z - 1);
  slab(PIT.x - 1, PIT.x + 1, PIT.z + 1, 4);

  // --- Trapdoor: glowing rim, spikes below, the lid flung back on its hinge -------
  const { x, z } = PIT;
  k.lit.box(2, 0.05, 0.05, GLOW.beacon, { x, y: BASE + 0.2, z: z - 0.98 });
  for (const sx of [-1, 1]) k.lit.box(0.05, 0.05, 2, GLOW.beacon, { x: x + sx * 0.98, y: BASE + 0.2, z });
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) k.cyl(0, 0.2, 0.46, 4, (i + j) % 2 ? P.white : P.signalRed, { x: x - 0.72 + i * 0.48, y: BASE, z: z - 0.6 + j * 0.6, ry: 0.4 });
  }
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? P.darkMetal : P.yellow;
    const d = -0.98 + i * 0.28;
    k.box(0.28, 0.06, 0.16, c, { x: x + d, y: FLOOR, z: z + 1.06 });
    k.box(0.16, 0.06, 0.28, c, { x: x - 1.06, y: FLOOR, z: z + d });
    k.box(0.16, 0.06, 0.28, c, { x: x + 1.06, y: FLOOR, z: z + d });
  }
  const lid = k.frame({ x, y: FLOOR + 0.06, z: z - 1.02, rx: -0.42 });
  for (let i = 0; i < 5; i++) lid.box(0.38, 1.9, 0.12, k.vary(P.woodPale, 0.12), { x: -0.8 + i * 0.4 });
  for (const y of [0.25, 1.45]) lid.box(2.0, 0.2, 0.08, P.wood, { y, z: 0.09 });
  beam(lid, [-0.85, 0.45, 0.09], [0.85, 1.45, 0.09], 0.16, P.wood);
  for (const sx of [-1, 1]) k.cyl(0.1, 0.1, 0.4, 6, P.gold, { x: x + sx * 0.6 + 0.2, y: FLOOR + 0.06, z: z - 1.0, rz: Math.PI / 2 });

  // Two players on the board: one safe, one about to find out.
  pawn(k.frame({ x: -0.5, y: FLOOR, z: 3.35 }), 0.5, P.red);
  pawn(k.frame({ x: 0.92, y: FLOOR + 0.12, z: 2.5, rz: -0.5 }), 0.5, P.blue);
}

/** The door, framed as a phone. */
function phoneDoor(k: Kit): void {
  const f = k.frame({ x: DOOR_X, y: FLOOR - 0.02, z: FRONT });
  f.bevelBox(1.96, 2.62, 0.3, 0.14, P.steelLight, { z: 0.1 });
  f.bevelBox(1.86, 2.56, 0.4, 0.14, P.darkMetal, { y: 0.02, z: 0.14 });
  f.box(0.12, 0.5, 0.16, P.steelLight, { x: 1.0, y: 1.6, z: 0.12 }); // side button
  f.lit.box(1.5, 2.06, 0.04, GLOW.window, { y: 0.3, z: 0.34 });
  f.lit.box(1.5, 0.32, 0.04, GLOW.neonPink, { y: 2.04, z: 0.355 });
  f.box(0.6, 0.16, 0.06, P.darkMetal, { y: 2.2, z: 0.37 });
  f.lit.box(0.6, 0.08, 0.04, GLOW.clockFace, { y: 0.14, z: 0.34 });
  // Two door leaves with handles, drawn on the screen.
  f.box(0.06, 1.72, 0.05, P.woodDark, { y: 0.32, z: 0.36 });
  for (const sx of [-1, 1]) {
    f.lit.box(0.54, 0.68, 0.03, GLOW.neonCyan, { x: sx * 0.38, y: 1.2, z: 0.36 });
    f.box(0.08, 0.36, 0.1, P.darkMetal, { x: sx * 0.14, y: 0.75, z: 0.39 });
  }
  f.box(1.7, 0.05, 0.7, P.red, { z: 0.75, y: 0.02 }); // doormat
}

function cabinet(k: Kit, x: number, ry: number, body: typeof P.red, screen: typeof P.red): void {
  const f = k.frame({ x, y: FLOOR, z: CABINET_Z, ry });
  // Side profile, extruded across the cabinet's width.
  const side: ReadonlyArray<readonly [number, number]> = [[-0.45, 0], [0.4, 0], [0.4, 0.8], [0.55, 0.92], [0.55, 1.02], [0.18, 1.18], [0.0, 1.85], [0.38, 1.95], [0.38, 2.3], [-0.45, 2.3]];
  f.prism(side, 1.0, P.darkMetal, { ry: -Math.PI / 2 });
  for (const sx of [-1, 1]) f.prism(side, 0.1, body, { x: sx * 0.53, ry: -Math.PI / 2, sx: 1.06, sy: 1.02 });
  f.lit.box(0.86, 0.68, 0.04, screen, { y: 1.18, z: 0.2, rx: -0.262 });
  f.box(0.24, 0.24, 0.05, P.cream, { x: -0.16, y: 1.3, z: 0.2, rx: -0.262 });
  f.box(0.24, 0.24, 0.05, body, { x: 0.12, y: 1.54, z: 0.13, rx: -0.262 });
  f.lit.box(0.9, 0.28, 0.04, GLOW.gold, { y: 1.98, z: 0.39 });
  f.ball(0.09, P.signalRed, { x: -0.26, y: 1.26, z: 0.42 });
  f.lit.ball(0.07, GLOW.neonPink, { x: 0.12, y: 1.12, z: 0.42 });
  f.lit.ball(0.07, GLOW.gold, { x: 0.32, y: 1.12, z: 0.42 });
  f.box(0.5, 0.36, 0.06, P.gunmetal, { y: 0.25, z: 0.4 });
  f.lit.box(0.08, 0.16, 0.03, GLOW.lantern, { y: 0.36, z: 0.44 });
}

/** The link cable on the floor, t = 0 at the left cabinet and 1 at the right one. */
function cablePoint(t: number): [number, number, number] {
  const [a, b] = CABINETS;
  return [a + (b - a) * t, FLOOR + 0.1, CABINET_Z + 0.45 + 1.35 * Math.sin(Math.PI * t) ** 0.7];
}

export const buildArcadeHall: Builder = (k) => {
  plaza(k);

  // --- Hall (front faces +Z) ---------------------------------------------------
  const top = FLOOR + HALL.h;
  k.bevelBox(HALL.w, HALL.h, HALL.d, 0.12, P.plum, { y: FLOOR, z: HALL.z });
  k.box(HALL.w + 0.16, 0.3, HALL.d + 0.16, P.darkMetal, { y: FLOOR - 0.05, z: HALL.z });
  k.box(HALL.w + 0.3, 0.22, HALL.d + 0.3, P.teal, { y: top - 0.05, z: HALL.z });
  // Marquee: the name across the whole front, ARCADE on the step above it.
  k.bevelBox(7.9, 1.55, 0.5, 0.08, P.plum, { y: top - 0.3, z: FRONT + 0.1 });
  k.box(8.0, 0.14, 0.66, P.teal, { y: top + 1.2, z: FRONT + 0.1 });
  k.box(8.0, 0.14, 0.66, P.teal, { y: top - 0.36, z: FRONT + 0.1 });
  k.sign(PLACES['arcade-hall'].sign, 7.4, 1.08, { y: top - 0.08, z: FRONT + 0.37 }, { board: '#1d1430', ink: '#ffd9ec', lit: true, frameless: true });
  k.bevelBox(3.0, 0.8, 0.4, 0.06, P.plum, { y: top + 1.3, z: FRONT + 0.05 });
  k.sign('ARCADE', 2.6, 0.56, { y: top + 1.4, z: FRONT + 0.26 }, { board: '#1d1430', ink: '#ff8ac8', lit: true, frameless: true });
  // Bulb chase around the marquee.
  for (let i = 0; i < 20; i++) {
    const c = i % 2 ? GLOW.gold : GLOW.neonPink;
    const x = -3.7 + i * (7.4 / 19);
    k.lit.ball(0.08, c, { x, y: top + 1.09, z: FRONT + 0.4 });
    k.lit.ball(0.08, c, { x, y: top - 0.16, z: FRONT + 0.4 });
  }
  // Neon strips along the roof edge.
  k.lit.box(HALL.w + 0.3, 0.07, 0.07, GLOW.neonCyan, { y: top + 0.17, z: HALL.z - HALL.d / 2 - 0.12 });
  for (const sx of [-1, 1]) k.lit.box(0.07, 0.07, HALL.d, GLOW.neonCyan, { x: sx * (HALL.w / 2 + 0.12), y: top + 0.17, z: HALL.z });

  phoneDoor(k);
  // Show window and side portholes.
  k.box(1.7, 1.3, 0.12, P.teal, { x: 2.2, y: FLOOR + 1.1, z: FRONT });
  k.lit.box(1.5, 1.1, 0.08, GLOW.neonPink, { x: 2.2, y: FLOOR + 1.2, z: FRONT + 0.04 });
  k.box(0.08, 1.1, 0.12, P.teal, { x: 2.2, y: FLOOR + 1.2, z: FRONT + 0.05 });
  for (const sx of [-1, 1]) {
    for (const dz of [-0.9, 0.6]) {
      k.cyl(0.45, 0.45, 0.12, 8, P.teal, { x: sx * (HALL.w / 2) - 0.06, y: 2.2, z: HALL.z + dz, rz: -Math.PI / 2 });
      k.lit.cyl(0.33, 0.33, 0.16, 8, GLOW.neonPink, { x: sx * (HALL.w / 2) - 0.08, y: 2.2, z: HALL.z + dz, rz: -Math.PI / 2 });
    }
  }

  // --- Two linked cabinets ---------------------------------------------------------
  cabinet(k, CABINETS[0], 0.15, P.blue, GLOW.screenGreen);
  cabinet(k, CABINETS[1], -0.15, P.red, GLOW.screenBlue);
  const SEGMENTS = 14;
  for (let i = 0; i < SEGMENTS; i++) beam(k.lit, cablePoint(i / SEGMENTS), cablePoint((i + 1) / SEGMENTS), 0.15, GLOW.neonCyan);
  const pulse = k.part();
  pulse.lit.ball(0.22, GLOW.clockFace, {}, 1);

  // --- Roof toys ---------------------------------------------------------------------
  die(k.frame({ x: 1.6, y: top + 0.15, z: HALL.z - 0.4, ry: 0.5 }));
  pawn(k.frame({ x: -1.7, y: top + 0.15, z: HALL.z - 0.3 }), 1.05, P.red);
  k.bevelBox(0.9, 0.5, 0.7, 0.05, P.steel, { x: 0, y: top + 0.15, z: HALL.z - 1.0 });

  lampPost(k, { x: 3.7, y: FLOOR, z: 3.6, ry: Math.PI });
  lampPost(k, { x: -3.7, y: FLOOR, z: 3.6 });

  return {
    collider: 3.9,
    clues: [
      [PIT.x, 1.0, PIT.z],
      [CABINETS[0], 2.0, CABINET_Z + 0.4],
      [DOOR_X, 2.0, FRONT + 0.4],
    ],
    update(time: number) {
      // A move crosses to the other player, then the answer comes back.
      const t = 0.5 - 0.5 * Math.cos(time * 1.4);
      const [x, y, z] = cablePoint(t);
      pulse.node.position.set(x, y + 0.03, z);
    },
  };
};
