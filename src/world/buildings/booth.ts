/**
 * booth.ts — kikitori: a small Japanese listening booth (a yatai-like stall
 * with a tiled hip roof, a noren and paper lanterns) under the app's 耳 icon. A
 * TV on the counter plays a subtitled cartoon with the lookup card for one word,
 * a brass horn listens to it, and the horn's pipe ends in a padlocked box that
 * nothing leaves.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { At, Kit } from './kit';
import type { Builder } from './types';
import { along, nameBoard, polygon, ringPiece, roundedRect } from './boards';
import { GLOW, P } from './palette';
import { barrel, bench, place, rectPad } from './props';

const TAU = Math.PI * 2;
const PAD_Y = 0.18;
const COUNTER_Y = 1.2;
const SKIN = new THREE.Color(0xffd9b8);
const HAIR = new THREE.Color(0x3a3f8f);
const INK = new THREE.Color(0x1b1d2b);
const PAPER = new THREE.Color(0xffffff);
/** The blue of kikitori's app icon. */
const APP_BLUE = '#3b82f6';
const APP_BLUE_PAINT = new THREE.Color(APP_BLUE);

/** The app icon: a white 耳 ("ear") on a rounded blue tile, base centred at `at`. */
function appIcon(k: Kit, size: number, at: At): void {
  const f = k.frame(along(at, 0, size / 2));
  f.prism(roundedRect(size, size, size * 0.24), 0.24, APP_BLUE_PAINT.clone().multiplyScalar(0.6), { z: -0.06 });
  f.lit.prism(roundedRect(size, size, size * 0.24), 0.02, APP_BLUE_PAINT, { z: 0.07 });
  const ink = size * 0.8;
  k.sign('耳', ink, ink, along(at, 0, (size - ink) / 2, 0.09), { board: APP_BLUE, ink: '#ffffff', lit: true, frameless: true });
}

/**
 * A nineties TV leaning back, on a cartoon frame. The subtitle's last word is
 * picked out, and the lookup card for it pops out of the screen.
 */
function television(k: Kit, at: At): void {
  const f = k.frame(at);
  f.bevelBox(2.7, 1.85, 0.8, 0.09, P.gunmetal, { z: -0.35 });
  f.bevelBox(1.8, 1.3, 0.5, 0.1, P.darkMetal, { y: 0.2, z: -0.85 });
  f.box(2.5, 1.46, 0.06, P.darkMetal, { y: 0.3, z: 0.06 });
  for (const kx of [0.8, 1.1]) f.prism(polygon(8, 0.09), 0.1, P.steelLight, { x: kx, y: 0.17, z: 0.1 });
  for (let i = 0; i < 5; i++) f.box(0.05, 0.13, 0.04, P.darkMetal, { x: -1.15 + i * 0.12, y: 0.1, z: 0.07 });

  // The picture, in layers from back to front.
  const face = { x: -0.62 };
  f.lit.box(2.36, 1.34, 0.02, new THREE.Color(0x86d3f2), { y: 0.36, z: 0.1 });
  f.lit.prism([[-1.18, 0], [1.18, 0], [1.18, 0.5], [0.4, 0.7], [-0.2, 0.46], [-0.8, 0.62], [-1.18, 0.5]], 0.02, new THREE.Color(0x6fbf5c), { y: 0.36, z: 0.12 });
  f.lit.prism([[-0.4, 0], [0.4, 0], [0.26, 0.3], [-0.26, 0.3]], 0.02, P.tomato, { ...face, y: 0.7, z: 0.135 });
  f.lit.prism([[-0.42, -0.2], [0.42, -0.2], [0.46, 0.1], [0.36, 0.46], [0.16, 0.34], [0.02, 0.54], [-0.16, 0.36], [-0.38, 0.44], [-0.46, 0.08]], 0.02, HAIR, { ...face, y: 1.17, z: 0.15 });
  f.lit.prism(polygon(10, 0.31), 0.02, SKIN, { ...face, y: 1.17, z: 0.165 });
  f.lit.prism([[-0.31, 0.06], [0.31, 0.06], [0.26, 0.26], [0, 0.32], [-0.26, 0.26]], 0.02, HAIR, { ...face, y: 1.19, z: 0.18 });
  for (const sx of [-1, 1]) f.lit.box(0.075, 0.15, 0.02, INK, { x: face.x + sx * 0.13, y: 1.08, z: 0.185 });
  f.lit.box(0.13, 0.05, 0.02, P.tomato, { ...face, y: 0.96, z: 0.185 });

  // Subtitle: "listen to Japanese".
  k.sign('日本語を', 1.36, 0.38, along(at, -0.45, 0.38, 0.19), { board: '#14161f', ink: '#ffffff', lit: true, frameless: true });
  k.sign('聞く', 0.74, 0.38, along(at, 0.6, 0.38, 0.19), { board: '#ffd23f', ink: '#1b1d2b', lit: true, frameless: true });

  // Lookup card: the word, its reading, romaji and meaning.
  const card = { x: 0.98, w: 1.6, h: 1.4, y: 0.98 };
  const middle = { x: card.x, y: card.y + card.h / 2 };
  f.prism(roundedRect(card.w + 0.12, card.h + 0.12, 0.2), 0.1, APP_BLUE_PAINT, { ...middle, z: 0.28 });
  f.lit.prism(roundedRect(card.w, card.h, 0.15), 0.02, PAPER, { ...middle, z: 0.34 });
  f.lit.prism([[-0.16, 0], [0, -0.22], [0.16, 0]], 0.02, PAPER, { x: 0.6, y: card.y + 0.02, z: 0.34 });
  const line = { board: '#ffffff', lit: true, frameless: true };
  k.sign('聞く', 1.4, 0.62, along(at, card.x, card.y + 0.74, 0.35), { ...line, ink: '#1d4fb8' });
  k.sign('きく kiku', 1.5, 0.36, along(at, card.x, card.y + 0.4, 0.35), { ...line, ink: '#1b1d2b' });
  k.sign('to listen', 1.5, 0.36, along(at, card.x, card.y + 0.06, 0.35), { ...line, ink: '#1b1d2b' });

  // Rabbit ears.
  for (const sx of [-1, 1]) f.box(0.05, 0.7, 0.05, P.steelLight, { x: -0.6 + sx * 0.12, y: 1.8, z: -0.4, rz: -sx * 0.6 });
}

export const buildListeningBooth: Builder = (k) => {
  rectPad(k, 9.0, 7.0, P.stone, PAD_Y, P.stoneDark);
  for (let i = 0; i < 3; i++) {
    k.cyl(0.4, 0.44, 0.06, 6, k.vary(P.stoneGrey, 0.12), { x: 1.75 + 0.25 * (i % 2 ? 1 : -1), y: 0.16, z: 3.1 - i * 0.85, ry: i });
  }

  // --- Stall, set back so the roof never covers the counter --------------------
  const zc = -1.85;
  const wall = -0.45;
  k.box(5.8, 0.32, 3.2, P.woodDark, { y: 0.1, z: zc });
  k.box(5.2, 2.3, 2.6, P.plaster, { y: 0.4, z: zc });
  for (const px of [-2.6, -0.87, 0.87, 2.6]) k.box(0.2, 2.3, 0.2, P.woodDark, { x: px, y: 0.4, z: wall });
  k.box(5.4, 0.16, 0.24, P.woodDark, { y: 1.1, z: wall });
  for (const sx of [-1, 1]) k.box(0.08, 0.14, 2.7, P.woodDark, { x: sx * 2.63, y: 1.45, z: zc });
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.73;
    k.lit.box(1.5, 1.2, 0.04, GLOW.window, { x, y: 1.26, z: wall + 0.04 });
    k.box(0.05, 1.2, 0.04, P.woodDark, { x, y: 1.26, z: wall + 0.07 });
  }

  k.box(6.2, 0.14, 4.1, P.woodDark, { y: 2.66, z: zc + 0.05 });
  k.frustum(6.7, 4.4, 5.3, 3.1, 0.42, k.vary(P.roofSlate, 0.05), { y: 2.78, z: zc + 0.05 });
  k.frustum(5.0, 2.9, 3.0, 0.5, 1.25, P.roofSlate.clone().multiplyScalar(1.25), { y: 3.2, z: zc });
  for (let i = 0; i < 9; i++) k.box(0.1, 0.09, 2.0, P.roofSlate, { x: -1.6 + i * 0.4, y: 3.85, z: zc + 0.95, rx: 0.81 });
  k.box(3.5, 0.28, 0.44, P.darkMetal, { y: 4.4, z: zc });
  for (const sx of [-1, 1]) k.box(0.5, 0.55, 0.52, P.darkMetal, { x: sx * 1.75, y: 4.4, z: zc, rz: sx * 0.3 });

  // TV aerial behind the stall.
  const mast = { x: 3.35, y: PAD_Y, z: -2.8 };
  k.cyl(0.07, 0.09, 5.8, 5, P.steelLight, mast);
  k.box(0.07, 0.07, 1.3, P.steelLight, { ...mast, y: 5.9, ry: 0.5 });
  for (let i = 0; i < 4; i++) k.box(1.0 - i * 0.16, 0.05, 0.05, P.steelLight, place({ ...mast, y: 5.92, ry: 0.5 }, 0, -0.5 + i * 0.33));

  const eave = zc + 2.3;
  appIcon(k, 1.6, { x: -2.12, y: 2.9, z: eave + 0.02, rx: -0.15 });
  nameBoard(k, PLACES['listening-booth'].sign, 4.0, 1.35, { x: 0.98, y: 2.98, z: eave, rx: -0.15 }, { board: '#f3e4c2', ink: '#26315c' }, P.red);

  // Noren under the eave.
  k.box(5.0, 0.07, 0.07, P.woodPale, { y: 2.62, z: eave + 0.1 });
  for (let i = 0; i < 4; i++) k.box(1.14, 0.8, 0.05, k.vary(P.indigo, 0.12), { x: (i - 1.5) * 1.2, y: 1.84, z: eave + 0.1 });

  for (const sx of [-1, 1]) {
    const at = { x: sx * 3.05, y: 1.95, z: eave - 0.15 };
    k.box(0.04, 0.4, 0.04, P.darkMetal, { ...at, y: at.y + 0.4 });
    k.cyl(0.2, 0.2, 0.08, 8, P.darkMetal, { ...at, y: at.y + 0.38 });
    k.lit.ball(0.36, GLOW.lantern, { ...at, sy: 1.2 }, 1);
    k.cyl(0.2, 0.2, 0.08, 8, P.darkMetal, { ...at, y: at.y - 0.46 });
  }

  // --- Counter with the TV -------------------------------------------------------
  const cx = -0.95;
  const cz = 1.45;
  k.box(4.3, COUNTER_Y - PAD_Y, 0.8, P.wood, { x: cx, y: PAD_Y, z: cz });
  for (let i = 0; i < 6; i++) k.box(0.08, COUNTER_Y - PAD_Y - 0.1, 0.05, P.woodDark, { x: cx - 2.0 + i * 0.8, y: PAD_Y, z: cz + 0.42 });
  // 聞き取り: "listening", the word the project is named after.
  nameBoard(k, '聞き取り', 2.7, 0.66, { x: cx, y: PAD_Y + 0.16, z: cz + 0.56 }, { board: '#26315c', ink: '#fff4dc', frameless: true }, P.woodPale);
  k.box(4.6, 0.12, 1.15, P.woodPale, { x: cx, y: COUNTER_Y - 0.08, z: cz });
  const tv = { x: -1.7, y: COUNTER_Y + 0.08, z: cz + 0.2, rx: -0.2 };
  television(k, tv);
  for (let i = 0; i < 2; i++) k.cyl(0.13, 0.1, 0.22, 7, i ? P.teal : P.cream, { x: 0.35 + i * 0.36, y: COUNTER_Y + 0.04, z: cz + 0.15 + i * 0.12 });

  // --- The horn, aimed at the TV, its pipe running into the locked box ----------
  const box = { x: 3.1, y: PAD_Y + 0.25, z: 1.5 };
  k.box(1.9, 0.27, 1.4, P.stoneGrey, { ...box, y: PAD_Y });
  k.bevelBox(1.7, 1.2, 1.2, 0.08, P.olive, box);
  for (const sx of [-0.62, 0.62]) k.box(0.16, 1.24, 1.26, P.darkMetal, { ...box, x: box.x + sx, y: box.y - 0.01 });
  k.box(1.76, 0.1, 1.26, P.darkMetal, { ...box, y: box.y + 0.8 });
  const lock = { x: box.x, y: box.y + 0.28, z: box.z + 0.7 };
  k.bevelBox(0.62, 0.5, 0.2, 0.05, P.gold, lock);
  for (const sx of [-0.18, 0.18]) k.box(0.1, 0.32, 0.1, P.steelLight, { ...lock, x: lock.x + sx, y: lock.y + 0.46 });
  k.box(0.46, 0.1, 0.1, P.steelLight, { ...lock, y: lock.y + 0.74 });
  k.box(0.1, 0.22, 0.04, P.darkMetal, { ...lock, y: lock.y + 0.14, z: lock.z + 0.1 });

  const throat = { x: box.x + 0.1, y: 2.75, z: box.z - 0.2 };
  k.cyl(0.13, 0.17, throat.y - box.y - 1.1, 8, P.steel, { ...throat, y: box.y + 1.15 });
  k.ball(0.22, P.steel, throat, 1);
  const horn = k.part({ ...throat, ry: 0.1, rz: Math.PI / 2 + 0.16 });
  horn.cyl(0.32, 0.13, 0.85, 12, P.gold);
  horn.cyl(0.92, 0.32, 0.85, 12, P.gold, { y: 0.85 });
  horn.cyl(0.98, 0.98, 0.08, 12, P.woodPale, { y: 1.68 });
  horn.cyl(0.84, 0.84, 0.02, 12, P.darkMetal, { y: 1.76 });

  const sound = k.part({ x: 0.0, y: 2.0, z: cz + 0.3, rx: -0.5 });
  for (const r of [0.45, 0.78, 1.11]) sound.lit.prism(ringPiece(r - 0.12, r, TAU / 4 - 0.75, TAU / 4 + 0.75, 6), 0.05, GLOW.neonCyan);

  // --- Lot ---------------------------------------------------------------------------
  bench(k, { x: -3.2, y: PAD_Y, z: 2.85, ry: Math.PI * 0.86 });
  barrel(k, { x: -3.75, y: PAD_Y, z: 0.6 }, P.wood);
  barrel(k, { x: -3.75, y: PAD_Y, z: -0.2 }, P.wood);
  for (let i = 0; i < 7; i++) {
    const x = -3.7 + Math.cos(i * 2.4) * 0.4;
    const z = -2.4 + Math.sin(i * 2.4) * 0.5;
    const h = 2.8 + (i % 3) * 0.7;
    k.cyl(0.06, 0.08, h, 5, k.vary(P.leafBright, 0.15), { x, y: PAD_Y, z });
    for (let j = 0; j < 3; j++) k.box(0.62, 0.03, 0.16, k.vary(P.leafBright, 0.2), { x, y: h - j * 0.5, z, ry: i + j * 2.1, rz: -0.35 });
  }

  return {
    collider: 3.2,
    clues: [
      [tv.x - 0.62, tv.y + 1.15, tv.z],
      [2.0, 2.75, throat.z + 0.7],
      [box.x, box.y + 0.6, box.z + 0.7],
    ],
    update(time: number) {
      const pulse = (time * 0.7) % 1;
      sound.node.scale.setScalar(0.7 + pulse * 0.45);
      sound.node.visible = pulse < 0.85;
      horn.node.rotation.x = Math.sin(time * 1.4) * 0.05;
    },
  };
};
