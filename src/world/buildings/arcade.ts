/**
 * arcade.ts — dumb-dumb-man: a neon arcade hall on a checkerboard plaza
 * (a board-game floor with one open trap tile), a giant die and pawn on the
 * roof, a bulb-lit marquee and two cabinets by the door.
 */

import type { Builder } from './types';
import type { Shapes } from './kit';
import { GLOW, P } from './palette';
import { lampPost, rectPad } from './props';

const TILE = 1;
const TILES = 8;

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

export const buildArcadeHall: Builder = (k) => {
  rectPad(k, 8.3, 8.3, P.darkMetal, 0.1, P.concreteDark);

  // --- Checkerboard plaza with one open trap tile -------------------------
  const trap = { i: 6, j: 6 };
  for (let i = 0; i < TILES; i++) {
    for (let j = 0; j < TILES; j++) {
      const x = (i - (TILES - 1) / 2) * TILE;
      const z = (j - (TILES - 1) / 2) * TILE;
      if (i === trap.i && j === trap.j) {
        k.box(TILE * 0.92, 0.04, TILE * 0.92, P.darkMetal, { x, y: 0.1, z });
        k.lit.box(TILE * 0.96, 0.03, 0.06, GLOW.lantern, { x, y: 0.15, z: z - TILE * 0.46 });
        k.lit.box(TILE * 0.96, 0.03, 0.06, GLOW.lantern, { x, y: 0.15, z: z + TILE * 0.46 });
        k.box(TILE * 0.9, 0.06, TILE * 0.45, P.woodPale, { x, y: 0.12, z: z - TILE * 0.62, rx: -1.1 }); // hinged lid
        continue;
      }
      const light = (i + j) % 2 === 0;
      k.box(TILE * 0.96, 0.06, TILE * 0.96, k.vary(light ? P.cream : P.teal, 0.05), { x, y: 0.1, z });
    }
  }

  // --- Hall (front faces +Z) ---------------------------------------------------
  const zc = -1.2;
  k.bevelBox(6.0, 3.0, 4.2, 0.12, P.plum, { y: 0.15, z: zc });
  k.box(6.2, 0.35, 4.4, P.darkMetal, { y: 0.15, z: zc }); // plinth band
  k.box(6.3, 0.22, 4.5, P.teal, { y: 3.1, z: zc }); // cornice
  // Stepped front parapet: the marquee wall.
  k.box(6.4, 1.2, 0.35, P.plum, { y: 3.0, z: zc + 2.15 });
  k.box(3.6, 0.7, 0.35, P.plum, { y: 4.2, z: zc + 2.15 });
  k.box(6.6, 0.14, 0.5, P.teal, { y: 4.15, z: zc + 2.15 });
  k.box(3.8, 0.14, 0.5, P.teal, { y: 4.85, z: zc + 2.15 });
  k.sign('ARCADE', 3.6, 0.85, { y: 3.18, z: zc + 2.34 }, { board: '#1d1430', ink: '#ff8ac8' });
  // Bulb chase around the marquee.
  for (let i = 0; i < 12; i++) {
    const c = i % 2 ? GLOW.gold : GLOW.neonPink;
    k.lit.ball(0.07, c, { x: -1.9 + i * 0.345, y: 4.1, z: zc + 2.36 });
    k.lit.ball(0.07, c, { x: -1.9 + i * 0.345, y: 3.1, z: zc + 2.36 });
  }
  // Neon strips along the roof edge and the sides.
  k.lit.box(6.3, 0.06, 0.06, GLOW.neonCyan, { y: 3.32, z: zc - 2.25 });
  for (const sx of [-1, 1]) k.lit.box(0.06, 0.06, 4.5, GLOW.neonCyan, { x: sx * 3.15, y: 3.32, z: zc });

  // Doorway (glowing) with a striped awning.
  k.lit.box(1.6, 2.0, 0.05, GLOW.window, { y: 0.15, z: zc + 2.12 });
  k.box(1.8, 0.12, 0.1, P.darkMetal, { y: 2.15, z: zc + 2.14 });
  for (let i = 0; i < 6; i++) {
    k.prism([[0, 0], [0.42, 0], [0.21, -0.3]], 1.1, i % 2 ? P.cream : P.red, {
      x: -1.26 + i * 0.42,
      y: 2.55,
      z: zc + 2.7,
      rx: 0.35,
    });
  }
  // Porthole windows on the sides.
  for (const sx of [-1, 1]) {
    for (const dz of [-1.0, 0.6]) {
      k.cyl(0.42, 0.42, 0.08, 8, P.teal, { x: sx * 3.02, y: 1.9, z: zc + dz, rz: Math.PI / 2 });
      k.lit.cyl(0.32, 0.32, 0.06, 8, GLOW.neonPink, { x: sx * 3.06, y: 1.9, z: zc + dz, rz: Math.PI / 2 });
    }
  }

  // Arcade cabinets flanking the door.
  for (const [sx, body] of [[-1, P.blue], [1, P.red]] as const) {
    const at = { x: sx * 1.65, y: 0.15, z: zc + 2.6, ry: -sx * 0.25 };
    k.bevelBox(0.7, 1.6, 0.6, 0.06, body, at);
    k.lit.box(0.5, 0.42, 0.04, sx < 0 ? GLOW.screenGreen : GLOW.screenBlue, { ...at, y: 1.15, z: at.z + 0.31, rx: -0.2 });
    k.box(0.7, 0.12, 0.35, P.darkMetal, { ...at, y: 0.9, z: at.z + 0.35 });
  }

  // --- Roof toys: giant die + pawn, AC unit -------------------------------------
  die(k.frame({ x: 1.3, y: 3.3, z: zc - 0.7, ry: 0.5 }));
  k.cyl(0.55, 0.65, 0.3, 10, P.red, { x: -1.6, y: 3.3, z: zc - 0.8 });
  k.cyl(0.22, 0.42, 1.0, 10, P.red, { x: -1.6, y: 3.6, z: zc - 0.8 });
  k.ball(0.38, P.red, { x: -1.6, y: 4.85, z: zc - 0.8 }, 1);
  k.bevelBox(0.9, 0.5, 0.7, 0.05, P.steel, { x: -0.1, y: 3.3, z: zc - 1.6 });

  lampPost(k, { x: 3.6, y: 0.1, z: 3.4, ry: Math.PI });
  lampPost(k, { x: -3.6, y: 0.1, z: 3.4 });

  return { collider: 3.6, clues: [] };
};
