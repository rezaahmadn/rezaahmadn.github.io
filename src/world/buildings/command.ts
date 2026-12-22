/**
 * command.ts — Commander HQ: Reza's field headquarters. An olive hut wearing a
 * giant officer's cap, a canvas tent and awning, a board with four service
 * stripes, a desk with a phone and a monitor, and the radio mast every message
 * in the game is sent from.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Kit, Shapes } from './kit';
import { GLOW, P } from './palette';
import { beam, crate, octPad } from './props';

const PAD = 0.18;
const CANVAS = new THREE.Color(0xcdb27a);
const CANVAS_DARK = new THREE.Color(0xa08650);
const CAP = new THREE.Color(0xc9b078);
const OLIVE = new THREE.Color(0x6c7a3a);
const OLIVE_DARK = new THREE.Color(0x4a5628);
const SCREEN = new THREE.Color(0x17263a);

const HUT = { x: -0.4, z: -1.9, w: 4.4, h: 2.3, d: 2.7 };
const MAST = { x: 3.35, z: -2.3, h: 7.6 };

function officerCap(f: Shapes): void {
  f.cyl(0.92, 0.88, 0.46, 14, P.redDark);
  f.cyl(0.95, 0.95, 0.1, 14, P.gold, { y: 0.02 });
  f.cyl(1.42, 0.92, 0.42, 14, CAP, { y: 0.46 });
  f.cyl(1.16, 1.44, 0.2, 14, CAP, { y: 0.88 });
  f.cyl(1.46, 1.46, 0.06, 14, CANVAS_DARK, { y: 0.86 });
  // Visor: a flat crescent dipping over the front.
  const arc: Array<[number, number]> = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    arc.push([Math.cos(a) * 0.98, Math.sin(a) * 0.85]);
  }
  f.prism(arc, 0.1, P.darkMetal, { y: -0.02, z: 0.6, rx: -Math.PI / 2 + 0.4 });
  // A plain gold diamond, not any army's badge.
  f.box(0.34, 0.34, 0.12, P.gold, { y: 0.42, z: 1.12, rz: Math.PI / 4, rx: 0.5 });
}

function hut(k: Kit): void {
  const f = k.frame({ x: HUT.x, y: PAD, z: HUT.z });
  const front = HUT.d / 2;
  f.box(HUT.w, HUT.h, HUT.d, OLIVE);
  for (let i = 0; i < 4; i++) f.box(HUT.w + 0.06, 0.05, HUT.d + 0.06, OLIVE_DARK, { y: 0.55 + i * 0.5 });
  f.box(HUT.w + 0.16, 0.3, HUT.d + 0.16, P.concreteDark);
  for (const sx of [-1, 1]) f.box(0.2, HUT.h, HUT.d + 0.12, P.woodDark, { x: sx * (HUT.w / 2 - 0.08) });
  // Door and window, framed.
  f.box(1.16, 1.95, 0.1, P.woodDark, { y: 0.05, z: front });
  f.lit.box(0.9, 1.75, 0.08, GLOW.window, { y: 0.08, z: front + 0.03 });
  f.box(0.86, 1.72, 0.08, P.wood, { x: -0.72, y: 0.08, z: front + 0.36, ry: 1.15 });
  for (const x of [-1.45, 1.4]) {
    f.box(1.0, 0.86, 0.1, P.woodDark, { x, y: 0.9, z: front });
    f.lit.box(0.8, 0.66, 0.08, GLOW.window, { x, y: 1.0, z: front + 0.03 });
    f.box(0.06, 0.66, 0.1, P.woodDark, { x, y: 1.0, z: front + 0.05 });
  }
  f.box(0.1, 0.9, 1.2, P.woodDark, { x: HUT.w / 2, y: 0.9, z: 0.1 });
  f.lit.box(0.08, 0.7, 1.0, GLOW.window, { x: HUT.w / 2 + 0.03, y: 1.0, z: 0.1 });
  // Flat felt roof with a plank edge.
  f.box(HUT.w + 0.6, 0.2, HUT.d + 0.5, P.woodDark, { y: HUT.h });
  f.box(HUT.w + 0.35, 0.06, HUT.d + 0.25, OLIVE_DARK, { y: HUT.h + 0.19 });

  // Name board on the front roof edge.
  for (const sx of [-1, 0, 1]) f.box(0.12, 0.5, 0.12, P.woodDark, { x: sx * 2.2, y: HUT.h + 0.1, z: front });
  f.bevelBox(5.7, 1.1, 0.2, 0.05, P.woodDark, { y: HUT.h + 0.3, z: front + 0.12 });
  k.sign(PLACES['command-post'].sign, 5.5, 0.94, { x: HUT.x, y: PAD + HUT.h + 0.38, z: HUT.z + front + 0.23 }, { board: '#3b4620', ink: '#ffd873', lit: true, frameless: true });

  // The cap leans back on a hidden block so its visor and band show over the board.
  f.box(1.0, 0.9, 0.8, P.woodDark, { x: 0.2, y: HUT.h + 0.2, z: -0.5 });
  officerCap(k.frame({ x: HUT.x + 0.2, y: PAD + HUT.h + 1.15, z: HUT.z - 0.3, ry: 0.2, rx: -0.38 }));
  f.cyl(0.13, 0.13, 0.9, 6, P.gunmetal, { x: -1.8, y: HUT.h + 0.1, z: -0.9 });
  f.cyl(0.24, 0.24, 0.1, 6, P.gunmetal, { x: -1.8, y: HUT.h + 1.0, z: -0.9 });
}

function tent(f: Shapes & { lit: Shapes }): void {
  f.prism([[-1.25, 0], [1.25, 0], [0, 1.9]], 2.5, CANVAS);
  for (const z of [-1.0, 0, 1.0]) f.prism([[-1.32, 0], [1.32, 0], [0, 1.98]], 0.1, CANVAS_DARK, { z });
  f.prism([[-0.62, 0], [0.62, 0], [0, 1.45]], 0.04, P.darkMetal, { z: 1.26 });
  f.prism([[-0.95, 0], [-0.35, 0], [0, 1.45]], 0.05, CANVAS_DARK, { x: -0.08, z: 1.3 });
  f.box(0.1, 0.1, 2.9, P.woodDark, { y: 1.88 });
  f.box(0.7, 0.24, 0.06, P.khaki, { y: 0.02, z: 1.4 });
}

/** Four chevrons on a board, like the sleeve of a uniform. */
function stripeBoard(k: Kit): void {
  const f = k.frame({ x: -2.75, y: PAD, z: 1.95, ry: 0.12 });
  for (const sx of [-1, 1]) f.box(0.18, 2.9, 0.18, P.woodDark, { x: sx * 0.95, z: -0.08 });
  f.bevelBox(2.3, 2.6, 0.2, 0.06, P.woodDark, { y: 0.55 });
  f.box(2.05, 2.35, 0.06, P.redDark, { y: 0.67, z: 0.1 });
  for (let i = 0; i < 4; i++) {
    f.lit.prism([[-0.8, 0], [0, 0.42], [0.8, 0], [0.8, 0.3], [0, 0.72], [-0.8, 0.3]], 0.08, GLOW.gold, { y: 0.82 + i * 0.47, z: 0.15 });
  }
}

function desk(k: Kit): void {
  const f = k.frame({ x: 2.35, y: PAD, z: 1.85, ry: -0.1 });
  f.box(3.3, 0.14, 1.4, P.woodPale, { y: 0.8 });
  f.box(3.2, 0.2, 1.3, P.wood, { y: 0.62 });
  for (const sx of [-1, 1]) {
    beam(f, [sx * 1.45, 0, -0.55], [sx * 1.45, 0.7, 0.55], 0.12, P.woodDark);
    beam(f, [sx * 1.45, 0, 0.55], [sx * 1.45, 0.7, -0.55], 0.12, P.woodDark);
  }
  // Monitor with a few lines of code.
  f.box(0.8, 0.08, 0.5, P.gunmetal, { x: -0.55, y: 0.94, z: -0.2 });
  f.box(0.2, 0.4, 0.12, P.gunmetal, { x: -0.55, y: 0.96, z: -0.28 });
  const m = k.frame({ x: 1.8, y: PAD + 1.2, z: 1.6, ry: -0.1, rx: -0.12 });
  m.bevelBox(1.95, 1.35, 0.16, 0.05, P.gunmetal);
  m.lit.box(1.75, 1.15, 0.04, SCREEN, { y: 0.1, z: 0.08 });
  const code: Array<[number, number, THREE.Color]> = [
    [0, 0.7, GLOW.neonPink], [0.2, 1.0, GLOW.screenBlue], [0.2, 0.6, GLOW.gold], [0.4, 0.8, GLOW.screenGreen], [0, 0.4, GLOW.neonPink],
  ];
  code.forEach(([dx, w, c], i) => m.lit.box(w, 0.11, 0.03, c, { x: -0.72 + dx + w / 2, y: 1.02 - i * 0.2, z: 0.1 }));
  // Phone, as tall as the monitor, with app tiles.
  const p = k.frame({ x: 3.35, y: PAD + 0.92, z: 1.85, ry: -0.18, rx: -0.2 });
  p.bevelBox(0.98, 1.75, 0.16, 0.08, P.darkMetal);
  p.lit.box(0.82, 1.5, 0.04, GLOW.clockFace, { y: 0.12, z: 0.08 });
  p.lit.box(0.82, 0.3, 0.03, GLOW.lantern, { y: 1.32, z: 0.1 });
  for (let i = 0; i < 4; i++) {
    p.lit.box(0.3, 0.3, 0.03, [GLOW.screenBlue, GLOW.screenGreen, GLOW.gold, GLOW.neonPink][i], { x: i % 2 ? 0.19 : -0.19, y: i < 2 ? 0.88 : 0.48, z: 0.1 });
  }
  p.lit.box(0.4, 0.09, 0.03, SCREEN, { y: 0.22, z: 0.1 });
  // Keyboard and a mug.
  f.box(1.2, 0.07, 0.36, P.darkMetal, { x: -0.55, y: 0.94, z: 0.35 });
  f.box(1.1, 0.03, 0.28, P.steelLight, { x: -0.55, y: 1.0, z: 0.35 });
  f.cyl(0.14, 0.14, 0.26, 8, P.red, { x: 0.35, y: 0.94, z: 0.4 });
  // Folding stool.
  f.box(0.7, 0.1, 0.6, CANVAS, { x: -0.6, y: 0.5, z: 1.2 });
  for (const sx of [-1, 1]) {
    beam(f, [-0.6 + sx * 0.3, 0, 1.0], [-0.6 - sx * 0.3, 0.5, 1.0], 0.07, P.woodDark);
    beam(f, [-0.6 + sx * 0.3, 0, 1.42], [-0.6 - sx * 0.3, 0.5, 1.42], 0.07, P.woodDark);
  }
}

/** A curved wall of plump sandbags, three courses high and stepped at its ends. */
function bagWall(k: Kit, a0: number, a1: number): void {
  const r = 4.75;
  const pitch = 0.62 / r;
  const n = Math.floor((a1 - a0) / pitch);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < n - row; i++) {
      const a = a0 + (i + (row + 1) / 2) * pitch;
      k.bevelBox(0.58, 0.27, 0.42, 0.1, k.vary(CANVAS, 0.22), {
        x: Math.cos(a) * r,
        y: PAD + row * 0.23,
        z: -Math.sin(a) * r,
        ry: a + Math.PI / 2 + ((i + row) % 3 - 1) * 0.08,
      });
    }
  }
}

/** Tapering lattice mast; returns its blinking lamp and turning dish. */
function radioMast(k: Kit): { lamp: Kit; dish: Kit } {
  const { x, z, h } = MAST;
  k.bevelBox(1.7, 0.4, 1.7, 0.08, P.concreteMid, { x, y: PAD, z });
  const half = (t: number): number => 0.62 - 0.5 * t;
  const levels = 6;
  const corner = (i: number, l: number): [number, number, number] => {
    const t = l / levels;
    const sx = i === 0 || i === 3 ? -1 : 1;
    const sz = i < 2 ? -1 : 1;
    return [x + sx * half(t), PAD + 0.4 + t * (h - 0.4), z + sz * half(t)];
  };
  for (let l = 0; l < levels; l++) {
    const c = l % 2 ? P.white : P.signalRed;
    for (let i = 0; i < 4; i++) {
      beam(k, corner(i, l), corner(i, l + 1), 0.13, c);
      beam(k, corner(i, l), corner((i + 1) % 4, l + 1), 0.07, c);
      beam(k, corner(i, l + 1), corner((i + 1) % 4, l + 1), 0.07, c);
    }
  }
  k.box(0.5, 0.1, 0.5, P.gunmetal, { x, y: PAD + h, z });
  for (const sx of [-1, 1]) k.cyl(0.03, 0.04, 0.9, 5, P.gunmetal, { x: x + sx * 0.3, y: PAD + h * 0.9, z });
  k.box(0.7, 0.9, 0.5, OLIVE_DARK, { x: x - 0.2, y: PAD + 0.4, z: z + 0.55 }); // transmitter cabinet
  k.lit.box(0.4, 0.2, 0.04, GLOW.screenGreen, { x: x - 0.2, y: PAD + 0.95, z: z + 0.81 });
  const lamp = k.part({ x, y: PAD + h + 0.32, z });
  lamp.lit.ball(0.32, GLOW.beacon, {}, 1);
  const dish = k.part({ x, y: PAD + h * 0.62, z });
  dish.cyl(0.62, 0.12, 0.24, 10, P.white, { z: 0.42, rx: Math.PI / 2 - 0.2 });
  dish.cyl(0.05, 0.05, 0.5, 5, P.gunmetal, { z: 0.6, rx: Math.PI / 2 - 0.2 });
  return { lamp, dish };
}

export const buildCommandPost: Builder = (k) => {
  octPad(k, 5.75, P.sand, PAD, P.khaki);
  // Duckboards from the gap in the sandbags to the door.
  for (let i = 0; i < 9; i++) k.box(1.3, 0.06, 0.32, k.vary(P.wood, 0.12), { x: HUT.x, y: PAD, z: 0.0 + i * 0.5, ry: (i % 3 - 1) * 0.03 });

  hut(k);
  tent(k.frame({ x: -3.95, y: PAD, z: -1.1, ry: 0.15 }));
  stripeBoard(k);
  desk(k);
  const { lamp, dish } = radioMast(k);

  bagWall(k, -2.72, -1.9);
  bagWall(k, -1.4, -0.42);
  crate(k, { x: -1.55, y: PAD, z: 0.15, ry: 0.2 }, 0.65, OLIVE);
  crate(k, { x: 1.35, y: PAD, z: -0.15, ry: -0.25 }, 0.75, OLIVE);

  // Red over white, flown over the setting: 1990s Jakarta.
  k.cyl(0.06, 0.08, 5.0, 6, P.steelLight, { x: -3.6, y: PAD, z: -3.1 });
  k.ball(0.12, P.gold, { x: -3.6, y: PAD + 5.05, z: -3.1 });
  const flag = k.part({ x: -3.6, y: PAD + 3.95, z: -3.1 });
  flag.box(1.5, 0.48, 0.04, P.red, { x: 0.8, y: 0.48 });
  flag.box(1.5, 0.48, 0.04, P.white, { x: 0.8 });

  return {
    collider: 3.7,
    clues: [
      [-2.75, 2.0, 2.15],
      [2.6, 1.9, 1.9],
      [MAST.x, PAD + MAST.h * 0.75, MAST.z + 0.3],
    ],
    update(time: number) {
      // Two quick blinks, then a pause: the mast is transmitting.
      const t = time % 2.4;
      lamp.node.scale.setScalar(t < 0.25 || (t > 0.45 && t < 0.7) ? 1.15 : 0.6);
      dish.node.rotation.y = 0.1 + Math.sin(time * 0.5) * 0.8;
      flag.node.rotation.y = Math.sin(time * 1.4) * 0.22;
    },
  };
};
