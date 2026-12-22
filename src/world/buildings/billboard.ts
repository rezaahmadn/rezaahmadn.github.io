/**
 * billboard.ts — ADX Asia (2022): a yard with the three classic formats of
 * out-of-home advertising side by side: a monopole billboard with floodlights
 * and a traffic-counting camera, an LED videotron on its own post, and a baliho,
 * a vinyl banner on a bamboo frame between umbul-umbul flags. In front, a poster
 * (a web page) is being pasted up, STACK crates wait, and a wrapped angkot parks.
 *
 * Also home of what the two ADX sites share: their colours and their boards.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Kit, Shapes } from './kit';
import { GLOW, P } from './palette';
import { beam, place, planter, rectPad } from './props';
import type { SignRequest } from './signs';

const css = (c: THREE.Color): string => `#${c.getHexString()}`;

const RED = new THREE.Color(0xe32219);
const WHITE = new THREE.Color(0xfbf8f3);

/** What the two ADX Asia sites share: red on white, with two small accents. */
export const ADX = {
  red: RED,
  deep: new THREE.Color(0x9c1610),
  white: WHITE,
  pink: new THREE.Color(0xff4d6d),
  yellow: new THREE.Color(0xffc021),
  sign: { board: css(RED), ink: css(WHITE), lit: true, frameless: true } satisfies SignRequest['style'],
};

const INK = new THREE.Color(0x2b2b33);
const LED_OFF = new THREE.Color(0x141722);

/** How far the catwalk's front edge stands before the board. */
const CATWALK = 0.75;

/**
 * A lit board with the painted name, a white frame, a catwalk and floodlights;
 * (x, y, z) is the bottom centre of its frame. `strip` is the height left free
 * under the name for a picture.
 */
export function billboardHead(k: Kit, x: number, y: number, z: number, w: number, h: number, name: string, strip = 0): void {
  k.bevelBox(w, h, 0.36, 0.07, ADX.white, { x, y, z });
  k.box(w - 0.5, h - 0.5, 0.3, P.gunmetal, { x, y: y + 0.25, z: z - 0.2 });
  k.sign(name, w - 0.3, h - 0.3 - strip, { x, y: y + 0.15 + strip, z: z + 0.19 }, ADX.sign);

  k.box(w, 0.08, CATWALK - 0.1, P.steel, { x, y: y - 0.12, z: z + CATWALK / 2 });
  k.box(w, 0.16, 0.06, ADX.white, { x, y: y - 0.16, z: z + CATWALK });
  const lamps = Math.round(w / 1.6);
  for (let i = 0; i < lamps; i++) {
    const lx = x + ((i + 0.5) / lamps - 0.5) * w;
    beam(k, [lx, y - 0.1, z + CATWALK], [lx, y - 0.04, z + CATWALK + 0.5], 0.07, P.gunmetal);
    k.bevelBox(0.48, 0.2, 0.3, 0.04, P.darkMetal, { x: lx, y: y - 0.07, z: z + CATWALK + 0.55, rx: -0.5 });
    k.lit.box(0.38, 0.05, 0.2, GLOW.lamp, { x: lx, y: y + 0.11, z: z + CATWALK + 0.47, rx: -0.5 });
  }
}

/** An LED screen: thick dark frame, and seams that cut the picture into modules. */
export function ledScreen(f: Shapes & { lit: Shapes }, w: number, h: number, columns: number, rows: number): void {
  f.bevelBox(w, h, 0.4, 0.06, P.darkMetal);
  f.lit.box(w - 0.4, h - 0.4, 0.04, LED_OFF, { y: 0.2, z: 0.2 });
  for (let i = 1; i < columns; i++) f.lit.box(0.03, h - 0.4, 0.02, LED_OFF, { x: (i / columns - 0.5) * (w - 0.4), y: 0.2, z: 0.31 });
  for (let i = 1; i < rows; i++) f.lit.box(w - 0.4, 0.03, 0.02, LED_OFF, { y: 0.2 + (i / rows) * (h - 0.4), z: 0.31 });
}

const PAD = 0.16;
const BOARD = { x: -1.05, y: 4.15, z: -2.55, w: 6.0, h: 2.6, strip: 0.72 };
const LED = { x: 3.1, y: 1.5, z: -1.75, w: 1.95, h: 2.9 };
/** One advert holds the videotron this long before the next wipes in (seconds). */
const AD_TIME = 4;

function mainBillboard(k: Kit): void {
  const { x, y, z, w, h, strip } = BOARD;
  const poleZ = z - 0.45;
  k.bevelBox(1.5, 0.45, 1.5, 0.12, P.concreteMid, { x, y: PAD, z: poleZ });
  k.cyl(0.36, 0.42, y + 1.4, 10, ADX.white, { x, y: 0.5, z: poleZ });
  k.cyl(0.44, 0.45, 0.5, 10, ADX.red, { x, y: 1.6, z: poleZ });
  k.box(w - 0.6, 0.24, 0.24, P.gunmetal, { x, y: y + 0.3, z: poleZ + 0.1 });
  for (const sx of [-1, 1]) beam(k, [x, y - 1.0, poleZ], [x + sx * 2.1, y - 0.1, poleZ + 0.3], 0.16, P.gunmetal);
  billboardHead(k, x, y, z, w, h, PLACES['billboard-yard'].sign, strip);

  // A skyline and its sun under the name.
  const face = z + 0.19;
  const left = x - (w - 0.3) / 2;
  k.lit.box(w - 0.3, strip, 0.02, WHITE, { x, y: y + 0.15, z: face });
  k.lit.prism([[-0.62, 0], [-0.54, 0.31], [-0.31, 0.54], [0, 0.62], [0.31, 0.54], [0.54, 0.31], [0.62, 0]], 0.02, ADX.yellow, { x: x + 1.75, y: y + 0.15, z: face + 0.02 });
  const blocks = [0.4, 0.58, 0.32, 0.64, 0.46, 0.28, 0.54, 0.36, 0.6, 0.24, 0.3, 0.5];
  const step = (w - 0.3) / blocks.length;
  blocks.forEach((b, i) => k.lit.box(step * 0.8, b, 0.02, ADX.pink, { x: left + (i + 0.5) * step, y: y + 0.15, z: face + 0.04 }));

  // Ladder up the pole.
  for (const dx of [-0.2, 0.2]) k.box(0.06, y - 0.7, 0.06, P.steelLight, { x: x + dx, y: 0.6, z: poleZ + 0.5 });
  for (let i = 0; i < 11; i++) k.box(0.4, 0.05, 0.05, P.steelLight, { x, y: 0.8 + i * 0.31, z: poleZ + 0.5 });

  // Camera counting the traffic that passes the board, on an arm off the pole.
  const cam = { x: x + 1.3, y: 2.7, z: poleZ + 1.0 };
  beam(k, [x, cam.y - 0.1, poleZ], [cam.x, cam.y + 0.25, cam.z], 0.12, P.gunmetal);
  const c = k.frame({ ...cam, ry: 0.3, rx: 0.08 });
  c.bevelBox(0.56, 0.52, 0.8, 0.07, ADX.white, { z: 0.1 });
  c.box(0.57, 0.53, 0.16, ADX.red, { z: -0.14 });
  c.cyl(0.22, 0.22, 0.22, 10, P.darkMetal, { y: 0.26, z: 0.48, rx: Math.PI / 2 });
  c.lit.cyl(0.12, 0.12, 0.03, 8, GLOW.screenBlue, { y: 0.26, z: 0.7, rx: Math.PI / 2 });
  c.lit.ball(0.06, GLOW.beacon, { x: 0.18, y: 0.47, z: 0.5 });
}

/** The videotron; returns the advert that wipes over the standing one. */
function videotron(k: Kit): Kit {
  const { x, y, z, w, h } = LED;
  k.bevelBox(1.1, 0.35, 0.9, 0.08, P.concreteMid, { x, y: PAD, z });
  k.box(0.5, y, 0.4, P.darkMetal, { x, y: 0.3, z });
  const f = k.frame({ x, y, z });
  ledScreen(f, w, h, 4, 6);
  const iw = w - 0.4;
  const ih = h - 0.4;
  f.lit.box(iw, ih, 0.02, ADX.yellow, { y: 0.2, z: 0.23 });
  f.lit.cyl(0.46, 0.46, 0.02, 16, WHITE, { y: 1.9, z: 0.24, rx: Math.PI / 2 });
  f.lit.box(iw, 0.7, 0.02, ADX.red, { y: 0.2, z: 0.25 });
  f.lit.box(1.0, 0.14, 0.02, WHITE, { y: 0.55, z: 0.27 });

  const next = k.part({ x: x - iw / 2, y: y + 0.2, z: z + 0.27 });
  next.lit.box(iw, ih, 0.02, ADX.pink, { x: iw / 2 });
  next.lit.prism([[0.2, 1.0], [1.35, 1.0], [0.78, 2.1]], 0.02, WHITE, { z: 0.01 });
  next.lit.box(1.0, 0.14, 0.02, ADX.yellow, { x: iw / 2, y: 0.55, z: 0.01 });
  return next;
}

function baliho(k: Kit): void {
  const at = { x: -3.15, y: PAD, z: -0.45, ry: 0.1 };
  const f = k.frame(at);
  for (const sx of [-1, 1]) {
    f.cyl(0.07, 0.09, 3.75, 6, P.woodPale, { x: sx * 0.86, z: -0.08 });
    beam(f, [sx * 0.86, 0, -1.0], [sx * 0.86, 2.2, -0.1], 0.1, P.woodPale);
  }
  for (const y of [0.55, 1.95, 3.4]) f.cyl(0.055, 0.055, 2.1, 5, P.woodPale, { x: 1.05, y, z: -0.02, rz: Math.PI / 2 });
  // The print: white vinyl, a red burst and price-tag bars, tied to the frame.
  f.box(1.62, 2.75, 0.04, ADX.white, { y: 0.6, z: 0.06 });
  f.prism([[-0.81, 0], [0.81, 0], [0.81, 1.15], [-0.81, 0.65]], 0.03, ADX.red, { y: 0.6, z: 0.09 });
  f.cyl(0.52, 0.52, 0.03, 14, ADX.yellow, { y: 2.45, z: 0.08, rx: Math.PI / 2 });
  f.cyl(0.3, 0.3, 0.03, 14, ADX.red, { y: 2.45, z: 0.1, rx: Math.PI / 2 });
  f.box(1.05, 0.15, 0.03, ADX.white, { y: 0.98, z: 0.11 });
  f.box(0.7, 0.12, 0.03, ADX.white, { x: -0.17, y: 0.76, z: 0.11 });
  for (const sx of [-1, 1]) for (const y of [0.7, 1.95, 3.15]) f.box(0.14, 0.1, 0.12, P.woodDark, { x: sx * 0.84, y, z: 0.02 });
}

/** An umbul-umbul: a tall narrow flag on a bent bamboo pole. */
function umbul(k: Kit, x: number, z: number, h: number, main: THREE.Color, second: THREE.Color): void {
  beam(k, [x, PAD, z], [x, h * 0.8, z], 0.08, P.woodPale);
  beam(k, [x, h * 0.8, z], [x + 0.22, h * 0.94, z], 0.07, P.woodPale);
  beam(k, [x + 0.22, h * 0.94, z], [x + 0.62, h, z], 0.06, P.woodPale);
  k.prism([[0.05, h * 0.3], [0.58, h * 0.24], [0.62, h * 0.98], [0.24, h * 0.93], [0.05, h * 0.79]], 0.04, main, { x, z });
  k.prism([[0.05, h * 0.42], [0.59, h * 0.36], [0.6, h * 0.5], [0.05, h * 0.56]], 0.06, second, { x, z });
}

/** The half-pasted panel; returns the loose edge of the new poster. */
function posterPanel(k: Kit): Kit {
  const at = { x: 2.45, y: PAD, z: 1.4, ry: -0.08 };
  const f = k.frame(at);
  for (const sx of [-1, 1]) f.box(0.2, 2.0, 0.2, P.woodDark, { x: sx * 1.25, z: -0.12 });
  f.bevelBox(3.3, 2.4, 0.18, 0.05, P.woodDark, { y: 0.5 });
  // The old poster: faded, with bare patches where it was scraped off.
  f.box(3.1, 2.2, 0.03, P.stoneDark, { y: 0.6, z: 0.09 });
  f.box(1.2, 0.5, 0.03, P.concreteMid, { x: 0.9, y: 2.1, z: 0.1 });
  f.box(0.5, 0.7, 0.03, P.stone, { x: 1.2, y: 1.3, z: 0.1, rz: 0.12 });
  f.box(0.7, 0.35, 0.03, P.stone, { x: 0.8, y: 0.75, z: 0.1, rz: -0.15 });
  // The new one, a landing page: header, picture beside a headline, two cards.
  const z = 0.12;
  const px = -0.55;
  f.lit.box(2.0, 2.2, 0.02, WHITE, { x: px, y: 0.6, z });
  f.lit.box(2.0, 0.34, 0.02, ADX.red, { x: px, y: 2.46, z: z + 0.015 });
  for (let i = 0; i < 3; i++) f.lit.box(0.22, 0.09, 0.02, WHITE, { x: px - 0.8 + i * 0.32, y: 2.585, z: z + 0.03 });
  f.lit.box(0.42, 0.2, 0.02, WHITE, { x: px + 0.7, y: 2.53, z: z + 0.03 });
  f.lit.box(0.84, 0.84, 0.02, ADX.pink, { x: px - 0.47, y: 1.5, z: z + 0.015 });
  f.lit.prism([[-0.42, 0], [0.42, 0], [0.14, 0.52], [-0.08, 0.24], [-0.22, 0.4]], 0.02, ADX.deep, { x: px - 0.47, y: 1.5, z: z + 0.035 });
  for (const [y, w] of [[2.18, 0.82], [1.95, 0.82], [1.72, 0.52]] as const) f.lit.box(w, 0.14, 0.02, INK, { x: px + 0.08 + w / 2, y, z: z + 0.015 });
  for (const [sx, c] of [[-1, ADX.pink], [1, ADX.yellow]] as const) {
    f.lit.box(0.84, 0.62, 0.02, P.stoneGrey, { x: px + sx * 0.47, y: 0.74, z: z + 0.015 });
    f.lit.box(0.8, 0.58, 0.02, WHITE, { x: px + sx * 0.47, y: 0.76, z: z + 0.03 });
    f.lit.box(0.84, 0.12, 0.02, c, { x: px + sx * 0.47, y: 1.26, z: z + 0.045 });
    f.lit.box(0.5, 0.08, 0.02, INK, { x: px + sx * 0.47 - 0.1, y: 1.02, z: z + 0.045 });
  }

  // Paste-up kit: ladder against the panel, bucket and brush, the rest of the roll.
  for (const dx of [-0.26, 0.26]) beam(f, [1.2 + dx, 0, 1.15], [1.2 + dx, 2.75, 0.2], 0.09, P.woodPale);
  for (let i = 1; i < 8; i++) f.box(0.54, 0.07, 0.07, P.woodPale, { x: 1.2, y: i * 0.345, z: 1.15 - i * 0.119 });
  f.cyl(0.3, 0.23, 0.46, 8, P.steelLight, { x: 0.35, z: 0.95 });
  f.cyl(0.25, 0.25, 0.03, 8, ADX.white, { x: 0.35, y: 0.45, z: 0.95 });
  beam(f, [0.35, 0.4, 0.95], [0.6, 0.95, 0.85], 0.07, P.wood);
  f.cyl(0.21, 0.21, 1.5, 8, ADX.white, { x: -0.2, y: 0.21, z: 1.75, rz: -Math.PI / 2, ry: 0.15 });
  f.cyl(0.225, 0.225, 0.2, 8, ADX.red, { x: 0.0, y: 0.21, z: 1.72, rz: -Math.PI / 2, ry: 0.15 });

  const flap = k.part({ ...place(at, 0.45, 0.13), y: 0.76 });
  flap.box(0.42, 2.2, 0.025, ADX.white, { x: 0.2, ry: -0.35 });
  flap.box(0.42, 2.2, 0.025, ADX.white, { x: 0.52, z: 0.24, ry: -0.95 });
  return flap;
}

function stackCrates(k: Kit): void {
  const long = (x: number, y: number, z: number, ry: number): void => {
    const f = k.frame({ x, y, z, ry });
    f.bevelBox(2.3, 1.0, 1.2, 0.07, k.vary(P.woodPale, 0.08));
    for (const sx of [-1, 1]) f.box(0.2, 1.02, 1.24, P.wood, { x: sx * 0.98 });
    f.box(2.34, 0.1, 1.24, P.wood);
    k.sign('STACK', 1.7, 0.66, { ...place({ x, y, z, ry }, 0, 0.62), y: y + 0.2 }, { ...ADX.sign, lit: false });
  };
  long(-2.75, PAD, 3.0, 0.1);
  long(-2.6, PAD + 1.01, 2.9, -0.06);
}

/** An angkot (city minibus) parked side on, wrapped in an advert. */
function angkot(k: Kit): void {
  const f = k.frame({ x: 0.0, y: PAD, z: 2.6, ry: 1.38 });
  for (const sx of [-1, 1]) for (const z of [-0.8, 0.8]) f.cyl(0.27, 0.27, 0.2, 10, P.darkMetal, { x: sx * 0.58 + 0.1, y: 0.27, z, rz: Math.PI / 2 });
  f.bevelBox(1.3, 0.75, 2.6, 0.1, ADX.white, { y: 0.24 });
  f.bevelBox(1.24, 0.66, 2.2, 0.12, ADX.white, { y: 0.92, z: -0.16 });
  f.box(1.27, 0.38, 1.75, P.glassDark, { y: 1.02, z: -0.2 });
  f.box(1.05, 0.4, 0.06, P.glassDark, { y: 0.98, z: 0.93, rx: -0.12 });
  // The wrap: a red sweep, a yellow band and a dot, on both sides and the roof.
  for (const sx of [-1, 1]) {
    f.prism([[-1.25, 0], [0.5, 0], [-0.2, 0.55], [-1.25, 0.55]], 0.03, ADX.red, { x: sx * 0.66, y: 0.34, ry: -Math.PI / 2 });
    f.prism([[0.5, 0], [0.75, 0], [0.05, 0.55], [-0.2, 0.55]], 0.03, ADX.yellow, { x: sx * 0.66, y: 0.34, ry: -Math.PI / 2 });
  }
  f.box(1.0, 0.03, 1.1, ADX.red, { y: 1.57, z: -0.55 });
  f.box(1.0, 0.03, 0.2, ADX.yellow, { y: 1.57, z: 0.15 });
  f.box(1.32, 0.12, 0.1, P.gunmetal, { y: 0.26, z: 1.28 });
  for (const sx of [-1, 1]) f.lit.box(0.2, 0.14, 0.05, GLOW.lamp, { x: sx * 0.44, y: 0.6, z: 1.3 });
}

export const buildBillboardYard: Builder = (k) => {
  rectPad(k, 8.3, 8.3, P.concrete, PAD);

  // Zinc fence round the back.
  const zinc = [P.steelLight, P.steel, P.gravel];
  for (let i = 0; i < 16; i++) k.box(0.5, 1.15 + (i % 3) * 0.06, 0.1, zinc[i % 3], { x: -3.75 + i * 0.5, y: 0.1, z: -3.95 });
  for (let i = 0; i < 5; i++) {
    k.box(0.1, 1.15 + (i % 3) * 0.06, 0.5, zinc[(i + 1) % 3], { x: -3.98, y: 0.1, z: -3.7 + i * 0.5 });
    k.box(0.1, 1.15 + (i % 2) * 0.06, 0.5, zinc[i % 3], { x: 3.98, y: 0.1, z: -3.7 + i * 0.5 });
  }

  mainBillboard(k);
  const nextAd = videotron(k);
  baliho(k);
  umbul(k, -1.95, -0.7, 3.5, ADX.red, ADX.white);
  umbul(k, 1.15, -1.9, 3.9, ADX.yellow, ADX.red);
  const flap = posterPanel(k);
  stackCrates(k);
  angkot(k);
  planter(k, { x: 3.6, y: PAD, z: 3.6 }, 0.75);

  return {
    collider: 3.6,
    clues: [
      [BOARD.x + 1.5, BOARD.y + BOARD.h, BOARD.z],
      [-2.6, 2.2, 2.9],
      [1.9, 1.7, 1.5],
    ],
    update(time: number) {
      // The unpasted edge of the poster lifts in the wind.
      flap.node.rotation.y = -0.3 + Math.sin(time * 2.1) * 0.16 + Math.sin(time * 5.3) * 0.04;
      // The second advert wipes in over the first, then back out.
      const t = (time / AD_TIME) % 2;
      const shown = THREE.MathUtils.smoothstep(t, 0.9, 1) - THREE.MathUtils.smoothstep(t, 1.9, 2);
      nextAd.node.scale.x = Math.max(shown, 1e-3);
    },
  };
};
