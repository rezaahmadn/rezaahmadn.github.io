/**
 * hangar.ts — TrayFold: an arched hangar whose front doors fold open like an
 * accordion (and close again), revealing a tray of little coloured "icons".
 * The door frame has a small dark notch at the top centre.
 */

import type { Builder } from './types';
import type { Kit } from './kit';
import { GLOW, P } from './palette';
import { barrel, crateStack, rectPad, stripe } from './props';

const W = 5.8; // arch span
const H = 3.6; // arch height
const D = 5.4; // hangar depth
const ARCH_SEGMENTS = 7;
const FRONT_Z = -0.4 + D / 2;
const DOOR_W = 3.6;
const DOOR_H = 2.6;
const LEAF_W = DOOR_W / 4;
/** Full open fold angle and the open/hold/close cycle (seconds). */
const FOLD_MAX = 1.35;
const CYCLE = 11;

function archPoints(w: number, h: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= ARCH_SEGMENTS; i++) {
    const a = (i / ARCH_SEGMENTS) * Math.PI;
    pts.push([Math.cos(a) * (w / 2), Math.sin(a) * h]);
  }
  return pts;
}

/** One door leaf (extends along +X from its hinge when `dir` is 1). */
function leaf(k: Kit, dir: 1 | -1): void {
  k.box(LEAF_W - 0.04, DOOR_H, 0.08, P.steelLight, { x: (dir * LEAF_W) / 2 });
  k.box(LEAF_W - 0.1, 0.08, 0.1, P.steel, { x: (dir * LEAF_W) / 2, y: DOOR_H * 0.5 });
  k.box(0.06, DOOR_H, 0.1, P.steel, { x: dir * (LEAF_W - 0.05) });
}

/** 0 → 1 → 0 over CYCLE: fold open, hold, fold shut, hold. */
function foldAmount(time: number): number {
  const t = (time % CYCLE) / CYCLE;
  const ease = (x: number): number => x * x * (3 - 2 * x);
  if (t < 0.25) return ease(t / 0.25);
  if (t < 0.5) return 1;
  if (t < 0.75) return ease(1 - (t - 0.5) / 0.25);
  return 0;
}

export const buildFoldHangar: Builder = (k) => {
  rectPad(k, 8.2, 8.2, P.concrete, 0.16);
  // Apron markings out of the doors.
  for (let i = 0; i < 3; i++) stripe(k, 0.18, 0.6, P.yellow, { y: 0.17, z: FRONT_Z + 0.6 + i * 0.9 });
  stripe(k, DOOR_W + 0.4, 0.12, P.yellow, { y: 0.17, z: FRONT_Z + 0.15 });

  // --- Arched shell with ribs (corrugated read) ---------------------------
  const zc = -0.4;
  k.prism(archPoints(W, H), D, P.steelLight, { y: 0.16, z: zc });
  for (let i = 0; i < 5; i++) {
    k.prism(archPoints(W + 0.12, H + 0.06), 0.12, P.steel, { y: 0.12, z: zc - D / 2 + 0.2 + i * ((D - 0.4) / 4) });
  }
  // Skylight strip along the crown and two roof vents.
  k.box(0.7, 0.06, D - 0.6, P.glassDark, { y: H + 0.12, z: zc });
  for (const vz of [-1.6, 1.0]) {
    k.cyl(0.18, 0.18, 0.4, 6, P.gunmetal, { x: 1.6, y: H * 0.8, z: zc + vz });
    k.cyl(0.3, 0.3, 0.08, 6, P.gunmetal, { x: 1.6, y: H * 0.8 + 0.4, z: zc + vz });
  }

  // --- Front: dark doorway, frame with the notch, interior "tray" -------------
  k.box(DOOR_W, DOOR_H, 0.05, P.darkMetal, { y: 0.16, z: FRONT_Z + 0.01 });
  k.box(DOOR_W + 0.5, 0.3, 0.2, P.gunmetal, { y: 0.16 + DOOR_H, z: FRONT_Z + 0.05 });
  for (const sx of [-1, 1]) k.box(0.25, DOOR_H, 0.2, P.gunmetal, { x: sx * (DOOR_W / 2 + 0.12), y: 0.16, z: FRONT_Z + 0.05 });
  k.bevelBox(1.0, 0.34, 0.24, 0.1, P.darkMetal, { y: DOOR_H + 0.12, z: FRONT_Z + 0.1 }); // the notch
  // Interior tray of icons (seen when the doors are open).
  k.box(3.0, 0.5, 0.6, P.gunmetal, { y: 0.16, z: FRONT_Z - 1.0 });
  const icons = [GLOW.screenBlue, GLOW.screenGreen, GLOW.gold, GLOW.neonPink, GLOW.neonCyan];
  icons.forEach((c, i) => k.lit.box(0.38, 0.38, 0.38, c, { x: -1.1 + i * 0.55, y: 0.68, z: FRONT_Z - 1.0 }));
  // Hangar name plate above the door.
  k.sign('TRAYFOLD', 2.2, 0.42, { y: DOOR_H + 0.55, z: FRONT_Z + 0.06 }, { board: '#20262e', ink: '#ffd166' });

  // --- Accordion doors: hinge at each jamb, two leaves per side ---------------
  const left1 = k.part({ x: -DOOR_W / 2, y: 0.16, z: FRONT_Z + 0.12 });
  leaf(left1, 1);
  const left2 = left1.part({ x: LEAF_W });
  leaf(left2, 1);
  const right1 = k.part({ x: DOOR_W / 2, y: 0.16, z: FRONT_Z + 0.12 });
  leaf(right1, -1);
  const right2 = right1.part({ x: -LEAF_W });
  leaf(right2, -1);

  // --- Side office lean-to with lit windows ----------------------------------
  k.box(1.3, 2.0, 2.6, P.cream, { x: W / 2 + 0.55, y: 0.16, z: zc + 0.4 });
  k.box(1.5, 0.14, 2.8, P.roofSlate, { x: W / 2 + 0.6, y: 2.16, z: zc + 0.4 });
  k.lit.box(0.04, 0.6, 1.6, GLOW.window, { x: W / 2 + 1.22, y: 1.1, z: zc + 0.4 });

  // --- Windsock and yard props -------------------------------------------------
  const sock = { x: -3.5, z: 2.9 };
  k.cyl(0.05, 0.07, 3.2, 6, P.steelLight, { ...sock, y: 0.16 });
  const sockPivot = k.part({ ...sock, y: 3.2 });
  sockPivot.cyl(0.22, 0.12, 0.5, 8, P.orange, { rz: -Math.PI / 2 + 0.25, x: 0.02 });
  sockPivot.cyl(0.12, 0.08, 0.45, 8, P.white, { rz: -Math.PI / 2 + 0.25, x: 0.5, y: -0.12 });
  crateStack(k, { x: 3.3, y: 0.16, z: 3.0, ry: 0.4 }, 0.7);
  barrel(k, { x: -3.4, y: 0.16, z: -2.8 }, P.orange);
  barrel(k, { x: -2.8, y: 0.16, z: -3.2 }, P.steel);

  return {
    collider: 3.4,
    clues: [],
    update(time: number) {
      const a = foldAmount(time) * FOLD_MAX;
      // Leaf 1 swings out about the jamb; leaf 2 folds back against it.
      left1.node.rotation.y = -a;
      left2.node.rotation.y = 2 * a;
      right1.node.rotation.y = a;
      right2.node.rotation.y = -2 * a;
      sockPivot.node.rotation.y = Math.sin(time * 0.7) * 0.6;
    },
  };
};
