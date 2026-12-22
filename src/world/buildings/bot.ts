/**
 * bot.ts — easyIDRBot: a radio station that is a friendly robot. The studio is
 * its body, a mast sends beside it, and visitors come in through the
 * conference gate it was built for.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Shapes } from './kit';
import { GLOW, P } from './palette';
import { beam, bench, lampPost, octPad, planter, stripe } from './props';

const TOP = 0.18;
const GATE_TEXT = 'COINFEST ASIA';

/** Radio-wave arcs on both sides of the pivot, facing +Z. */
function waves(k: { lit: Shapes }, r: number, color: THREE.Color): void {
  const spread = 0.8;
  const segments = 6;
  const t = 0.15;
  for (const s of [-1, 1]) {
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= segments; i++) {
      const a = -spread + (2 * spread * i) / segments;
      points.push([s * Math.cos(a) * (r + t), Math.sin(a) * (r + t)]);
    }
    for (let i = segments; i >= 0; i--) {
      const a = -spread + (2 * spread * i) / segments;
      points.push([s * Math.cos(a) * r, Math.sin(a) * r]);
    }
    k.lit.prism(points, 0.12, color);
  }
}

export const buildBotStation: Builder = (k) => {
  const info = PLACES['bot-station'];
  octPad(k, 5.6, P.sand, TOP, P.stoneDark);

  // --- Body: the studio ----------------------------------------------------
  const zc = -1.5;
  const front = zc + 1.5;
  for (const s of [-1, 1]) k.bevelBox(1.5, 0.5, 3.4, 0.12, P.gunmetal, { x: s * 1.2, y: TOP, z: zc + 0.1 });
  k.bevelBox(4.3, 2.75, 3.0, 0.22, P.white, { y: 0.5, z: zc });
  k.box(4.4, 0.24, 3.1, P.teal, { y: 0.72, z: zc });
  k.bevelBox(3.9, 0.2, 2.7, 0.06, P.teal, { y: 3.2, z: zc });

  // Name across the chest.
  k.bevelBox(4.7, 1.24, 0.3, 0.06, P.teal, { y: 1.86, z: front + 0.02 });
  k.sign(info.sign, 4.5, 1.08, { y: 1.94, z: front + 0.18 }, { board: '#10343a', ink: '#8ff4ff', lit: true });

  // Door and round windows in the belly.
  k.box(1.24, 1.34, 0.12, P.teal, { y: 0.5, z: front + 0.02 });
  k.lit.box(0.98, 1.16, 0.1, GLOW.window, { y: 0.52, z: front + 0.06 });
  k.box(0.07, 1.16, 0.14, P.teal, { y: 0.52, z: front + 0.06 });
  for (const s of [-1, 1]) {
    k.cyl(0.38, 0.38, 0.1, 10, P.teal, { x: s * 1.4, y: 1.3, z: front, rx: Math.PI / 2 });
    k.lit.cyl(0.27, 0.27, 0.14, 10, GLOW.window, { x: s * 1.4, y: 1.3, z: front, rx: Math.PI / 2 });
    for (const dz of [-0.6, 0.5]) {
      k.box(0.12, 0.8, 0.7, P.teal, { x: s * 2.14, y: 1.5, z: zc + dz });
      k.lit.box(0.12, 0.62, 0.52, GLOW.window, { x: s * 2.17, y: 1.59, z: zc + dz });
    }
  }

  // --- Head ----------------------------------------------------------------
  k.cyl(0.6, 0.75, 0.3, 10, P.gunmetal, { y: 3.36, z: zc });
  const head = k.part({ y: 3.62, z: zc });
  head.bevelBox(3.0, 1.85, 2.2, 0.26, P.white);
  head.bevelBox(2.6, 1.35, 0.24, 0.1, P.darkMetal, { y: 0.24, z: 1.06 });
  head.box(2.4, 0.1, 1.6, P.teal, { y: 1.82 });
  for (const s of [-1, 1]) {
    head.cyl(0.46, 0.46, 0.24, 10, P.orange, { x: s * 1.48, y: 0.95, rz: -s * Math.PI / 2 });
    head.cyl(0.26, 0.26, 0.4, 8, P.gunmetal, { x: s * 1.48, y: 0.95, rz: -s * Math.PI / 2 });
  }
  head.cyl(0.05, 0.08, 0.75, 6, P.gunmetal, { y: 1.9 });
  head.ball(0.24, P.orange, { y: 2.78 }, 1);
  const face = head.part({ y: 1.02, z: 1.2 });
  for (const s of [-1, 1]) face.lit.cyl(0.31, 0.31, 0.06, 10, GLOW.neonCyan, { x: s * 0.62, rx: Math.PI / 2 });
  const smile: Array<[number, number]> = [[-0.42, 0.1], [-0.24, -0.06], [0.24, -0.06], [0.42, 0.1], [0.42, 0.24], [0.2, 0.09], [-0.2, 0.09], [-0.42, 0.24]];
  head.lit.prism(smile, 0.06, GLOW.neonCyan, { y: 0.45, z: 1.21 });

  // --- Arms: one at rest, one waving ---------------------------------------
  for (const s of [-1, 1]) k.ball(0.42, P.orange, { x: s * 2.3, y: 2.75, z: zc + 0.2 }, 1);
  beam(k, [-2.4, 2.7, zc + 0.2], [-2.75, 1.5, zc + 0.5], 0.34, P.white);
  k.ball(0.32, P.gunmetal, { x: -2.77, y: 1.4, z: zc + 0.52 }, 1);
  const arm = k.part({ x: 2.4, y: 2.8, z: zc + 0.2 });
  beam(arm, [0, 0, 0], [0.75, 0.75, 0.15], 0.34, P.white);
  beam(arm, [0.75, 0.7, 0.15], [0.85, 1.75, 0.3], 0.3, P.white);
  arm.ball(0.26, P.orange, { x: 0.75, y: 0.72, z: 0.15 }, 1);
  arm.bevelBox(0.56, 0.42, 0.24, 0.06, P.gunmetal, { x: 0.86, y: 1.7, z: 0.3 });
  for (const dx of [-0.2, 0, 0.2]) arm.box(0.13, 0.32, 0.16, P.gunmetal, { x: 0.86 + dx, y: 2.08, z: 0.3 });

  // --- Mast ------------------------------------------------------------------
  const mast = { x: -3.75, z: -1.9 };
  const mastH = 6.2;
  k.bevelBox(1.5, 0.35, 1.5, 0.06, P.concreteMid, { ...mast, y: TOP });
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const at = (i: number, t: number): [number, number, number] => {
    const r = 0.52 * (1 - t) + 0.12 * t;
    const [sx, sz] = legs[i % 4];
    return [mast.x + sx * r, TOP + 0.3 + t * (mastH - 0.5), mast.z + sz * r];
  };
  const bays = 5;
  for (let b = 0; b < bays; b++) {
    const c = b % 2 ? P.white : P.signalRed;
    for (let i = 0; i < 4; i++) {
      beam(k, at(i, b / bays), at(i, (b + 1) / bays), 0.13, c);
      beam(k, at(i, (b + 1) / bays), at(i + 1, (b + 1) / bays), 0.08, c);
      beam(k, at(i, b / bays), at(i + 1, (b + 1) / bays), 0.07, c);
    }
  }
  k.lit.ball(0.27, GLOW.beacon, { ...mast, y: mastH + 0.2 }, 1);
  const tip = { ...mast, y: mastH + 0.2, rx: -0.35 };
  waves(k.frame(tip), 0.55, GLOW.lantern);
  const waveParts = [0.95, 1.35].map((r) => {
    const p = k.part(tip);
    waves(p, r, GLOW.lantern);
    return p.node;
  });

  // --- Conference gate -------------------------------------------------------
  const gz = 3.5;
  for (const s of [-1, 1]) {
    k.bevelBox(0.9, 0.3, 0.9, 0.05, P.gunmetal, { x: s * 2.45, y: TOP, z: gz });
    k.box(0.56, 2.0, 0.56, P.orange, { x: s * 2.45, y: TOP + 0.2, z: gz });
    for (let i = 0; i < 3; i++) k.box(0.6, 0.14, 0.6, P.cream, { x: s * 2.45, y: TOP + 0.55 + i * 0.55, z: gz });
  }
  const arch: Array<[number, number]> = [[-2.85, 0], [2.85, 0], [2.85, 0.98]];
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    arch.push([2.85 - 5.7 * t, 0.98 + Math.sin(Math.PI * t) * 0.42]);
  }
  arch.push([-2.85, 0.98]);
  k.prism(arch, 0.5, P.orange, { y: 2.2, z: gz });
  k.sign(GATE_TEXT, 5.4, 0.92, { y: 2.24, z: gz + 0.26 }, { board: '#fff1cf', ink: '#b43a12', lit: true });
  for (let i = 0; i < 5; i++) stripe(k, 1.5, 0.62, i % 2 ? P.red : k.vary(P.red, 0.12), { y: TOP, z: 0.55 + i * 0.64 });
  for (const s of [-1, 1]) {
    for (const z of [1.0, 2.5]) {
      k.cyl(0.06, 0.06, 0.75, 6, P.gold, { x: s * 0.95, y: TOP, z });
      k.ball(0.1, P.gold, { x: s * 0.95, y: TOP + 0.8, z });
    }
    beam(k, [s * 0.95, 0.75, 1.0], [s * 0.95, 0.75, 2.5], 0.07, P.redDark);
  }

  planter(k, { x: 3.3, y: TOP, z: 1.6 }, 0.85);
  planter(k, { x: -3.3, y: TOP, z: 1.6 }, 0.85);
  lampPost(k, { x: 4.6, y: TOP, z: -0.9, ry: Math.PI });
  bench(k, { x: 3.9, y: TOP, z: -0.1, ry: -0.5 });

  return {
    collider: 3.0,
    clues: [[0, 5.4, zc + 1.0], [2.75, 0.7, gz + 0.3], [mast.x, 4.6, mast.z + 0.3]],
    update(time: number) {
      head.node.rotation.y = Math.sin(time * 0.55) * 0.22;
      face.node.scale.y = time % 3.6 < 0.15 ? 0.12 : 1;
      arm.node.rotation.z = Math.sin(time * 2.4) * 0.16;
      const step = Math.floor((time * 2.2) % 4);
      for (let i = 0; i < waveParts.length; i++) waveParts[i].visible = i < step;
    },
  };
};
