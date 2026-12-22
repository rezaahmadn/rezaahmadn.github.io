/**
 * office.ts — ADX Asia internal apps (2026): a modern office HQ. A cream
 * podium with a glazed ground floor, an offset glass tower with floor slabs
 * and lit window bands, a crown with solar panels and a mast, a roof terrace,
 * an entrance canopy and three plain-colour flags.
 */

import type { Builder } from './types';
import { GLOW, P } from './palette';
import { antenna, bench, flagPole, lampPost, octPad, planter, smallTree } from './props';

const FLOOR_H = 0.9;
const FLOORS = 5;

export const buildOfficeHQ: Builder = (k) => {
  octPad(k, 5.7, P.concrete.clone().multiplyScalar(1.15));
  // Paving path to the entrance.
  k.box(1.6, 0.03, 3.0, P.stone, { y: 0.18, z: 3.6 });

  // --- Podium (front faces +Z) ---------------------------------------------
  k.bevelBox(5.8, 1.5, 4.6, 0.1, P.cream, { y: 0.18 });
  k.lit.box(5.0, 0.7, 0.05, GLOW.windowCool, { y: 0.45, z: 2.31 }); // glazed lobby
  for (let i = 0; i < 6; i++) k.box(0.08, 0.8, 0.08, P.white, { x: -2.5 + i, y: 0.4, z: 2.33 });
  for (const sx of [-1, 1]) k.lit.box(0.05, 0.7, 3.6, GLOW.windowCool, { x: sx * 2.91, y: 0.45 });
  // Entrance canopy on two posts + glowing doors.
  k.box(2.4, 0.12, 1.5, P.white, { y: 1.35, z: 2.9 });
  for (const sx of [-1, 1]) k.cyl(0.06, 0.06, 1.2, 6, P.steelLight, { x: sx * 1.05, y: 0.18, z: 3.5 });
  k.lit.box(1.2, 0.95, 0.06, GLOW.window, { y: 0.2, z: 2.36 });

  // --- Tower: glass with floor slabs and lit bands ---------------------------
  const tx = -0.5;
  const tz = -0.4;
  const base = 1.68;
  k.box(3.9, FLOORS * FLOOR_H, 3.3, P.glassDark, { x: tx, y: base, z: tz });
  for (let f = 0; f <= FLOORS; f++) {
    k.box(4.06, 0.12, 3.46, P.white, { x: tx, y: base + f * FLOOR_H - 0.06, z: tz });
  }
  for (let f = 0; f < FLOORS; f++) {
    const y = base + f * FLOOR_H + 0.2;
    // Lit windows: a few panes per facade, warm or cool, some dark.
    for (let i = 0; i < 4; i++) {
      const on = (f * 3 + i) % 5 !== 2;
      if (!on) continue;
      const c = (f + i) % 3 === 0 ? GLOW.windowCool : GLOW.window;
      k.lit.box(0.7, 0.5, 0.04, c, { x: tx - 1.35 + i * 0.9, y, z: tz + 1.67 });
      k.lit.box(0.7, 0.5, 0.04, c, { x: tx - 1.35 + i * 0.9, y, z: tz - 1.67 });
    }
    for (let i = 0; i < 3; i++) {
      if ((f + i) % 4 === 1) continue;
      const c = (f + i) % 2 ? GLOW.window : GLOW.windowCool;
      k.lit.box(0.04, 0.5, 0.7, c, { x: tx + 1.97, y, z: tz - 1.0 + i * 1.0 });
      k.lit.box(0.04, 0.5, 0.7, c, { x: tx - 1.97, y, z: tz - 1.0 + i * 1.0 });
    }
  }
  // Vertical white fins on the front facade.
  for (let i = 0; i < 5; i++) k.box(0.08, FLOORS * FLOOR_H, 0.16, P.white, { x: tx - 1.8 + i * 0.9, y: base, z: tz + 1.7 });

  // --- Crown: setback block, solar panels, mast --------------------------------
  const top = base + FLOORS * FLOOR_H + 0.06;
  k.bevelBox(2.8, 0.9, 2.4, 0.08, P.cream, { x: tx - 0.3, y: top, z: tz - 0.3 });
  k.box(4.0, 0.25, 3.4, P.white, { x: tx, y: top - 0.06, z: tz }); // roof parapet
  for (let i = 0; i < 3; i++) {
    k.box(0.9, 0.05, 0.6, P.solar, { x: tx + 1.2, y: top + 0.35, z: tz - 1.0 + i * 0.75, rx: -0.35 });
    k.box(0.06, 0.32, 0.06, P.steel, { x: tx + 1.2, y: top + 0.05, z: tz - 1.0 + i * 0.75 });
  }
  antenna(k, { x: tx - 0.9, y: top + 0.9, z: tz - 0.6 }, 1.8);
  k.lit.box(2.0, 0.3, 0.04, GLOW.windowCool, { x: tx - 0.3, y: top + 0.35, z: tz + 0.91 });

  // --- Podium roof terrace (front-right, beside the tower) ---------------------
  k.box(1.3, 0.08, 4.2, P.leaf, { x: 2.1, y: 1.68 });
  smallTree(k, { x: 2.1, y: 1.72, z: -1.3 }, P.leafBright, 0.7);
  smallTree(k, { x: 2.15, y: 1.72, z: 1.1 }, P.leaf, 0.6);

  // --- Lot -------------------------------------------------------------------------
  const flags = [P.teal, P.blue, P.coral].map((c, i) =>
    flagPole(k, { x: 2.7 + i * 0.7, y: 0.18, z: 3.2 - i * 0.55 }, 3.6, c, P.white),
  );
  planter(k, { x: -1.6, y: 0.18, z: 3.4 });
  planter(k, { x: 1.6, y: 0.18, z: 4.1 });
  bench(k, { x: -3.3, y: 0.18, z: 2.6, ry: Math.PI * 0.8 });
  lampPost(k, { x: -3.8, y: 0.18, z: -1.6 });
  lampPost(k, { x: -2.4, y: 0.18, z: 3.9, ry: Math.PI / 2 });

  return {
    collider: 3.4,
    clues: [],
    update(time: number) {
      flags.forEach((f, i) => (f.node.rotation.y = Math.sin(time * 1.3 + i) * 0.25));
    },
  };
};
