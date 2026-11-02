/**
 * dressing.ts — procedural props added around Reza's hand-modelled GLB
 * landmarks. The models themselves stay untouched; each gets lamps, crates,
 * beacons and the like (merged into one extra mesh) so they match the detail
 * of the procedural buildings. Positions are relative to the scaled model's
 * bounds and stay inside SITE_LOT_RADIUS (tests check).
 */

import type { AssetKey } from '../../types';
import type { Kit } from './kit';
import { GLOW, P } from './palette';
import {
  antenna,
  barrel,
  bench,
  crate,
  crateStack,
  fence,
  lampPost,
  planter,
  sandbags,
} from './props';

/** The scaled model's bounds in building space (y = 0 is its base). */
export interface GlbDims {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  /** The model's highest vertex (mast or flag tip). */
  peak: { x: number; y: number; z: number };
}

export type Dressing = (k: Kit, d: GlbDims) => ((time: number) => void) | undefined;

/** A beacon that blinks: a glowing part toggled on and off. */
function blinker(k: Kit, x: number, y: number, z: number, period = 1.4): (time: number) => void {
  const p = k.part({ x, y, z });
  p.lit.ball(0.13, GLOW.beacon);
  return (time) => {
    p.node.visible = time % period < period * 0.45;
  };
}

/** J-Wallet Mobile — the bank: lamps by the steps, gold stacks, bollards. */
const bank: Dressing = (k, d) => {
  const front = d.maxZ + 0.35;
  const cx = (d.minX + d.maxX) / 2;
  lampPost(k, { x: cx - 2.6, z: front, ry: -Math.PI / 2 });
  lampPost(k, { x: cx + 2.6, z: front, ry: -Math.PI / 2 });
  for (let i = 0; i < 4; i++) {
    k.cyl(0.14, 0.16, 0.6, 6, P.stoneDark, { x: cx - 1.2 + i * 0.8, z: front + 0.3 });
  }
  // Gold coin stacks on a pallet by the side door.
  const px = d.maxX + 0.5;
  k.box(1.1, 0.14, 1.1, P.wood, { x: px, z: 0.6 });
  for (const [sx, sz, n] of [[-0.25, -0.25, 6], [0.25, -0.2, 4], [-0.2, 0.25, 3], [0.25, 0.28, 5]] as const) {
    for (let i = 0; i < n; i++) k.cyl(0.2, 0.2, 0.07, 10, k.vary(P.gold, 0.06), { x: px + sx, y: 0.14 + i * 0.075, z: 0.6 + sz });
  }
  return undefined;
};

/** J-Wallet Telegram Mini App — the watchtower: sandbag ring, searchlight, supplies. */
const watchtower: Dressing = (k) => {
  sandbags(k, {}, 3.4, -0.6, 1.9, 2);
  crateStack(k, { x: -2.6, z: 2.3, ry: 0.5 }, 0.7);
  barrel(k, { x: -3.1, z: -1.4 });
  barrel(k, { x: -2.6, z: -2.0 }, P.olive);
  // Searchlight on a tripod, aimed out over the ridge (it sweeps).
  const sl = { x: 2.4, z: -2.6 };
  k.cyl(0.05, 0.08, 1.3, 5, P.steel, { ...sl, rz: 0.2 });
  k.cyl(0.05, 0.08, 1.3, 5, P.steel, { ...sl, rz: -0.2 });
  const head = k.part({ ...sl, y: 1.3 });
  head.cyl(0.32, 0.26, 0.55, 8, P.gunmetal, { rx: Math.PI / 2, z: -0.25 });
  head.lit.cyl(0.27, 0.27, 0.03, 8, GLOW.lamp, { rx: Math.PI / 2, z: 0.31 });
  fence(k, -1.0, 3.6, 1.6, 3.6);
  lampPost(k, { x: 3.4, z: 1.2, ry: Math.PI });
  return (time) => {
    head.node.rotation.y = Math.sin(time * 0.4) * 1.1;
  };
};

/** J-Wallet Backend — the bunker: roof mast, server cooling units, conduit. */
const bunker: Dressing = (k, d) => {
  const blink = blinker(k, 0.4, d.height + 2.25, -0.4, 1.2);
  antenna(k, { x: 0.4, y: d.height - 0.05, z: -0.4 }, 2.2, false);
  // Cooling units with status LEDs (it is a server room underneath).
  const ux = d.maxX + 0.15;
  for (let i = 0; i < 2; i++) {
    const z = -0.8 + i * 1.3;
    k.bevelBox(0.9, 1.0, 1.0, 0.06, P.steelLight, { x: ux, z });
    k.cyl(0.32, 0.32, 0.06, 8, P.darkMetal, { x: ux, y: 1.0, z });
    for (let j = 0; j < 3; j++) k.lit.box(0.08, 0.06, 0.02, j === 1 ? GLOW.screenGreen : GLOW.screenBlue, { x: ux - 0.25 + j * 0.2, y: 0.7, z: z + 0.51 });
  }
  k.box(0.9, 0.18, 0.25, P.gunmetal, { x: d.maxX - 0.4, y: 0.5, z: -0.15 }); // conduit
  barrel(k, { x: d.minX - 0.1, z: 2.4 });
  crate(k, { x: d.minX + 0.3, z: 3.2, ry: 0.4 }, 0.6, P.olive);
  return blink;
};

/** easyIDRBot — the relay station: mast beacon, spare dish, cable drum. */
const relay: Dressing = (k, d) => {
  const blink = blinker(k, d.peak.x, d.peak.y + 0.15, d.peak.z, 1.0);
  k.cyl(0.42, 0.42, 0.5, 10, P.wood, { x: d.minX + 1.4, z: d.maxZ - 0.9, rx: Math.PI / 2, y: 0.42 });
  k.cyl(0.22, 0.22, 0.52, 10, P.darkMetal, { x: d.minX + 1.4, z: d.maxZ - 0.9, rx: Math.PI / 2, y: 0.42 });
  // A small spare dish on a stand, tilted at the sky.
  const sd = { x: d.maxX - 1.3, z: d.maxZ - 1.0 };
  k.cyl(0.06, 0.06, 0.8, 5, P.steel, sd);
  k.cyl(0.55, 0.12, 0.25, 10, P.white, { ...sd, y: 0.8, rx: -0.7 });
  lampPost(k, { x: d.minX + 0.8, z: d.minZ + 1.2 });
  return blink;
};

/** ADX Asia (2022) — the billboard: uplights, kiosk, planters, low fence. */
const billboard: Dressing = (k) => {
  // Uplights at the foot of the pole, aimed at the board.
  for (const sx of [-1, 1]) {
    k.box(0.4, 0.25, 0.3, P.gunmetal, { x: sx * 1.2, z: 1.1, rx: -0.5 });
    k.lit.box(0.3, 0.04, 0.2, GLOW.lamp, { x: sx * 1.2, y: 0.26, z: 1.05, rx: -0.5 });
  }
  // Ticket/info kiosk with a striped awning and a lit window.
  const kx = -2.7;
  const kz = 1.6;
  k.bevelBox(1.4, 1.6, 1.1, 0.06, P.cream, { x: kx, z: kz });
  k.lit.box(0.9, 0.5, 0.04, GLOW.window, { x: kx, y: 0.9, z: kz + 0.56 });
  for (let i = 0; i < 4; i++) k.box(0.4, 0.05, 0.6, i % 2 ? P.white : P.red, { x: kx - 0.6 + i * 0.4, y: 1.55, z: kz + 0.75, rx: 0.3 });
  k.box(1.6, 0.12, 1.3, P.redDark, { x: kx, y: 1.6, z: kz });
  planter(k, { x: 2.4, z: 1.8 });
  planter(k, { x: 2.4, z: -1.8 });
  bench(k, { x: 0.2, z: 3.2, ry: Math.PI });
  fence(k, -1.6, -1.4, 1.6, -1.4, P.red, 0.5);
  return undefined;
};

/** Commander HQ — the command post: radio mast, map table, supply crates. */
const commandPost: Dressing = (k, d) => {
  const mx = d.minX + 1.0;
  const mz = d.minZ + 1.2;
  antenna(k, { x: mx, z: mz }, 5.2, false);
  const blink = blinker(k, mx, 5.25, mz, 1.6);
  // Map table with a glowing tactical map.
  const tx = d.maxX - 1.4;
  const tz = d.minZ + 1.3;
  k.box(1.2, 0.08, 0.8, P.woodDark, { x: tx, y: 0.8, z: tz });
  for (const [lx, lz] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]]) k.box(0.06, 0.8, 0.06, P.woodDark, { x: tx + lx, z: tz + lz });
  k.lit.box(1.0, 0.02, 0.6, GLOW.screenGreen, { x: tx, y: 0.88, z: tz });
  crateStack(k, { x: d.minX + 0.9, z: d.maxZ - 1.6, ry: -0.3 }, 0.6);
  for (let i = 0; i < 3; i++) k.box(0.3, 0.45, 0.16, P.olive, { x: d.maxX - 1.0 + i * 0.34, z: d.maxZ - 1.2 });
  lampPost(k, { x: d.maxX - 0.7, z: 0.4, ry: Math.PI });
  return blink;
};

export const DRESSING: Partial<Record<AssetKey, Dressing>> = {
  'low-poly-bank': bank,
  watchtower,
  'concrete-bunker': bunker,
  'relay-station': relay,
  'billboard-tower': billboard,
  'command-post': commandPost,
};
