/**
 * wallet.ts — the three J-Wallet buildings, one bank family: the columned main
 * branch with a giant wallet on its roof, its mini branch under a paper plane, and the vault dug into a bank of
 * earth. Columns, pediment, coin emblem and sign come from the same helpers.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { At, Kit, Shapes } from './kit';
import { GLOW, P } from './palette';
import { lampPost, place, planter, rectPad, stripe } from './props';

/** Jagad's colours, which the whole family shares: violet, with magenta accents. */
export const JAGAD = {
  violet: new THREE.Color('#7a35c4'),
  deep: new THREE.Color('#4a0a7a'),
  magenta: new THREE.Color('#d946ef'),
} as const;
const SIGN_STYLE = { board: '#4a0a7a', ink: '#ffe2a0', lit: true } as const;

/** Unlit colours of the coin face and the paper plane. */
const COIN_FACE = new THREE.Color('#f2c04c');
const COIN_INK = new THREE.Color('#7d4a0c');
const PAPER = new THREE.Color('#fdf8ec');
const WALLET_INSIDE = new THREE.Color('#1f0535');
const PAPER_SHADE = new THREE.Color('#ddd2bd');

const PAD_TOP = 0.18;

// --- Family helpers ----------------------------------------------------------

/** "Rp" in raised strokes, `size` tall, centred on z = 0 of `lit` and facing +Z. */
function rupiah(lit: Shapes, size: number, at: { y: number; z: number }): void {
  const t = size * 0.2;
  const stroke = (w: number, h: number, x: number, y: number, rz = 0): void =>
    lit.box(w, h, 0.04, COIN_INK, { x: x * size, y: at.y + y * size, z: at.z, rz });
  const bowl = (x: number, y: number, r: number): void => {
    const c = { x: x * size, y: at.y + y * size, z: at.z - 0.02, rx: Math.PI / 2 };
    lit.cyl(r * size, r * size, 0.045, 10, COIN_INK, c);
    lit.cyl(r * size * 0.42, r * size * 0.42, 0.055, 8, COIN_FACE, c);
  };
  bowl(-0.27, 0.22, 0.28);
  stroke(t, size, -0.48, -0.5);
  stroke(t, size * 0.5, -0.06, -0.5, 0.45);
  bowl(0.36, -0.12, 0.25);
  stroke(t * 0.9, size * 0.88, 0.17, -0.74);
}

/** A point on something tilted back by `at.rx` and turned by `at.ry`. */
function onTilt(at: At, dx: number, dy: number, dz: number): At {
  const rx = at.rx ?? 0;
  const c = Math.cos(rx);
  const s = Math.sin(rx);
  return place(at, dx, dy * s + dz * c, dy * c - dz * s);
}

function column(k: Shapes, x: number, y: number, z: number, h: number, r: number): void {
  k.box(r * 2.9, 0.14, r * 2.9, P.stone, { x, y, z });
  k.cyl(r * 1.2, r * 1.3, 0.12, 10, P.white, { x, y: y + 0.14, z });
  k.cyl(r * 0.86, r, h - 0.52, 10, P.white, { x, y: y + 0.26, z });
  k.cyl(r * 1.3, r * 0.9, 0.12, 10, P.white, { x, y: y + h - 0.26, z });
  k.box(r * 2.9, 0.14, r * 2.9, P.stone, { x, y: y + h - 0.14, z });
}

/** The bank's coin, facing +Z and centred at `at`. */
function coinEmblem(k: Kit, at: At, r: number): void {
  const c = { ...at, z: (at.z ?? 0) - 0.1, rx: Math.PI / 2 };
  k.cyl(r, r, 0.2, 16, P.gold, c);
  k.lit.cyl(r * 0.82, r * 0.82, 0.24, 16, COIN_FACE, c);
  rupiah(k.lit, r * 0.85, { y: (at.y ?? 0) + r * 0.08, z: (at.z ?? 0) + 0.14 });
}

/** Gabled roof with a pediment and the coin on its +Z end; `at` is the front eave line. */
function pedimentRoof(k: Kit, w: number, rise: number, depth: number, at: At, coinR: number): void {
  const y = at.y ?? 0;
  const front = at.z ?? 0;
  const mid = { y, z: front - depth / 2 };
  const half = w / 2;
  k.prism([[-half, 0], [half, 0], [half, 0.12], [0, rise], [-half, 0.12]], depth, P.white, mid);

  const slope = Math.atan2(rise - 0.12, half);
  const run = Math.hypot(half, rise - 0.12) + 0.22;
  for (const s of [-1, 1]) {
    const slab = {
      x: s * (half / 2 + 0.06),
      y: y + (rise + 0.12) / 2 - 0.04,
      z: mid.z + 0.05,
      rz: -s * slope,
    };
    k.box(run, 0.16, depth + 0.3, JAGAD.violet, slab);
    const ribs = Math.max(2, Math.round(depth / 0.75));
    for (let i = 0; i < ribs; i++) {
      const z = front - 0.1 - (i + 0.5) * ((depth - 0.1) / ribs);
      k.box(run - 0.04, 0.24, 0.1, JAGAD.deep, { ...slab, z });
    }
  }
  k.box(0.3, 0.2, depth + 0.36, JAGAD.magenta, { y: y + rise + 0.02, z: mid.z + 0.05 });

  const inner = 0.74;
  k.prism(
    [[-half * inner, 0], [half * inner, 0], [0, rise * inner]],
    0.06,
    P.stoneDark,
    { y: y + 0.13, z: front + 0.02 },
  );
  coinEmblem(k, { y: y + rise * 0.42, z: front + 0.16 }, coinR);
}

/** The family's name board: deep violet, gold letters, gold rails. */
function bankSign(k: Kit, text: string, w: number, h: number, at: At): void {
  const y = at.y ?? 0;
  const z = at.z ?? 0;
  k.box(w + 0.16, h + 0.16, 0.1, JAGAD.deep, { ...at, y: y - 0.08, z: z - 0.06 });
  for (const ry of [y - 0.12, y + h + 0.04]) k.box(w + 0.24, 0.08, 0.16, P.gold, { ...at, y: ry, z: z - 0.03 });
  k.sign(text, w, h, at, SIGN_STYLE);
}

/** The company flag: a magenta field with a gold band. */
export function bankFlag(k: Shapes, x: number, y: number, z: number, h: number): void {
  k.cyl(0.05, 0.08, h, 6, P.white, { x, y, z });
  k.ball(0.13, P.gold, { x, y: y + h, z });
  for (const [i, ry] of [0.25, -0.3].entries()) {
    const at = { x: x + 0.4 + i * 0.62, z: z - 0.06 - i * 0.02, ry };
    k.box(0.68, 0.74, 0.05, JAGAD.magenta, { ...at, y: y + h - 0.95 });
    k.box(0.68, 0.2, 0.07, P.yellow, { ...at, y: y + h - 0.68 });
  }
}

interface TempleSpec {
  /** Width and depth of the frieze; steps and roof reach a little past it. */
  w: number;
  d: number;
  /** Centre of the building along Z. */
  z: number;
  steps: number;
  columnH: number;
  columnR: number;
  /** Column positions along X on the right half; mirrored. */
  columns: readonly number[];
  sign: string;
  signH: number;
  rise: number;
  coinR: number;
  /** Set for a flat roof to stand things on, behind a pediment this deep. */
  pedimentDepth?: number;
}

/** The columned bank. Returns its front plane and eave height. */
function temple(k: Kit, t: TempleSpec): { front: number; roofY: number } {
  const front = t.z + t.d / 2;
  const stepH = 0.2;
  for (let i = 0; i < t.steps; i++) {
    const out = (t.steps - 1 - i) * 0.34 + 0.24;
    k.box(t.w + out * 1.1, stepH, t.d + out, i % 2 ? P.white : P.stone, {
      y: PAD_TOP + i * stepH,
      z: t.z + out / 2,
    });
  }
  const floor = PAD_TOP + t.steps * stepH;

  // Banking hall, set back behind the columns.
  const wallZ = front - 0.95;
  const wallD = t.d - 1.0;
  const wallW = t.w - 0.5;
  k.box(wallW, t.columnH, wallD, P.plaster, { y: floor, z: wallZ - wallD / 2 });
  k.box(wallW + 0.12, 0.35, wallD + 0.1, P.stoneDark, { y: floor, z: wallZ - wallD / 2 });
  const doorH = t.columnH * 0.82;
  const doorW = t.columns[0] * 1.35;
  k.box(doorW + 0.24, doorH + 0.12, 0.1, JAGAD.deep, { y: floor, z: wallZ + 0.02 });
  k.lit.box(doorW, doorH, 0.06, GLOW.window, { y: floor, z: wallZ + 0.06 });
  k.box(0.08, doorH, 0.1, JAGAD.deep, { y: floor, z: wallZ + 0.07 });
  for (const s of [-1, 1]) {
    for (let i = 0; i + 1 < t.columns.length; i++) {
      const x = (s * (t.columns[i] + t.columns[i + 1])) / 2;
      k.box(0.72, t.columnH * 0.62, 0.08, JAGAD.deep, { x, y: floor + 0.42, z: wallZ });
      k.lit.box(0.54, t.columnH * 0.54, 0.06, GLOW.window, { x, y: floor + 0.5, z: wallZ + 0.04 });
    }
    const sideX = (s * wallW) / 2;
    const n = Math.max(1, Math.floor(wallD / 1.1));
    for (let i = 0; i < n; i++) {
      const z = wallZ - ((i + 0.5) * wallD) / n;
      k.box(0.1, t.columnH * 0.6, 0.66, JAGAD.deep, { x: sideX, y: floor + 0.5, z });
      k.lit.box(0.1, t.columnH * 0.48, 0.48, GLOW.window, { x: sideX + s * 0.03, y: floor + 0.6, z });
    }
    for (const x of t.columns) column(k, s * x, floor, front - 0.32, t.columnH, t.columnR);
  }

  // Frieze with the name, and the roof.
  const friezeY = floor + t.columnH;
  const friezeH = t.signH + 0.3;
  k.box(t.w, friezeH, t.d, P.stone, { y: friezeY, z: t.z });
  k.box(t.w + 0.14, 0.1, t.d + 0.14, P.white, { y: friezeY, z: t.z });
  bankSign(k, t.sign, t.w - 0.3, t.signH, { y: friezeY + 0.17, z: front + 0.12 });
  const roofY = friezeY + friezeH;
  k.box(t.w + 0.4, 0.16, t.d + 0.36, P.white, { y: roofY, z: t.z });
  if (t.pedimentDepth) {
    k.box(t.w + 0.2, 0.06, t.d + 0.16, P.stone, { y: roofY + 0.16, z: t.z });
    for (const s of [-1, 1]) k.box(0.26, 0.34, t.d + 0.3, JAGAD.violet, { x: s * (t.w / 2 + 0.06), y: roofY + 0.16, z: t.z });
    k.box(t.w + 0.38, 0.34, 0.26, JAGAD.violet, { y: roofY + 0.16, z: t.z - t.d / 2 - 0.02 });
  }
  pedimentRoof(k, t.w + 0.3, t.rise, t.pedimentDepth ?? t.d + 0.2, { y: roofY + 0.16, z: front + 0.12 }, t.coinR);
  return { front, roofY };
}

/** Paved lot shared by the two branches: slabs and a path to the steps. */
function forecourt(k: Kit, w: number, d: number, pathW: number, z0: number): void {
  rectPad(k, w, d, P.stoneDark, PAD_TOP, P.concreteDark);
  const z1 = d / 2 - 0.2;
  const rows = Math.round((z1 - z0) / 0.62);
  const cols = Math.round((w - 0.4) / 0.95);
  const cw = (w - 0.4) / cols;
  const cd = (z1 - z0) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + 0.2 + (c + 0.5) * cw;
      const onPath = Math.abs(x) < pathW / 2;
      stripe(k, cw - 0.05, cd - 0.05, k.vary(onPath ? P.white : P.stone, 0.06), {
        x,
        y: PAD_TOP,
        z: z0 + (r + 0.5) * cd,
      });
    }
  }
}

/** The app's screens, unlit: near-white pages, lilac cards, violet ink. */
const APP = {
  page: new THREE.Color('#fbf9ff'),
  card: new THREE.Color('#d9cbfa'),
  ink: new THREE.Color('#4a0a7a'),
  grey: new THREE.Color('#b9aed0'),
  scan: new THREE.Color('#8b2cf0'),
  rows: [new THREE.Color('#2fae62'), new THREE.Color('#ee5a5a'), new THREE.Color('#f59a35')],
} as const;
const CARD_STYLE = { board: '#d9cbfa', ink: '#2b0a4a', lit: true, frameless: true } as const;
const BUTTON_STYLE = { board: '#fbf9ff', ink: '#4a0a7a', lit: true, frameless: true } as const;

/**
 * A standing phone, leaning back so the wallet app on it faces the sky a
 * little: balance card, two buttons, recent activity and the round scan button.
 */
function phone(k: Kit, at: At, h: number): void {
  const w = h * 0.56;
  const f = k.frame(at);
  f.bevelBox(w, h, h * 0.1, h * 0.03, P.darkMetal);
  f.bevelBox(w * 1.05, h * 0.9, h * 0.06, h * 0.02, P.steelLight, { y: h * 0.05 });
  const z = h * 0.05;
  const sw = w * 0.9;
  const inner = sw * 0.9;
  f.lit.box(sw, h * 0.94, 0.03, APP.page, { y: h * 0.03, z });
  f.box(w * 0.3, h * 0.025, 0.05, P.darkMetal, { y: h * 0.935, z: z + 0.01 });

  // The number sits right of the coin, hence the leading spaces.
  const text = (label: string, dx: number, y: number, tw: number, th: number, style: typeof CARD_STYLE | typeof BUTTON_STYLE): void =>
    k.sign(label, tw, th, { ...onTilt(at, dx, y, z + 0.045), rx: at.rx }, style);
  text('\u2003\u200293.884', 0, h * 0.71, inner, h * 0.2, CARD_STYLE);
  const coinAt = { x: -inner * 0.34, y: h * 0.81, z: z + 0.03, rx: Math.PI / 2 };
  f.lit.cyl(h * 0.055, h * 0.055, 0.05, 12, JAGAD.magenta, coinAt);
  f.lit.cyl(h * 0.036, h * 0.036, 0.06, 10, COIN_FACE, coinAt);

  const bw = inner * 0.48;
  for (const [s, label] of [[-1, 'TOP UP'], [1, 'REDEEM']] as const) {
    const x = (s * (inner - bw)) / 2;
    f.lit.box(bw, h * 0.1, 0.05, APP.ink, { x, y: h * 0.58, z });
    text(label, x, h * 0.58 + 0.025, bw - 0.05, h * 0.1 - 0.05, BUTTON_STYLE);
  }

  APP.rows.forEach((dot, i) => {
    const y = h * (0.49 - i * 0.1);
    f.lit.cyl(h * 0.032, h * 0.032, 0.04, 10, dot, { x: -inner * 0.42, y, z, rx: Math.PI / 2 });
    f.lit.box(inner * 0.4, h * 0.028, 0.04, APP.grey, { x: -inner * 0.09, y: y - h * 0.014, z });
    f.lit.box(inner * 0.24, h * 0.036, 0.04, APP.ink, { x: inner * 0.36, y: y - h * 0.018, z });
  });

  f.lit.box(sw, h * 0.1, 0.035, APP.card, { y: h * 0.03, z });
  const scan = { y: h * 0.125, z, rx: Math.PI / 2 };
  f.lit.cyl(h * 0.082, h * 0.082, 0.05, 14, APP.page, scan);
  f.lit.cyl(h * 0.068, h * 0.068, 0.06, 14, APP.scan, scan);
  f.lit.box(h * 0.05, h * 0.05, 0.05, APP.page, { y: h * 0.1, z: z + 0.015 });
  f.lit.box(h * 0.026, h * 0.026, 0.05, APP.scan, { y: h * 0.112, z: z + 0.02 });
}

function coin(k: Shapes, r: number, h: number, at: At): void {
  k.cyl(r, r, h, 12, P.gold, at);
  k.cyl(r * 0.7, r * 0.7, h + 0.03, 12, P.yellow, at);
}

/** A w×h panel standing on y = 0 with its corners cut by `c`. */
function panel(w: number, h: number, c: number): Array<[number, number]> {
  const x = w / 2;
  return [[-x + c, 0], [x - c, 0], [x, c], [x, h - c], [x - c, h], [-x + c, h], [-x, h - c], [-x, c]];
}

/** Height of the front edge of the wallet's mouth, before scaling. */
const WALLET_MOUTH = 2.2;

/**
 * A folded leather wallet standing open, 4.6 wide before scaling by `s`: the
 * flap behind, money and a card in the mouth, a strap with a gold clasp.
 */
function giantWallet(k: Kit, at: At, s: number): void {
  const f = k.frame({ ...at, sx: s, sy: s, sz: s });
  const front = 0.62;
  f.prism(panel(4.8, WALLET_MOUTH + 0.08, 0.34), 0.24, JAGAD.deep, { y: -0.02, z: front - 0.12 });
  f.prism(panel(4.6, WALLET_MOUTH, 0.3), 0.3, JAGAD.violet, { y: 0.02, z: front });
  f.prism(panel(4.8, 3.0, 0.55), 0.24, JAGAD.violet, { z: -0.66, rx: -0.1 });
  f.prism(panel(4.4, 2.8, 0.5), 0.06, JAGAD.magenta, { z: -0.52, rx: -0.1 });
  for (const side of [-1, 1]) f.box(0.24, WALLET_MOUTH - 0.1, 1.2, JAGAD.deep, { x: side * 2.2 });
  f.box(4.3, 0.1, 1.15, WALLET_INSIDE, { y: 1.5 });

  const stitch = (x: number, y: number, w: number, h: number): void => f.box(w, h, 0.04, P.yellow, { x, y, z: front + 0.15 });
  for (let i = 0; i < 13; i++) for (const y of [0.17, WALLET_MOUTH - 0.22]) stitch((i - 6) * 0.32, y, 0.19, 0.055);
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) stitch(side * 2.12, 0.42 + i * 0.32, 0.055, 0.19);

  f.prism(panel(1.5, 0.86, 0.2), 0.18, JAGAD.magenta, { x: 1.8, y: 0.68, z: front + 0.2 });
  f.cyl(0.27, 0.27, 0.16, 12, P.gold, { x: 1.45, y: 1.11, z: front + 0.26, rx: Math.PI / 2 });

  for (const [x, z, rz] of [[-1.45, -0.42, 0.16], [-0.95, -0.28, 0.02]]) {
    f.box(1.9, 1.7, 0.07, P.leafBright, { x, y: 1.45, z, rz });
    f.cyl(0.3, 0.3, 0.09, 10, P.cream, { x: x - Math.sin(rz) * 1.2, y: 2.62, z: z - 0.01, rx: Math.PI / 2 });
  }
  f.box(1.3, 1.5, 0.08, P.white, { x: 1.35, y: 1.6, z: -0.3, rz: -0.12 });
  f.box(1.3, 0.22, 0.1, JAGAD.deep, { x: 1.49, y: 2.62, z: -0.3, rz: -0.12 });
  for (const [x, z, tilt] of [[-0.5, 0.2, 0.5], [0.15, 0.05, 0.8], [0.85, 0.2, 0.4]]) {
    coin(f, 0.42, 0.14, { x, y: 1.85, z, rx: tilt });
  }
}

/** A decorative scan code: three corner marks and a scatter of dots, `size` square. */
function scanCode(lit: Shapes, size: number, y0: number, z: number): void {
  const cells = 9;
  const c = size / cells;
  const cell = (col: number, row: number, n: number, color: THREE.Color, lift: number): void =>
    lit.box(c * n, c * n, 0.03, color, { x: (col + n / 2) * c - size / 2, y: y0 + row * c, z: z + lift });
  for (const [col, row] of [[0, 6], [6, 6], [0, 0]]) {
    cell(col, row, 3, APP.ink, 0);
    cell(col + 0.55, row + 0.55, 1.9, APP.page, 0.01);
    cell(col + 1, row + 1, 1, APP.scan, 0.02);
  }
  for (const [col, row] of [[4, 8], [4, 6], [1, 4], [3, 4], [5, 4], [7, 4], [4, 3], [8, 3], [4, 1], [6, 2], [5, 0], [7, 1], [8, 0], [2, 3.95], [3.95, 5]]) {
    cell(col, row, 1, APP.ink, 0);
  }
}

/** A bundle of banknotes with a paper band. */
function notes(k: Shapes, at: At, h = 0.16): void {
  k.box(0.84, h, 0.46, P.leafBright, at);
  k.box(0.2, h + 0.03, 0.48, P.cream, at);
}

// --- Main branch -------------------------------------------------------------

/** How far above the wallet's mouth coins appear, and the seconds one fall takes. */
const DROP = 1.5;
const DROP_S = 1.9;

export const buildWalletBank: Builder = (k) => {
  const info = PLACES['wallet-bank'];
  forecourt(k, 9.2, 7.4, 2.0, 0.9);
  const bank = temple(k, {
    w: 6.4,
    d: 3.5,
    z: -1.75,
    steps: 2,
    columnH: 1.8,
    columnR: 0.27,
    columns: [0.95, 1.9, 2.8],
    sign: info.sign,
    signH: 1.1,
    rise: 0.8,
    coinR: 0.36,
    pedimentDepth: 0.6,
  });

  // The wallet on the roof, with coins dropping into it.
  const walletS = 1.12;
  const wallet = { x: 0, y: bank.roofY + 0.2, z: -1.65, rx: -0.1 };
  giantWallet(k, wallet, walletS);
  const mouthY = wallet.y + WALLET_MOUTH * walletS;
  const drops = [[-0.35, 0.75], [0.55, -0.45]].map(([x0, x1]) => {
    const p = k.part({ x: wallet.x, y: mouthY + DROP, z: wallet.z + 0.1 });
    coin(p, 0.55, 0.2, { x: x0, rx: 1.0, rz: 0.3 });
    coin(p, 0.55, 0.2, { x: x1, y: 0.95, rx: 0.7, rz: -0.4 });
    return p.node;
  });

  const phoneAt = { x: 3.35, y: PAD_TOP + 0.14, z: 2.35, ry: 0.05, rx: -0.2 };
  k.bevelBox(2.2, 0.22, 1.1, 0.05, P.concreteMid, { x: phoneAt.x, y: PAD_TOP, z: phoneAt.z - 0.1 });
  phone(k, phoneAt, 3.6);

  // Shop counter: goods in front, striped awning behind them, and the scan sign.
  const shop = k.frame({ x: 0.75, y: PAD_TOP, z: 2.35 });
  shop.box(2.1, 0.85, 0.75, P.wood, { z: 0.2 });
  for (let i = 0; i < 4; i++) shop.box(0.42, 0.6, 0.05, P.woodPale, { x: (i - 1.5) * 0.5, y: 0.12, z: 0.58 });
  shop.box(2.25, 0.1, 0.9, P.woodPale, { y: 0.85, z: 0.2 });
  for (const x of [-1, 1]) {
    shop.box(0.09, 2.15, 0.09, P.woodDark, { x, z: -0.85 });
    shop.box(0.09, 1.85, 0.09, P.woodDark, { x, z: -0.1 });
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.4;
    const color = i % 2 ? P.white : JAGAD.violet;
    shop.box(0.4, 0.08, 1.15, color, { x, y: 1.96, z: -0.45, rx: 0.33 });
    shop.box(0.4, 0.24, 0.06, color, { x, y: 1.58, z: 0.1 });
  }
  [P.coral, P.yellow, P.teal].forEach((c, i) => {
    shop.cyl(0.13, 0.13, 0.3, 8, c, { x: -0.85 + i * 0.32, y: 0.95, z: 0.3 });
    shop.cyl(0.14, 0.14, 0.07, 8, P.white, { x: -0.85 + i * 0.32, y: 1.25, z: 0.3 });
  });
  shop.box(0.62, 0.14, 0.45, P.wood, { x: 0.65, y: 0.95, z: 0.3 });
  for (const [x, z] of [[0.48, 0.22], [0.68, 0.38], [0.85, 0.22], [0.64, 0.18]]) shop.ball(0.14, P.orange, { x, y: 1.16, z });

  const scan = k.frame({ x: -1.35, y: PAD_TOP, z: 2.75, ry: 0.05, rx: -0.15 });
  scan.box(0.9, 0.1, 0.6, P.gunmetal);
  scan.box(0.14, 0.7, 0.12, P.gunmetal, { z: -0.05 });
  scan.bevelBox(1.5, 1.72, 0.16, 0.05, JAGAD.violet, { y: 0.55 });
  scan.lit.box(1.32, 1.32, 0.04, APP.page, { y: 0.64, z: 0.08 });
  scanCode(scan.lit, 1.14, 0.73, 0.1);
  scan.lit.box(0.5, 0.09, 0.04, COIN_FACE, { y: 2.06, z: 0.08 });

  // Cash machine.
  const atm = { x: -3.3, y: PAD_TOP, z: 2.25, ry: 0.12 };
  const a = k.frame(atm);
  a.bevelBox(1.7, 0.2, 1.4, 0.05, P.concreteMid);
  a.bevelBox(1.4, 2.0, 1.0, 0.08, JAGAD.violet, { y: 0.15 });
  a.box(1.2, 0.95, 0.1, P.darkMetal, { y: 1.02, z: 0.48 });
  a.lit.box(1.0, 0.72, 0.06, APP.page, { y: 1.14, z: 0.53 });
  a.lit.box(0.6, 0.12, 0.08, APP.ink, { y: 1.55, z: 0.53 });
  a.lit.box(0.6, 0.12, 0.08, JAGAD.violet, { y: 1.3, z: 0.53 });
  a.box(1.24, 0.12, 0.5, P.steelLight, { y: 0.82, z: 0.62, rx: 0.2 });
  for (let i = 0; i < 6; i++) {
    a.box(0.1, 0.05, 0.09, P.white, { x: -0.34 + (i % 3) * 0.15, y: 0.93, z: 0.62 + Math.floor(i / 3) * 0.14, rx: 0.2 });
  }
  a.box(1.0, 0.16, 0.08, P.darkMetal, { y: 0.5, z: 0.5 });
  a.bevelBox(1.6, 0.66, 1.2, 0.06, JAGAD.deep, { y: 2.12 });
  k.sign('ATM', 1.4, 0.56, place(atm, 0, 0.62, 2.17), SIGN_STYLE);
  notes(k, place(atm, 0, 0.72, 0.53), 0.08);

  lampPost(k, { x: -2.15, y: PAD_TOP, z: 1.35 }, 2.2);
  planter(k, { x: 2.1, y: PAD_TOP, z: 3.2 }, 0.55);

  return {
    collider: 3.4,
    clues: [[3.6, 0.8, 2.6], [-0.9, mouthY - 1.9, -0.8], [0.4, 0.35, 2.95], [-3.4, 0.4, 3.0]],
    update(time: number) {
      drops.forEach((node, i) => {
        const t = (time / DROP_S + i / drops.length) % 1;
        node.position.y = mouthY + DROP - (DROP + 2.2) * t * t;
        node.rotation.y = time * 1.6 + i * 2;
        node.scale.setScalar(Math.min(1, t * 6 + 0.001));
      });
    },
  };
};

// --- Mini branch -------------------------------------------------------------

/** A folded paper dart, nose toward local +Z, `l` long. */
function paperPlane(k: Kit, l: number): void {
  const half = l * 0.4;
  const tail = -l / 2;
  const flat = { rx: Math.PI / 2 };
  for (const s of [-1, 1]) {
    // Wings rise from the crease; the panel next to it is folded over, so darker.
    const wing = k.frame({ x: s * 0.03, rz: s * 0.3 });
    wing.prism([[0, tail], [s * half, tail - l * 0.05], [s * half, tail + l * 0.07], [0, l / 2]], 0.05, P.white, flat);
    wing.lit.prism([[0, tail], [s * half, tail - l * 0.05], [s * half, tail + l * 0.07], [0, l / 2]], 0.05, PAPER, { ...flat, y: 0.04 });
    wing.lit.prism([[0, tail], [s * half * 0.36, tail - l * 0.018], [0, l / 2]], 0.05, PAPER_SHADE, { ...flat, y: 0.06 });
  }
  k.prism([[tail, 0], [l / 2, 0], [tail, -l * 0.2]], 0.08, P.stone, { ry: -Math.PI / 2 });
}

export const buildWalletBranch: Builder = (k) => {
  const info = PLACES['wallet-branch'];
  forecourt(k, 7.6, 6.4, 1.6, 0.6);
  temple(k, {
    w: 5.2,
    d: 2.7,
    z: -1.45,
    steps: 2,
    columnH: 1.5,
    columnR: 0.21,
    columns: [0.85, 2.2],
    sign: info.sign,
    signH: 0.95,
    rise: 1.15,
    coinR: 0.44,
  });

  const planeAt = { x: 0.75, y: 5.3, z: 0.3, ry: 1.0, rx: -0.12 };
  const plane = k.part(planeAt);
  paperPlane(plane, 3.5);

  // Stepped display rack: one row per kind of component, all in the same colours.
  const rack = { x: 2.35, y: PAD_TOP, z: 1.75 };
  const r = k.frame(rack);
  const colors = [JAGAD.violet, JAGAD.magenta, P.gold, P.white];
  for (let row = 0; row < 3; row++) {
    const y = 0.25 + row * 0.55;
    const z = 0.7 - row * 0.62;
    r.box(2.5, y, 0.62, P.woodPale, { z });
    r.box(2.56, 0.08, 0.66, P.wood, { y, z });
    colors.forEach((c, i) => {
      const at = { x: (i - 1.5) * 0.6, y: y + 0.08, z };
      if (row === 0) {
        r.bevelBox(0.48, 0.24, 0.4, 0.06, c, at);
        r.cyl(0.14, 0.14, 0.05, 8, P.white, { ...at, x: at.x + 0.08, y: at.y + 0.23 });
      } else if (row === 1) {
        r.cyl(0.23, 0.23, 0.34, 8, c, at);
      } else {
        r.bevelBox(0.46, 0.5, 0.36, 0.05, c, at);
        r.box(0.3, 0.1, 0.06, P.white, { ...at, y: at.y + 0.26, z: at.z + 0.17 });
      }
    });
  }

  const phoneAt = { x: -2.6, y: PAD_TOP + 0.1, z: 1.9, ry: 0.05, rx: -0.2 };
  k.bevelBox(1.3, 0.18, 0.8, 0.05, P.concreteMid, { x: phoneAt.x, y: PAD_TOP, z: phoneAt.z - 0.08 });
  phone(k, phoneAt, 2.0);
  planter(k, { x: -3.3, y: PAD_TOP, z: 0.3 }, 0.65);
  planter(k, { x: -3.2, y: PAD_TOP, z: 2.7 }, 0.6);

  return {
    collider: 2.8,
    clues: [[-1.5, 0.45, 0.45], [planeAt.x, planeAt.y, planeAt.z], [2.35, 1.3, 1.75]],
    update(time: number) {
      const n = plane.node;
      n.position.y = planeAt.y + Math.sin(time * 1.3) * 0.18;
      n.rotation.set(planeAt.rx, planeAt.ry + Math.sin(time * 0.5) * 0.12, Math.sin(time * 0.9) * 0.14, 'YXZ');
    },
  };
};

// --- Vault -------------------------------------------------------------------

const BELT_X = 2.85;
const BELT_END = 4.1;
const BELT_TOP = 0.86;
const ITEM_GAP = 0.82;
const ITEMS = 4;

export const buildWalletVault: Builder = (k) => {
  const info = PLACES['wallet-vault'];
  const front = 1.0;

  // Apron, and the earth the vault is dug into.
  const apron = k.frame({ z: 2.75 });
  apron.bevelBox(7.8, 1.3, 3.5, 0.12, P.concreteDark, { y: -1.2 });
  apron.box(7.5, 0.08, 3.2, P.concrete, { y: PAD_TOP - 0.08 });
  for (let i = 0; i < 9; i++) {
    for (const z of [1.75, 4.2]) stripe(k, 0.4, 0.2, i % 2 ? P.darkMetal : P.yellow, { x: (i - 4) * 0.4, y: PAD_TOP, z });
  }
  for (const x of [-1.8, 1.8]) lampPost(k, { x, y: PAD_TOP, z: 3.9, ry: x < 0 ? 0 : Math.PI }, 1.7);
  const turf = P.leafBright.clone().lerp(P.khaki, 0.45).multiplyScalar(1.25);
  k.frustum(8.9, 5.0, 7.1, 3.7, 2.3, turf, { y: -0.15, z: -1.4 });
  k.frustum(9.0, 5.1, 8.9, 5.0, 1.1, P.dirt, { y: -1.2, z: -1.4 });
  for (const [x, y, z, r] of [[-3.9, 1.2, -0.4, 0.45], [3.8, 1.3, -1.6, 0.5], [-3.7, 1.5, -2.4, 0.38], [3.95, 0.8, 0.1, 0.35]]) {
    k.ball(r, k.vary(P.leaf, 0.15), { x, y, z });
  }

  // Concrete core and a retaining wall that holds the earth back.
  k.box(6.6, 3.0, 4.0, P.concrete, { z: -1.1 });
  k.prism([[-4.3, 0], [4.3, 0], [4.3, 1.1], [3.45, 2.9], [-3.45, 2.9], [-4.3, 1.1]], 0.6, P.concrete, { z: front - 0.3 });
  k.box(8.7, 0.4, 0.75, P.concreteMid, { z: front - 0.25 });

  // Round door.
  const doorY = 1.5;
  const face = { y: doorY, rx: Math.PI / 2 };
  k.cyl(1.36, 1.36, 0.16, 20, P.concreteDark, { ...face, z: front - 0.02 });
  k.lit.cyl(1.24, 1.24, 0.17, 20, GLOW.gold, { ...face, z: front });
  k.cyl(1.08, 1.16, 0.34, 20, P.steelLight, { ...face, z: front });
  k.cyl(0.82, 0.86, 0.08, 20, P.steel, { ...face, z: front + 0.34 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    k.cyl(0.07, 0.07, 0.08, 6, P.darkMetal, { x: Math.cos(a) * 0.97, y: doorY + Math.sin(a) * 0.97, z: front + 0.34, rx: Math.PI / 2 });
  }
  for (const y of [doorY - 0.7, doorY + 0.4]) k.box(0.5, 0.3, 0.4, P.gunmetal, { x: -1.25, y, z: front + 0.12 });
  const wheel = k.part({ y: doorY, z: front + 0.5 });
  wheel.cyl(0.2, 0.2, 0.26, 10, P.gold, { rx: Math.PI / 2, z: -0.08 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    wheel.box(0.38, 0.12, 0.12, P.gold, { x: -Math.sin(a) * 0.56, y: Math.cos(a) * 0.56 - 0.06 * Math.cos(a), rz: a });
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    wheel.box(0.1, 0.6, 0.1, P.yellow, { rz: a });
  }

  // The bank's own columns, name and pediment on the front.
  for (const x of [-1.75, 1.75]) column(k, x, PAD_TOP, front + 0.22, 2.72, 0.25);
  k.box(7.0, 1.3, 0.8, P.stone, { y: 2.9, z: front });
  bankSign(k, info.sign, 6.8, 0.98, { y: 3.06, z: front + 0.52 });
  k.box(7.3, 0.14, 1.1, P.white, { y: 4.2, z: front });
  pedimentRoof(k, 7.1, 1.1, 0.8, { y: 4.34, z: front + 0.42 }, 0.46);

  // Roof slab with the server racks.
  k.box(6.9, 0.2, 4.0, P.concreteMid, { y: 3.0, z: -1.2 });
  const ledColors = [GLOW.screenGreen, GLOW.neonCyan, GLOW.gold];
  const blink = [k.part({}), k.part({})];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 1.5;
    const z = -1.35;
    k.bevelBox(1.24, 2.1, 1.0, 0.06, P.gunmetal, { x, y: 3.2, z });
    k.box(1.3, 0.12, 1.06, JAGAD.violet, { x, y: 5.24, z });
    k.cyl(0.32, 0.36, 0.1, 8, P.darkMetal, { x, y: 5.34, z });
    for (let row = 0; row < 5; row++) {
      const y = 3.36 + row * 0.37;
      k.box(1.04, 0.28, 0.06, P.darkMetal, { x, y, z: z + 0.5 });
      k.box(0.4, 0.06, 0.08, P.steelLight, { x: x - 0.26, y: y + 0.11, z: z + 0.5 });
      for (let j = 0; j < 3; j++) {
        blink[(i + row * 2 + j) % 2].lit.box(0.13, 0.13, 0.05, ledColors[(i + row + j) % 3], {
          x: x + 0.08 + j * 0.18,
          y: y + 0.08,
          z: z + 0.54,
        });
      }
    }
  }

  bankFlag(k, 3.2, 3.2, -0.6, 3.2);

  // Coins ride in on the left, cash rides out on the right.
  const beltLen = BELT_END - front;
  for (const s of [-1, 1]) {
    const x = s * BELT_X;
    const mid = front + beltLen / 2;
    k.box(1.15, 0.24, beltLen, P.steelLight, { x, y: BELT_TOP - 0.26, z: mid });
    k.box(0.95, 0.05, beltLen, P.darkMetal, { x, y: BELT_TOP - 0.04, z: mid });
    for (const lz of [front + 0.9, BELT_END - 0.4]) k.box(1.0, BELT_TOP - 0.3, 0.16, P.gunmetal, { x, z: lz });
    // Hatch in the wall, with its label.
    k.box(1.4, 1.35, 0.4, JAGAD.deep, { x, y: BELT_TOP - 0.2, z: front + 0.05 });
    k.lit.box(1.0, 0.72, 0.42, GLOW.window, { x, y: BELT_TOP, z: front + 0.06 });
    k.box(1.5, 0.12, 0.6, P.gold, { x, y: BELT_TOP + 1.12, z: front + 0.1 });
  }
  k.bevelBox(1.35, 0.85, 0.85, 0.06, P.wood, { x: -BELT_X, y: BELT_TOP - 0.1, z: BELT_END });
  for (const [dx, dz] of [[-0.3, -0.1], [0.28, 0.12], [0, -0.18]]) coin(k, 0.3, 0.12, { x: -BELT_X + dx, y: BELT_TOP + 0.75 + dz * 0.2, z: BELT_END + dz, rx: dz });
  k.bevelBox(1.35, 0.85, 0.85, 0.06, JAGAD.violet, { x: BELT_X, y: BELT_TOP - 0.1, z: BELT_END });
  notes(k, { x: BELT_X, y: BELT_TOP + 0.75, z: BELT_END + 0.1, ry: 0.15 });
  notes(k, { x: BELT_X, y: BELT_TOP + 0.91, z: BELT_END - 0.05, ry: -0.2 });

  const coinsIn = k.part({ x: -BELT_X, y: BELT_TOP + 0.01, z: BELT_END });
  const cashOut = k.part({ x: BELT_X, y: BELT_TOP + 0.01, z: front });
  for (let i = 0; i < ITEMS; i++) {
    coin(coinsIn, 0.36, 0.16, { z: -i * ITEM_GAP });
    notes(cashOut, { z: i * ITEM_GAP - 0.2 }, 0.22);
  }

  return {
    collider: 3.7,
    clues: [[0, doorY, 1.5], [-BELT_X, 1.0, 3.0], [0.75, 4.7, -0.85]],
    update(time: number) {
      const ride = (time * 0.5) % ITEM_GAP;
      coinsIn.node.position.z = BELT_END - ride;
      cashOut.node.position.z = front + ride;
      wheel.node.rotation.z = Math.sin(time * 0.6) * 1.6;
      blink[0].node.visible = time % 0.9 < 0.6;
      blink[1].node.visible = (time + 0.5) % 1.3 < 0.9;
    },
  };
};
