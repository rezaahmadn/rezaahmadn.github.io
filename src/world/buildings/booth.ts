/**
 * booth.ts — kikitori: a small Japanese-style listening booth (a yatai-like
 * stall with a tiled hip roof, indigo noren curtains and paper lanterns) with a
 * big speaker horn on a pole that slowly scans, sound rings pulsing out of it.
 */

import type { Builder } from './types';
import { GLOW, P } from './palette';
import { barrel, bench, place, rectPad } from './props';

export const buildListeningBooth: Builder = (k) => {
  rectPad(k, 8.4, 7.2, P.gravel.clone().multiplyScalar(1.5), 0.18, P.stoneGrey);

  // Stepping stones up to the counter.
  for (let i = 0; i < 4; i++) {
    k.cyl(0.36, 0.4, 0.06, 6, k.vary(P.stone, 0.12), { x: 0.3 * (i % 2 ? 1 : -1), y: 0.16, z: 3.2 - i * 0.7, ry: i });
  }

  // --- Stall body (front faces +Z) ---------------------------------------
  const z0 = -0.7;
  k.box(5.4, 0.4, 3.8, P.woodDark, { y: 0.1, z: z0 }); // raised deck
  k.box(5.6, 0.08, 4.0, P.wood, { y: 0.5, z: z0 }); // deck boards edge
  k.box(5.0, 2.3, 0.22, P.plaster, { y: 0.55, z: z0 - 1.75 }); // back wall
  for (const sx of [-1, 1]) {
    k.box(0.22, 2.3, 3.2, P.plaster, { x: sx * 2.45, y: 0.55, z: z0 - 0.2 }); // side walls
    k.box(0.14, 0.12, 3.3, P.woodDark, { x: sx * 2.58, y: 1.6, z: z0 - 0.2 }); // rail
  }
  // Timber frame: posts at the corners + a lintel across the open front.
  for (const [px, pz] of [[-2.55, 1.15], [2.55, 1.15], [-2.55, -2.55], [2.55, -2.55]]) {
    k.box(0.24, 2.4, 0.24, P.woodDark, { x: px, y: 0.5, z: pz + z0 + 0.7 });
  }
  k.box(5.4, 0.26, 0.26, P.woodDark, { y: 2.6, z: 1.15 + z0 + 0.7 });
  k.box(5.4, 0.18, 0.18, P.woodDark, { y: 1.55, z: z0 - 1.6 });

  // Counter with a pale wooden top.
  k.box(4.6, 0.95, 0.6, P.wood, { y: 0.5, z: 0.75 });
  k.box(4.9, 0.08, 0.8, P.woodPale, { y: 1.45, z: 0.75 });
  // Things on the counter: a cup row and a small radio set.
  for (let i = 0; i < 4; i++) k.cyl(0.08, 0.07, 0.16, 6, P.cream, { x: -1.6 + i * 0.35, y: 1.53, z: 0.8 });
  k.bevelBox(0.7, 0.42, 0.36, 0.05, P.gunmetal, { x: 1.4, y: 1.53, z: 0.7 });
  k.lit.box(0.3, 0.12, 0.02, GLOW.window, { x: 1.35, y: 1.72, z: 0.89 });

  // Back interior shelf of glowing jars (reads as "open for business").
  k.box(4.2, 0.08, 0.4, P.woodDark, { y: 1.75, z: z0 - 1.45 });
  for (let i = 0; i < 6; i++) k.lit.cyl(0.11, 0.11, 0.3, 6, i % 2 ? GLOW.lantern : GLOW.window, { x: -1.7 + i * 0.68, y: 1.83, z: z0 - 1.45 });

  // --- Roof: flared tiled eave + steeper upper hip + ridge with raised ends ---
  k.box(6.0, 0.14, 4.8, P.woodDark, { y: 2.72, z: z0 }); // eave plate
  k.frustum(6.6, 5.4, 5.0, 3.8, 0.42, k.vary(P.roofSlate, 0.05), { y: 2.84, z: z0 });
  k.frustum(5.0, 3.8, 2.6, 0.5, 1.25, k.vary(P.roofSlate, 0.05), { y: 3.26, z: z0 });
  k.box(3.2, 0.26, 0.42, P.darkMetal, { y: 4.45, z: z0 });
  for (const sx of [-1, 1]) {
    k.box(0.5, 0.5, 0.5, P.darkMetal, { x: sx * 1.6, y: 4.45, z: z0, rz: sx * 0.3 });
  }
  // Fascia sign: 聞き取り ("listening").
  k.box(2.6, 0.6, 0.1, P.woodDark, { y: 2.92, z: 2.0 + z0 + 0.7 });
  k.sign('聞き取り', 2.4, 0.5, { y: 2.97, z: 2.06 + z0 + 0.7 }, { board: '#efe2c4', ink: '#2a2a3a' });

  // Noren curtains: indigo split panels under the front lintel.
  for (let i = 0; i < 4; i++) {
    k.box(1.08, 0.78, 0.04, k.vary(P.indigo, 0.08), { x: -1.68 + i * 1.12, y: 1.8, z: 1.2 + z0 + 0.7 });
  }
  k.box(4.6, 0.06, 0.06, P.woodPale, { y: 2.56, z: 1.2 + z0 + 0.7 }); // curtain rod

  // Paper lanterns hanging from the eave corners.
  for (const sx of [-1, 1]) {
    const at = { x: sx * 3.0, y: 1.95, z: 1.9 + z0 + 0.7 };
    k.box(0.03, 0.75, 0.03, P.darkMetal, { ...at, y: at.y + 0.42 });
    k.cyl(0.18, 0.18, 0.08, 8, P.darkMetal, { ...at, y: at.y + 0.38 });
    k.lit.ball(0.32, GLOW.lantern, { ...at, sy: 1.25 }, 1);
    k.cyl(0.18, 0.18, 0.08, 8, P.darkMetal, { ...at, y: at.y - 0.46 });
  }

  // --- Speaker horn pole (scans slowly) --------------------------------------
  const pole = { x: 3.35, z: -2.4 };
  k.cyl(0.12, 0.16, 5.2, 6, P.steel, pole);
  k.cyl(0.4, 0.5, 0.25, 6, P.concreteDark, { ...pole, y: 0.1 });
  k.bevelBox(0.5, 0.6, 0.4, 0.06, P.gunmetal, { ...pole, y: 2.0 }); // amplifier box
  const head = k.part({ ...pole, y: 5.2 });
  head.cyl(0.18, 0.18, 0.3, 6, P.gunmetal);
  // Big horn: a flared cone pointing out of the pivot along +Z, tipped down.
  const horn = { y: 0.15, rx: Math.PI / 2 + 0.22 };
  head.cyl(0.95, 0.12, 1.7, 12, P.cream, horn);
  head.cyl(0.8, 0.8, 0.04, 12, P.darkMetal, { y: 0.15 - Math.sin(0.22) * 1.68, z: Math.cos(0.22) * 1.68, rx: horn.rx });
  // Smaller horn facing the other way.
  head.cyl(0.55, 0.1, 1.0, 10, P.white, { y: 0.4, rx: Math.PI / 2 + 0.15, ry: Math.PI * 0.85 });

  // Sound rings in front of the big horn: arcs that pulse outward.
  const rings = head.part({ y: 0.15 - Math.sin(0.22) * 2.1, z: Math.cos(0.22) * 2.1, rx: 0.22 });
  for (let r = 0; r < 2; r++) {
    const rad = 0.9 + r * 0.45;
    for (let i = 0; i < 7; i++) {
      const a = -1.0 + (i / 6) * 2.0;
      rings.lit.box(0.32, 0.06, 0.06, GLOW.neonCyan, {
        x: Math.sin(a) * rad,
        y: Math.cos(a) * rad * 0.6,
        z: r * 0.35,
        rz: -a * 0.9,
      });
    }
  }

  // --- Lot props ----------------------------------------------------------
  bench(k, { x: -1.6, y: 0.18, z: 2.45, ry: Math.PI });
  barrel(k, { x: -3.4, y: 0.18, z: 1.3 }, P.wood);
  barrel(k, { x: -3.45, y: 0.18, z: 0.5 }, P.wood);
  barrel(k, { x: -3.4, y: 1.08, z: 0.9 }, P.wood);
  // Bamboo clump in the back corner.
  for (let i = 0; i < 6; i++) {
    const at = place({ x: -3.2, z: -2.6 }, Math.cos(i * 2.4) * 0.35, Math.sin(i * 2.4) * 0.35);
    k.cyl(0.05, 0.06, 2.4 + (i % 3) * 0.5, 5, k.vary(P.leafBright, 0.15), { ...at, y: 0.18 });
  }
  // A-frame menu board by the path.
  k.box(0.7, 0.9, 0.05, P.woodDark, { x: 1.4, y: 0.18, z: 2.8, rx: -0.2 });
  k.box(0.6, 0.6, 0.02, P.darkMetal, { x: 1.4, y: 0.42, z: 2.84, rx: -0.2 });

  return {
    collider: 3.2,
    clues: [],
    update(time: number) {
      head.node.rotation.y = Math.sin(time * 0.35) * 0.9;
      const pulse = (time * 0.6) % 1; // 0 → 1 as the rings travel outward
      rings.node.scale.setScalar(0.7 + pulse * 0.7);
      rings.node.visible = pulse < 0.85;
    },
  };
};
