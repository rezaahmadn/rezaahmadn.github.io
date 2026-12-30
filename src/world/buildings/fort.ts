/**
 * fort.ts — Benteng: the yard you defend in the game. A nuclear bomb lies on a
 * hazard pad inside a thick brick horseshoe that is open at the front. The two
 * players' tanks stand guard before it, and an enemy tank has already chewed a
 * notch in the right arm of the wall.
 */

import * as THREE from 'three';
import { PLACES } from '../../data/places';
import type { Builder } from './types';
import type { Kit, Shapes } from './kit';
import { along, nameBoard, ringPiece } from './boards';
import { P } from './palette';
import { beam, octPad } from './props';
import type { At } from './transform';

const TAU = Math.PI * 2;
const PAD = 0.18;

const EARTH = new THREE.Color(0xb8925f);
const EARTH_DARK = new THREE.Color(0x8d6b42);
const GRASS = new THREE.Color(0x6fa53c);
const BRICKS = [new THREE.Color(0xb83a20), new THREE.Color(0xd8602f), new THREE.Color(0xc64826)];
const MORTAR = new THREE.Color(0xe8d9bd);
const BLACK = new THREE.Color(0x1d1d20);
const BOMB_WHITE = new THREE.Color(0xf0ede4);
const BOMB_RED = new THREE.Color(0xe0291f);
const HAZARD = new THREE.Color(0xf5c431);
const PLAYER_1 = new THREE.Color(0xf2b016);
const PLAYER_2 = new THREE.Color(0x2478e0);
const ENEMY = new THREE.Color(0xc3c5d2);

/** Middle of the yard, off centre to leave room for the enemy on the right. */
const YARD = { x: -0.6, z: -0.6 };

/** Angles along the wall run from the right arm (+X) over the back to the left arm. */
const WALL = { inner: 2.35, rings: 3, thick: 0.38, from: -0.6, to: Math.PI + 0.6 };
const BRICK = { w: 0.72, h: 0.3, joint: 0.07 };
/** Where the enemy's shells hit. */
const NOTCH = 0.12;

/** How many courses of bricks stand at angle `a`: more further out, fewer at the ends and the notch. */
function courses(ring: number, a: number): number {
  const fromEnd = Math.min(a - WALL.from, WALL.to - a);
  return Math.min(4 + ring, 2 + Math.floor(fromEnd / 0.2), 1 + Math.floor(Math.abs(a - NOTCH) / 0.13));
}

function wall(k: Kit): void {
  for (let ring = 0; ring < WALL.rings; ring++) {
    const r = WALL.inner + (ring + 0.5) * WALL.thick;
    const n = Math.round(((WALL.to - WALL.from) * r) / BRICK.w);
    const pitch = (WALL.to - WALL.from) / n;
    for (let c = 0; c < 4 + ring; c++) {
      const stagger = (c + ring) % 2 ? 0.5 : 0;
      for (let i = 0; i < n - stagger; i++) {
        const a = WALL.from + (i + 0.5 + stagger) * pitch;
        if (c >= courses(ring, a)) continue;
        const at = { x: YARD.x + Math.cos(a) * r, y: PAD + c * BRICK.h, z: YARD.z - Math.sin(a) * r, ry: a + Math.PI / 2 };
        const w = pitch * r - BRICK.joint;
        // Set back from the faces, and into the joint only if a brick follows.
        const joint = i + 1 < n - stagger && c < courses(ring, a + pitch) ? BRICK.joint + 0.06 : 0;
        k.box(w - 0.06 + joint, BRICK.h - 0.03, WALL.thick - 0.06, MORTAR, along(at, joint / 2, 0));
        const color = BRICKS[(i * 5 + c * 3 + ring * 4 + (i >> 2)) % BRICKS.length];
        k.box(w, BRICK.h - BRICK.joint, WALL.thick - 0.02, k.vary(color, 0.1), { ...at, y: at.y + BRICK.joint });
      }
    }
  }
  // What the shells knocked out.
  const loose: Array<[number, number, number, number]> = [
    [2.95, -0.75, 0.5, 0], [3.1, -0.1, -0.7, 0], [3.2, -1.35, 1.3, 0], [2.95, 0.55, 1.0, 0], [2.75, -0.35, 0.2, 0.26], [1.45, -0.95, 0.9, 0], [1.4, 0.0, -0.3, 0],
  ];
  loose.forEach(([x, z, ry, y], i) => {
    k.box(BRICK.w * 0.8, BRICK.h * 0.8, WALL.thick * 0.85, k.vary(BRICKS[i % BRICKS.length], 0.1), { x, y: PAD + y, z, ry, rx: y ? 0.35 : 0 });
  });
}

const BOMB = { x: YARD.x, y: PAD + 1.5, z: YARD.z + 0.35, ry: -0.3 };
/** Rings along the bomb from tail to nose: length, radius at its end, colour. */
const BOMB_RINGS: ReadonlyArray<readonly [number, number, THREE.Color]> = [
  [0.6, 0.86, BOMB_WHITE], [0.12, 0.93, BLACK], [1.3, 0.9, BOMB_WHITE], [0.12, 0.93, BLACK],
  [0.42, 0.76, BOMB_RED], [0.36, 0.46, BOMB_RED], [0.18, 0.12, BOMB_RED],
];
const TAIL = -1.65;

function bomb(k: Kit): void {
  const f = k.frame(BOMB);
  let x = TAIL;
  let r = 0.42;
  for (const [length, end, color] of BOMB_RINGS) {
    const from = color === BLACK ? end : r;
    f.cyl(end, from, length, 12, color, { x, rz: -Math.PI / 2 });
    x += length;
    r = color === BLACK ? 0.9 : end;
  }
  for (let i = 0; i < 4; i++) {
    f.prism([[TAIL + 0.95, 0.55], [TAIL + 0.15, 1.42], [TAIL - 0.4, 1.42], [TAIL + 0.05, 0.2]], 0.12, BOMB_RED, { rx: (i * TAU) / 4 + 0.35 });
  }

  // Radiation disc, turned up toward the camera.
  const disc = k.frame({ ...along(BOMB, -0.28, 0), rx: -0.75 });
  disc.cyl(0.72, 0.72, 0.5, 16, HAZARD, { z: 0.5, rx: Math.PI / 2 });
  disc.cyl(0.13, 0.13, 0.04, 8, BLACK, { z: 1.0, rx: Math.PI / 2 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + TAU / 12;
    disc.prism(ringPiece(0.21, 0.6, a, a + TAU / 6, 3), 0.04, BLACK, { z: 1.02 });
  }

  // Black pad with a yellow striped edge, and two cradles on it.
  const pad = k.frame({ ...BOMB, y: PAD });
  const w = 3.7;
  const d = 2.5;
  pad.box(w, 0.14, d, BLACK);
  for (const sx of [-0.75, 0.75]) pad.box(0.3, 0.85, 1.1, BLACK, { x: sx, y: 0.1 });
  const stripes = (length: number, n: number, at: At): void => {
    const step = length / n;
    for (let i = 0; i < n; i++) {
      const x0 = -length / 2 + (i + 0.1) * step;
      pad.prism([[x0, -0.12], [x0 + step * 0.45, -0.12], [x0 + step * 0.85, 0.12], [x0 + step * 0.4, 0.12]], 0.03, HAZARD, { ...at, y: 0.14, rx: -Math.PI / 2 });
    }
  };
  for (const s of [-1, 1]) {
    stripes(w - 0.1, 8, { z: s * (d / 2 - 0.17) });
    stripes(d - 0.55, 4, { x: s * (w / 2 - 0.17), ry: Math.PI / 2 });
  }
}

const TANK_SIZE = { sx: 1.15, sy: 1.15, sz: 1.15 };

/** A small tank facing local +Z; returns its turret, on a pivot of its own. */
function tank(k: Kit, at: At, paint: THREE.Color): Kit {
  const f = k.frame(at);
  const shade = paint.clone().multiplyScalar(0.72);
  for (const sx of [-1, 1]) {
    f.prism([[-0.86, 0.16], [-0.66, 0], [0.66, 0], [0.86, 0.16], [0.86, 0.32], [0.7, 0.42], [-0.7, 0.42], [-0.86, 0.32]], 0.32, P.darkMetal, { x: sx * 0.48, ry: -Math.PI / 2 });
    f.box(0.36, 0.05, 1.6, shade, { x: sx * 0.48, y: 0.42 });
  }
  // Hull from the side, nose to the right.
  f.prism([[-0.84, 0.2], [0.62, 0.14], [0.9, 0.34], [0.42, 0.58], [-0.84, 0.58]], 0.72, paint, { ry: -Math.PI / 2 });
  const turret = k.part(along(at, 0, 0.57, 0.02));
  turret.cyl(0.32, 0.42, 0.32, 8, paint, { ry: TAU / 16 });
  turret.cyl(0.13, 0.13, 0.07, 8, P.gunmetal, { x: -0.1, y: 0.32, z: -0.08 });
  turret.box(0.26, 0.2, 0.16, P.gunmetal, { y: 0.06, z: 0.38 });
  turret.cyl(0.055, 0.07, 0.8, 6, P.gunmetal, { y: 0.16, z: 0.42, rx: Math.PI / 2 });
  turret.cyl(0.085, 0.085, 0.16, 6, P.gunmetal, { y: 0.16, z: 1.14, rx: Math.PI / 2 });
  return turret;
}

/** The players' mark on the rear deck. */
function chevrons(f: Shapes): void {
  f.box(0.7, 0.02, 0.4, BLACK, { y: 0.58, z: -0.62 });
  for (const z of [0, 0.18]) {
    f.prism([[-0.32, 0], [0, 0.13], [0.32, 0], [0.32, 0.09], [0, 0.22], [-0.32, 0.09]], 0.02, HAZARD, { y: 0.61, z: -0.45 - z, rx: -Math.PI / 2 });
  }
}

function nameSign(k: Kit): void {
  const z = -4.25;
  for (const sx of [-1, 1]) {
    beam(k, [YARD.x + sx * 2.05, PAD, z + 0.2], [YARD.x + sx * 2.05, 3.7, z - 0.59], 0.2, P.woodDark);
  }
  nameBoard(k, PLACES['brick-fort'].sign, 5.0, 1.3, { x: YARD.x, y: 2.5, z, rx: -0.22 }, { board: '#1f2a4d', ink: '#ffc928', frameless: true }, P.woodDark);
}

export const buildBrickFort: Builder = (k) => {
  octPad(k, 5.75, EARTH, PAD, EARTH_DARK);
  const grass: Array<[number, number, number]> = [[-4.2, 1.4, 0.95], [-3.5, 2.05, 0.6], [0.1, 4.4, 0.75], [4.0, 2.75, 0.8], [3.3, 3.2, 0.6], [3.7, -3.1, 1.05], [-4.0, -2.9, 0.8]];
  for (const [x, z, r] of grass) k.cyl(r * 0.94, r, 0.035, 7, k.vary(GRASS, 0.12), { x, y: PAD, z, ry: x });

  wall(k);
  bomb(k);
  nameSign(k);
  // Red over white, as on the fort in the game. Its top also carries the site's
  // floating label clear of the name board.
  const pole = { x: -4.15, z: -3.1, h: 7 };
  k.cyl(0.06, 0.08, pole.h, 6, P.steelLight, { x: pole.x, y: PAD, z: pole.z });
  k.ball(0.12, P.gold, { x: pole.x, y: PAD + pole.h + 0.05, z: pole.z });
  const flag = k.part({ x: pole.x, y: PAD + pole.h - 1.05, z: pole.z });
  flag.box(1.5, 0.48, 0.04, P.red, { x: 0.8, y: 0.48 });
  flag.box(1.5, 0.48, 0.04, P.white, { x: 0.8 });

  const first = { x: -2.55, y: PAD, z: 3.35, ry: -0.75, ...TANK_SIZE };
  const second = { x: 1.75, y: PAD, z: 3.4, ry: 0.75, ...TANK_SIZE };
  const enemy = { x: 4.2, y: PAD, z: -0.4, ry: -Math.PI / 2, ...TANK_SIZE };
  const turrets = [tank(k, first, PLAYER_1), tank(k, second, PLAYER_2), tank(k, enemy, ENEMY)];
  for (const at of [first, second]) chevrons(k.frame(at));

  return {
    collider: 3.6,
    clues: [
      [BOMB.x - 0.25, BOMB.y + 0.7, BOMB.z + 0.65],
      [4.2, PAD + 1, -0.4],
      [-2.55, PAD + 1, 3.35],
    ],
    update(time: number) {
      // The players look around; the enemy only corrects its aim at the notch.
      turrets[0].node.rotation.y = first.ry + Math.sin(time * 0.45) * 0.55;
      turrets[1].node.rotation.y = second.ry + Math.sin(time * 0.38 + 1.5) * 0.55;
      turrets[2].node.rotation.y = enemy.ry + Math.sin(time * 0.6) * 0.1;
      flag.node.rotation.y = Math.sin(time * 1.4) * 0.22;
    },
  };
};
