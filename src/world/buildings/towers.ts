/**
 * towers.ts — the two tall landmarks:
 *   - Slice: a clock tower whose faces are Pomodoro timers (a red 25-minute
 *     sector, sweeping hand), capped with a big tomato;
 *   - pour: a wooden water tower on braced legs, pouring into a trough.
 */

import type { Builder } from './types';
import type { Shapes } from './kit';
import { GLOW, P } from './palette';
import { barrel, beam, bench, fence, lampPost, octPad, place } from './props';

const TAU = Math.PI * 2;

// --- Slice: clock tower ---------------------------------------------------------

const SHAFT_H = 4.6;
const CLOCK_Y = 0.9 + SHAFT_H; // base of the clock stage
const STAGE = 2.5;
const FACE_R = 0.72;
const FACE_Y = CLOCK_Y + 0.85;
/** One Pomodoro: 25 of 60 minutes. */
const POMODORO_SECTOR = (25 / 60) * TAU;

/** A clock face on the +Z side of the stage (rotate the frame for others). */
function clockFace(f: Shapes & { lit: Shapes }): void {
  const z = STAGE / 2 + 0.02;
  f.cyl(FACE_R + 0.1, FACE_R + 0.1, 0.06, 16, P.stoneDark, { y: FACE_Y, z, rx: Math.PI / 2 });
  f.lit.cyl(FACE_R, FACE_R, 0.06, 16, GLOW.clockFace, { y: FACE_Y, z: z + 0.02, rx: Math.PI / 2 });
  // The red Pomodoro sector, as thin wedges from 12 o'clock clockwise.
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const a = ((i + 0.5) / steps) * POMODORO_SECTOR;
    f.lit.box(0.16, FACE_R * 0.85, 0.02, GLOW.lantern, {
      x: Math.sin(a) * FACE_R * 0.42,
      y: FACE_Y + Math.cos(a) * FACE_R * 0.42 - FACE_R * 0.425,
      z: z + 0.06,
      rz: -a,
    });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    f.box(0.06, 0.16, 0.03, P.darkMetal, {
      x: Math.sin(a) * FACE_R * 0.82,
      y: FACE_Y + Math.cos(a) * FACE_R * 0.82 - 0.08,
      z: z + 0.07,
      rz: -a,
    });
  }
}

export const buildClockTower: Builder = (k) => {
  octPad(k, 4.4, P.stone, 0.2, P.stoneDark);
  k.cyl(3.0, 3.2, 0.25, 8, P.stoneDark, { y: 0.15, ry: TAU / 16 }); // step

  // Plinth + shaft with stone corner quoins and lit slit windows.
  k.bevelBox(2.9, 0.6, 2.9, 0.08, P.stoneDark, { y: 0.35 });
  k.box(2.1, SHAFT_H, 2.1, P.plaster, { y: 0.9 });
  for (const [qx, qz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    for (let i = 0; i < 6; i++) {
      const big = i % 2 === 0;
      k.box(big ? 0.42 : 0.3, SHAFT_H / 6 - 0.03, big ? 0.42 : 0.3, k.vary(P.stone, 0.08), {
        x: qx * 1.0,
        y: 0.9 + (i * SHAFT_H) / 6,
        z: qz * 1.0,
      });
    }
  }
  for (let side = 0; side < 4; side++) {
    const f = k.frame({ ry: (side * TAU) / 4 });
    f.box(0.5, 1.0, 0.06, P.woodDark, { y: 2.2, z: 1.06 });
    f.lit.box(0.32, 0.8, 0.04, GLOW.window, { y: 2.3, z: 1.1 });
    f.lit.box(0.32, 0.6, 0.04, GLOW.window, { y: 3.8, z: 1.1 });
  }
  // Door.
  k.box(0.8, 1.3, 0.08, P.woodDark, { y: 0.95, z: 1.08 });

  // Clock stage with four faces and a cornice.
  k.box(2.4, 0.2, 2.4, P.stoneDark, { y: CLOCK_Y - 0.1 });
  k.bevelBox(STAGE, 1.7, STAGE, 0.1, P.stone, { y: CLOCK_Y });
  for (let side = 0; side < 4; side++) clockFace(k.frame({ ry: (side * TAU) / 4 }));
  k.bevelBox(2.9, 0.25, 2.9, 0.08, P.stoneDark, { y: CLOCK_Y + 1.7 });

  // Sweeping hands: front/back share the Z axis, sides share the X axis.
  const handsZ = k.part({ y: FACE_Y });
  const handsX = k.part({ y: FACE_Y, ry: Math.PI / 2 });
  for (const hands of [handsZ, handsX]) {
    for (const z of [STAGE / 2 + 0.12, -(STAGE / 2 + 0.12)]) {
      hands.box(0.06, FACE_R * 0.8, 0.03, P.darkMetal, { z });
      hands.box(0.09, FACE_R * 0.5, 0.03, P.darkMetal, { z, rz: 2.1 });
    }
  }

  // The tomato: squashed red ball, darker underside ring, leaf crown and stem.
  const ty = CLOCK_Y + 1.95;
  k.cyl(0.55, 0.7, 0.3, 8, P.stoneDark, { y: ty });
  k.ball(1.25, P.tomato, { y: ty + 1.2, sy: 0.82 }, 1);
  k.cyl(0.95, 0.8, 0.25, 10, P.tomatoDark, { y: ty + 0.25 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.box(0.22, 0.05, 0.7, P.leafBright, {
      x: Math.sin(a) * 0.35,
      y: ty + 2.2,
      z: Math.cos(a) * 0.35,
      ry: a,
      rx: 0.25,
    });
  }
  k.cyl(0.07, 0.1, 0.45, 5, P.leaf, { y: ty + 2.2, rz: 0.2 });

  // Square: benches, lamps, flower beds.
  bench(k, { x: -2.6, y: 0.2, z: 1.6, ry: Math.PI * 0.75 });
  bench(k, { x: 2.6, y: 0.2, z: -1.6, ry: -Math.PI * 0.25 });
  lampPost(k, { x: 2.4, y: 0.2, z: 2.4, ry: Math.PI * 1.25 });
  lampPost(k, { x: -2.4, y: 0.2, z: -2.4, ry: Math.PI * 0.25 });
  for (const [bx, bz] of [[-2.9, -1.0], [2.9, 1.0]]) {
    k.box(0.7, 0.3, 1.6, P.stoneDark, { x: bx, y: 0.2, z: bz });
    for (let i = 0; i < 4; i++) k.ball(0.17, i % 2 ? P.tomato : P.yellow, { x: bx, y: 0.6, z: bz - 0.55 + i * 0.37 });
  }

  return {
    collider: 2.2,
    clues: [],
    update(time: number) {
      // A visible sweep: one turn every 25 s (a Pomodoro, sped up 60×).
      const a = -(time / 25) * TAU;
      handsZ.node.rotation.z = a;
      handsX.node.rotation.z = a;
    },
  };
};

// --- pour: water tower -------------------------------------------------------------

const LEG_FOOT = 1.7;
const LEG_TOP = 1.15;
const DECK_Y = 4.4;
const TANK_R = 1.85;
const TANK_H = 2.3;

export const buildWaterTower: Builder = (k) => {
  octPad(k, 4.9, P.gravel.clone().multiplyScalar(1.4), 0.16, P.dirt);

  // Four splayed legs on concrete footings, X-braced on every side.
  const corners: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const legAt = (cx: number, cz: number, y: number): [number, number, number] => {
    const r = LEG_FOOT + (LEG_TOP - LEG_FOOT) * (y / DECK_Y);
    return [cx * r, y, cz * r];
  };
  for (const [cx, cz] of corners) {
    k.bevelBox(0.7, 0.4, 0.7, 0.06, P.concreteMid, { x: cx * LEG_FOOT, y: 0.05, z: cz * LEG_FOOT });
    beam(k, legAt(cx, cz, 0.4), legAt(cx, cz, DECK_Y), 0.24, P.woodDark);
  }
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    for (const [y0, y1] of [[0.6, 2.4], [2.4, 4.2]]) {
      beam(k, legAt(ax, az, y0), legAt(bx, bz, y1), 0.1, P.wood);
      beam(k, legAt(bx, bz, y0), legAt(ax, az, y1), 0.1, P.wood);
    }
    beam(k, legAt(ax, az, 2.4), legAt(bx, bz, 2.4), 0.12, P.wood);
  }

  // Deck with railing.
  k.cyl(TANK_R + 0.5, TANK_R + 0.5, 0.12, 10, P.woodDark, { y: DECK_Y });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    k.box(0.06, 0.6, 0.06, P.woodDark, { x: Math.sin(a) * (TANK_R + 0.45), y: DECK_Y, z: Math.cos(a) * (TANK_R + 0.45) });
    const a2 = a + TAU / 20;
    k.box(1.42, 0.06, 0.06, P.wood, {
      x: Math.sin(a2) * (TANK_R + 0.43),
      y: DECK_Y + 0.58,
      z: Math.cos(a2) * (TANK_R + 0.43),
      ry: a2,
    });
  }

  // Tank: painted staves (alternating shades), iron hoops, conical cap.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    k.box(1.15, TANK_H, 0.14, i % 2 ? P.teal : P.teal.clone().multiplyScalar(0.85), {
      x: Math.sin(a) * TANK_R,
      y: DECK_Y + 0.12,
      z: Math.cos(a) * TANK_R,
      ry: a,
    });
  }
  k.cyl(TANK_R - 0.05, TANK_R - 0.05, TANK_H, 10, P.teal, { y: DECK_Y + 0.12 });
  for (const hy of [0.35, 1.2, 2.05]) k.cyl(TANK_R + 0.1, TANK_R + 0.1, 0.08, 10, P.darkMetal, { y: DECK_Y + 0.12 + hy });
  k.cyl(0.18, TANK_R + 0.25, 1.1, 10, P.roofSlate, { y: DECK_Y + 0.12 + TANK_H });
  k.ball(0.18, P.gold, { y: DECK_Y + TANK_H + 1.3 });

  // Ladder up one leg face.
  const lx0 = LEG_FOOT + 0.35;
  const lx1 = LEG_TOP + 0.75;
  for (const lz of [-0.25, 0.25]) beam(k, [lx0, 0.16, lz], [lx1, DECK_Y, lz], 0.06, P.steel);
  for (let i = 1; i < 11; i++) {
    const t = i / 11;
    k.box(0.06, 0.05, 0.5, P.steel, { x: lx0 + (lx1 - lx0) * t, y: 0.16 + (DECK_Y - 0.16) * t, z: 0 });
  }

  // Spout arm, pouring stream, and the trough it fills.
  const spoutX = -(TANK_R + 0.9);
  k.cyl(0.12, 0.12, 1.2, 6, P.darkMetal, { x: -TANK_R - 0.2, y: DECK_Y + 0.5, rz: Math.PI / 2 });
  k.cyl(0.16, 0.12, 0.35, 6, P.darkMetal, { x: spoutX, y: DECK_Y + 0.15 });
  const stream = k.part({ x: spoutX, y: DECK_Y + 0.15 });
  stream.box(0.16, DECK_Y - 0.75, 0.16, P.glass.clone().multiplyScalar(1.6), { y: -(DECK_Y - 0.75) });
  k.box(1.7, 0.55, 1.0, P.wood, { x: spoutX, y: 0.16 });
  k.box(1.5, 0.04, 0.8, P.glass.clone().multiplyScalar(1.3), { x: spoutX, y: 0.62 });
  const ripple = k.part({ x: spoutX, y: 0.68 });
  ripple.cyl(0.4, 0.4, 0.02, 10, P.white);

  // Pump house, barrels, a short fence.
  const shed = { x: 1.2, z: 3.0, ry: 0.1 };
  k.box(1.6, 1.3, 1.3, P.wood, { ...shed, y: 0.16 });
  k.prism([[-0.95, 0], [0.95, 0], [0, 0.6]], 1.5, P.roofTile, { ...shed, y: 1.46 });
  k.box(0.5, 0.9, 0.05, P.woodDark, place({ ...shed, y: 0.16 }, 0, 0.66));
  barrel(k, { x: -2.4, y: 0.16, z: 2.6 }, P.steel);
  barrel(k, { x: -1.7, y: 0.16, z: 3.1 }, P.teal);
  fence(k, 2.6, -3.2, 3.8, -1.2);

  return {
    collider: 2.4,
    clues: [],
    update(time: number) {
      stream.node.scale.x = 1 + Math.sin(time * 9) * 0.12;
      const t = (time * 0.8) % 1;
      ripple.node.scale.set(0.5 + t * 1.4, 1, 0.5 + t * 1.0);
      ripple.node.visible = t < 0.9;
    },
  };
};
