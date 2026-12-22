/**
 * landmarks.ts — buildings for the non-project sites:
 *   - AI workshop: a saw-tooth-roofed shed with the build loop as five
 *     stations along a conveyor (spec → plan → implement → verify → ship);
 *   - Résumé post office: a tiled cottage with a mailbox and a giant envelope;
 *   - Japan signpost: city arrows under a cherry tree, with a stone lantern.
 */

import * as THREE from 'three';
import type { Builder } from './types';
import { GLOW, P } from './palette';
import { bench, crate, crateStack, lampPost, octPad, place, rectPad } from './props';

// --- AI workshop -------------------------------------------------------------------

const STATIONS: ReadonlyArray<{ name: string; screen: THREE.Color; body: THREE.Color }> = [
  { name: 'SPEC', screen: GLOW.screenBlue, body: P.blue },
  { name: 'PLAN', screen: GLOW.neonCyan, body: P.teal },
  { name: 'IMPLEMENT', screen: GLOW.gold, body: P.orange },
  { name: 'VERIFY', screen: GLOW.screenGreen, body: P.olive },
  { name: 'SHIP', screen: GLOW.neonPink, body: P.plum },
];
const STATION_GAP = 1.65;
const BELT_Z = 0.1;
const BELT_Y = 0.75;
const CRATE_SPACING = 1.65;
const BELT_SPEED = 0.55;

export const buildAIWorkshop: Builder = (k) => {
  rectPad(k, 10.2, 5.6, P.concrete, 0.16);
  const floorY = 0.16;

  // --- Back wall with the loop spelled out, and a slatted pergola over the
  // stations (open, so the line reads from the top-down camera) ---------------
  k.box(9.8, 2.5, 0.24, P.steelLight, { y: floorY, z: -2.45 });
  for (let i = 0; i < 16; i++) k.box(0.12, 2.5, 0.06, P.steel, { x: -4.5 + i * 0.6, y: floorY, z: -2.31 });
  k.box(10.0, 0.18, 0.4, P.gunmetal, { y: floorY + 2.5, z: -2.45 });
  k.box(9.6, 0.62, 0.1, P.darkMetal, { y: floorY + 1.72, z: -2.29 });
  k.sign('SPEC  ›  PLAN  ›  IMPLEMENT  ›  VERIFY  ›  SHIP', 9.3, 0.54, { y: floorY + 1.76, z: -2.23 }, {
    board: '#14181f',
    ink: '#9fe7ff',
  });
  const pergolaY = floorY + 2.45;
  for (const px of [-4.7, -1.6, 1.6, 4.7]) {
    k.box(0.2, 2.45, 0.2, P.gunmetal, { x: px, y: floorY, z: -0.45 });
    k.box(0.16, 0.2, 2.2, P.gunmetal, { x: px, y: pergolaY, z: -1.4 });
  }
  k.box(9.6, 0.2, 0.2, P.gunmetal, { y: pergolaY, z: -0.45 });
  for (let i = 0; i < 13; i++) k.box(0.1, 0.12, 2.2, P.steelLight, { x: -4.5 + i * 0.75, y: pergolaY + 0.2, z: -1.4 });

  // --- Conveyor ---------------------------------------------------------------------
  const beltLen = STATION_GAP * 4 + 1.6;
  k.box(beltLen, 0.12, 0.9, P.darkMetal, { y: BELT_Y - 0.1, z: BELT_Z });
  k.box(beltLen, 0.04, 0.72, P.gunmetal, { y: BELT_Y + 0.02, z: BELT_Z });
  for (let i = 0; i < 6; i++) k.box(0.1, BELT_Y - 0.1, 0.8, P.steel, { x: -beltLen / 2 + 0.3 + i * ((beltLen - 0.6) / 5), y: floorY, z: BELT_Z });
  for (const sx of [-1, 1]) k.cyl(0.14, 0.14, 0.95, 8, P.steelLight, { x: (sx * beltLen) / 2, y: BELT_Y - 0.03, z: BELT_Z - 0.47, rx: Math.PI / 2 });

  // --- Stations behind the belt ---------------------------------------------------
  STATIONS.forEach((st, i) => {
    const x = (i - 2) * STATION_GAP;
    const z = -1.25;
    k.bevelBox(1.25, 0.95, 0.8, 0.06, st.body, { x, y: floorY, z });
    k.box(1.0, 0.62, 0.08, P.darkMetal, { x, y: floorY + 1.0, z: z - 0.1, rx: -0.25 });
    k.lit.box(0.86, 0.48, 0.04, st.screen, { x, y: floorY + 1.07, z: z - 0.04, rx: -0.25 });
    k.lit.box(1.3, 0.06, 0.06, st.screen, { x, y: floorY + 0.08, z: z + 0.42 }); // floor light
    k.sign(st.name, 1.15, 0.28, { x, y: floorY + 0.5, z: z + 0.41 }, { board: '#14181f', ink: '#f3f6ff' });
    // A coloured beacon over each station, above the pergola.
    k.cyl(0.04, 0.05, 0.6, 5, P.steel, { x: x - 0.45, y: pergolaY + 0.3, z: -0.45 });
    k.lit.ball(0.16, st.screen, { x: x - 0.45, y: pergolaY + 0.98, z: -0.45 });
  });
  // Station props: spec papers, plan pin board, verify scanner arch, ship dock.
  for (let i = 0; i < 3; i++) k.box(0.42, 0.04, 0.3, P.cream, { x: -2 * STATION_GAP + 0.25, y: floorY + 0.95 + i * 0.05, z: -1.0, ry: i * 0.2 });
  k.box(1.2, 0.8, 0.06, P.woodPale, { x: -STATION_GAP, y: 0.6, z: -2.25 });
  for (let i = 0; i < 6; i++) k.box(0.22, 0.16, 0.02, i % 2 ? P.yellow : P.cream, { x: -STATION_GAP - 0.4 + (i % 3) * 0.4, y: 0.75 + Math.floor(i / 3) * 0.3, z: -2.21 });
  for (const sz of [-0.55, 0.55]) k.box(0.12, 1.2, 0.12, P.steel, { x: STATION_GAP, y: floorY, z: BELT_Z + sz });
  k.box(0.2, 0.12, 1.25, P.steel, { x: STATION_GAP, y: floorY + 1.2, z: BELT_Z });
  k.lit.box(0.06, 0.06, 1.05, GLOW.screenGreen, { x: STATION_GAP, y: floorY + 1.12, z: BELT_Z });
  crateStack(k, { x: 2 * STATION_GAP + 1.5, y: floorY, z: 1.1, ry: 0.2 }, 0.55);

  // --- Robot arm at IMPLEMENT (centre station), working over the belt -------------
  const armBase = { x: 0.55, y: floorY + 0.95, z: -1.0 };
  k.cyl(0.26, 0.32, 0.18, 8, P.darkMetal, armBase);
  const arm = k.part({ ...armBase, y: armBase.y + 0.18 });
  arm.cyl(0.2, 0.22, 0.25, 8, P.orange);
  arm.box(0.18, 0.9, 0.18, P.orange, { y: 0.2, rx: 0.55 });
  const fore = arm.part({ y: 0.2 + Math.cos(0.55) * 0.9, z: Math.sin(0.55) * 0.9 });
  fore.ball(0.13, P.darkMetal);
  fore.box(0.14, 0.75, 0.14, P.orange, { rx: 2.0 });
  fore.box(0.24, 0.12, 0.1, P.darkMetal, { y: Math.cos(2.0) * 0.75, z: Math.sin(2.0) * 0.75 });

  // --- Crates riding the belt from SPEC to SHIP ---------------------------------------
  const crates = k.part({ x: -beltLen / 2 + 0.5, y: BELT_Y + 0.06, z: BELT_Z });
  const count = Math.floor((beltLen - 1.0) / CRATE_SPACING);
  for (let i = 0; i < count; i++) crate(crates, { x: i * CRATE_SPACING }, 0.42, P.woodPale);

  lampPost(k, { x: -4.6, y: floorY, z: 2.4, ry: -Math.PI / 2 });

  return {
    collider: 3.6,
    clues: [],
    update(time: number) {
      crates.node.position.x = -beltLen / 2 + 0.5 + ((time * BELT_SPEED) % CRATE_SPACING);
      arm.node.rotation.y = Math.sin(time * 1.1) * 0.7;
      fore.node.rotation.x = Math.sin(time * 2.2) * 0.25;
    },
  };
};

// --- Résumé post office ------------------------------------------------------------

export const buildPostOffice: Builder = (k) => {
  octPad(k, 5.0, P.stone, 0.18, P.stoneDark);
  k.box(1.4, 0.03, 2.4, P.stoneDark, { y: 0.19, z: 3.0 }); // path

  // Cottage (front faces +Z).
  const zc = -0.9;
  k.box(4.4, 0.45, 3.2, P.stoneGrey, { y: 0.15, z: zc });
  k.box(4.2, 2.1, 3.0, P.plaster, { y: 0.55, z: zc });
  for (const [px, pz] of [[-2.05, 1.45], [2.05, 1.45], [-2.05, -1.45], [2.05, -1.45]]) {
    k.box(0.18, 2.1, 0.18, P.woodDark, { x: px, y: 0.55, z: zc + pz });
  }
  k.box(4.4, 0.14, 3.2, P.woodDark, { y: 2.62, z: zc }); // wall plate
  k.prism([[-2.6, 0], [2.6, 0], [0, 1.55]], 3.8, P.roofTile, { y: 2.72, z: zc });
  k.box(0.2, 0.16, 3.9, P.redDark, { y: 4.22, z: zc }); // ridge
  k.bevelBox(0.5, 1.2, 0.5, 0.05, P.stoneGrey, { x: 1.3, y: 3.2, z: zc - 0.6 }); // chimney

  // Door with a lit transom, two lit windows, flower boxes.
  const front = zc + 1.52;
  k.box(0.9, 1.55, 0.06, P.blue, { y: 0.55, z: front });
  k.lit.box(0.8, 0.22, 0.04, GLOW.window, { y: 2.15, z: front });
  for (const sx of [-1, 1]) {
    k.box(0.95, 0.8, 0.06, P.woodDark, { x: sx * 1.35, y: 1.15, z: front });
    k.lit.box(0.8, 0.65, 0.04, GLOW.window, { x: sx * 1.35, y: 1.22, z: front + 0.03 });
    k.box(0.95, 0.18, 0.25, P.wood, { x: sx * 1.35, y: 0.98, z: front + 0.12 });
    for (let i = 0; i < 3; i++) k.ball(0.11, i % 2 ? P.sakura : P.yellow, { x: sx * 1.35 - 0.3 + i * 0.3, y: 1.2, z: front + 0.12 });
  }
  // Shop board over the door.
  k.box(2.9, 0.6, 0.1, P.woodDark, { y: 2.0, z: front + 0.08 });
  k.sign('RÉSUMÉ · POST', 2.7, 0.48, { y: 2.06, z: front + 0.14 }, { board: '#efe2c4', ink: '#7a2418' });

  // Giant envelope on a stand, leaning back toward the sky (reads from above).
  const env = k.frame({ x: -2.4, y: 0.18, z: 2.2, ry: 0.35 });
  env.box(0.12, 1.2, 0.12, P.woodDark, { x: -0.6 });
  env.box(0.12, 1.2, 0.12, P.woodDark, { x: 0.6 });
  const e = { y: 1.0, rx: -0.6 };
  env.box(1.9, 1.25, 0.08, P.cream, e);
  for (const sx of [-1, 1]) {
    env.box(1.12, 0.06, 0.04, P.stoneDark, { y: 1.0 + Math.cos(0.6) * 0.86, z: Math.sin(0.6) * 0.86 + 0.06, rx: -0.6, rz: sx * 0.62, x: sx * 0.46 });
  }
  env.cyl(0.18, 0.18, 0.05, 10, P.red, { y: 1.0 + Math.cos(0.6) * 0.5, z: Math.sin(0.6) * 0.5 + 0.08, rx: Math.PI / 2 - 0.6 });

  // Mailbox: post, rounded red box, and a flag that pops up now and then.
  const mb = { x: 2.3, y: 0.18, z: 2.4, ry: -0.3 };
  k.box(0.14, 1.0, 0.14, P.woodDark, mb);
  k.box(0.55, 0.42, 0.9, P.red, place(mb, 0, 0, 1.0));
  k.cyl(0.275, 0.275, 0.9, 8, P.red, { ...place(mb, 0, 0, 1.42), rx: Math.PI / 2, ry: mb.ry });
  const flag = k.part(place(mb, 0.3, -0.2, 1.15));
  flag.box(0.04, 0.55, 0.06, P.yellow);
  flag.box(0.04, 0.22, 0.3, P.yellow, { y: 0.35, z: 0.15 });

  // Mail cart with parcels, and a bench.
  const cart = { x: 3.2, y: 0.18, z: -1.6, ry: 1.2 };
  k.box(1.1, 0.12, 0.7, P.steel, place(cart, 0, 0, 0.3));
  for (const [wx, wz] of [[-0.4, -0.35], [0.4, -0.35], [-0.4, 0.35], [0.4, 0.35]]) {
    k.cyl(0.14, 0.14, 0.06, 8, P.darkMetal, { ...place(cart, wx, wz, 0.14), rx: Math.PI / 2, ry: cart.ry });
  }
  crate(k, place(cart, -0.2, 0, 0.42), 0.45, P.khaki);
  crate(k, place({ ...cart, ry: cart.ry + 0.4 }, 0.3, 0.05, 0.42), 0.38, P.cream);
  bench(k, { x: -3.3, y: 0.18, z: -1.5, ry: Math.PI / 2 });

  return {
    collider: 2.8,
    clues: [],
    update(time: number) {
      // Flag up for a few seconds every 8 s: "you've got mail".
      const up = time % 8 < 4.5;
      const target = up ? 0 : -Math.PI / 2;
      flag.node.rotation.z += (target - flag.node.rotation.z) * 0.12;
    },
  };
};

// --- Japan signpost ----------------------------------------------------------------

const CITIES: ReadonlyArray<[string, number, number]> = [
  // [label, height, yaw]
  ['TOKYO 東京', 4.6, 0.4],
  ['OSAKA 大阪', 3.9, -2.3],
  ['NAGOYA 名古屋', 3.2, 1.6],
  ['FUKUOKA 福岡', 2.5, -0.9],
  ['SAPPORO 札幌', 1.8, 2.8],
];
const ARROW: ReadonlyArray<readonly [number, number]> = [
  [0.1, 0],
  [2.5, 0],
  [3.05, 0.31],
  [2.5, 0.62],
  [0.1, 0.62],
];

export const buildJapanSignpost: Builder = (k) => {
  octPad(k, 5.0, P.leaf.clone().multiplyScalar(1.6), 0.14, P.dirt);
  k.cyl(1.0, 1.1, 0.08, 10, P.stone, { y: 0.14 }); // stone ring at the post

  // Post with a little gabled cap.
  k.box(0.3, 5.0, 0.3, P.woodDark, { y: 0.2 });
  k.prism([[-0.35, 0], [0.35, 0], [0, 0.3]], 0.45, P.roofSlate, { y: 5.2 });

  // City arrows (text on both faces).
  for (const [label, y, ry] of CITIES) {
    const f = k.frame({ y, ry });
    f.prism(ARROW, 0.1, k.vary(P.woodPale, 0.08), {});
    k.sign(label, 2.3, 0.54, place({ y: y + 0.04, ry }, 1.3, 0.055), { board: '#8a5a30', ink: '#fff4dc', doubleSided: true });
  }

  // Cherry tree: crooked trunk + blossom clouds, petals on the ground.
  const tree = { x: -2.6, z: -1.6 };
  k.cyl(0.18, 0.28, 2.0, 6, P.woodDark, { ...tree, y: 0.14, rz: 0.15 });
  k.cyl(0.12, 0.18, 1.4, 6, P.woodDark, { x: tree.x - 0.3, y: 2.0, z: tree.z, rz: 0.6 });
  k.cyl(0.1, 0.16, 1.2, 6, P.woodDark, { x: tree.x - 0.2, y: 2.0, z: tree.z, rz: -0.5, rx: 0.3 });
  const blossoms: Array<[number, number, number, number]> = [
    [-0.9, 3.0, 0.1, 1.1],
    [0.4, 3.1, 0.3, 1.0],
    [-0.2, 3.6, -0.3, 1.0],
    [0.3, 2.8, -0.7, 0.8],
    [-1.3, 2.6, -0.4, 0.75],
  ];
  blossoms.forEach(([bx, by, bz, r], i) =>
    k.ball(r, k.vary(i % 2 ? P.sakura : P.sakuraDeep, 0.06), { x: tree.x + bx, y: by, z: tree.z + bz }, 1),
  );
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39;
    const r = 0.8 + (i % 5) * 0.4;
    k.box(0.18, 0.02, 0.12, P.sakura, { x: tree.x + Math.cos(a) * r, y: 0.15, z: tree.z + Math.sin(a) * r, ry: a });
  }

  // Stone lantern (tōrō).
  const lantern = { x: 2.5, z: -1.5 };
  k.cyl(0.45, 0.55, 0.3, 6, P.stoneGrey, { ...lantern, y: 0.14 });
  k.cyl(0.15, 0.2, 1.0, 6, P.stoneGrey, { ...lantern, y: 0.44 });
  k.cyl(0.42, 0.32, 0.18, 6, P.stoneGrey, { ...lantern, y: 1.44 });
  k.box(0.5, 0.5, 0.5, P.stoneGrey, { ...lantern, y: 1.62 });
  k.lit.box(0.3, 0.3, 0.52, GLOW.lantern, { ...lantern, y: 1.72 });
  k.lit.box(0.52, 0.3, 0.3, GLOW.lantern, { ...lantern, y: 1.72 });
  k.cyl(0.08, 0.75, 0.42, 6, P.stoneGrey, { ...lantern, y: 2.12 });
  k.ball(0.12, P.stoneGrey, { ...lantern, y: 2.62 });

  // Bench under the tree and stepping stones to the post.
  bench(k, { x: -2.2, y: 0.14, z: 0.4, ry: Math.PI * 0.9 });
  for (let i = 0; i < 4; i++) {
    k.cyl(0.3, 0.34, 0.06, 6, k.vary(P.stone, 0.1), { x: 0.2 * (i % 2 ? 1 : -1), y: 0.14, z: 1.5 + i * 0.75, ry: i });
  }
  return { collider: 1.2, clues: [] };
};
