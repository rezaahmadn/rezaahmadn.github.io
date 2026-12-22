/**
 * earthworks.ts — cuts and fills that turn the natural land into building land.
 *
 * Every lot becomes one level, and the ground under the roads a ribbon that climbs
 * no steeper than ROAD_GRADE. The lots come first: each takes the mean height of the
 * ground under it, and pairs too far apart in height for the road between them give
 * way. The road vertices of the lattice are then drawn toward the natural ground,
 * smoothed along the road, kept within what the lots leave them, and every pair of
 * neighbours that is too steep is pulled together until none is. The land around takes
 * up the difference over a few units and keeps its own shape on top of it, and no bank
 * is left steeper than BANK. Once the scenery has its places, levelPads() gives every
 * building in it a level floor the same way, only smaller.
 */

import { SITE_LOT_RADIUS, SPAWN_FLAT_RADIUS, WATER_LEVEL, WORLD_CELLS } from '../config';
import { CELL, SIDE, TRIANGLE_SPAN, VERTEX_X, VERTEX_Z } from './lattice';
import { smoothstep } from './noise';
import type { Point, RoadLayout } from './roads';

/** Every triangle that touches a lot, or the marker around it, has its corners on the lot's level. */
const LOT_FLAT = SITE_LOT_RADIUS + 0.4 + TRIANGLE_SPAN;
/** The same for the asphalt. */
const ROAD_FLAT = TRIANGLE_SPAN - 0.2;
const LOT_MIN_HEIGHT = WATER_LEVEL + 0.55;
const ROAD_MIN_HEIGHT = WATER_LEVEL + 0.45;
/** Rise over run along the lattice, so a road across it diagonally stays under 10 degrees too. */
const ROAD_GRADE = 0.116;
/** Rise over run between two lots that stand side by side. */
const LOT_BANK = 0.3;
const LOT_ROUNDS = 200;
/** How firmly a road holds to the natural ground against being smoothed. */
const HOLD = 0.05;
const SMOOTH_ROUNDS = 50;
const GRADE_ROUNDS = 300;
/** The land takes up a cut or a fill over about CELL / (2·√this) units. */
const SPREAD = 0.014;
const SPREAD_ROUNDS = 40;
/** A pad is level this far beyond its building, and has met the land this much further out. */
const PAD_RIM = 0.6;
const PAD_EASE = 2.2;
/** Rise over run of the steepest bank: about 40 degrees. */
const BANK = 0.85;
/** From a vertex to four of its neighbours; the other four lie the opposite way. */
const AROUND = [1, SIDE - 1, SIDE, SIDE + 1] as const;

export function levelGround(natural: Float32Array, roads: RoadLayout, lots: readonly Point[]): Float32Array {
  // --- Who shares a height ----------------------------------------------------------
  const FREE = -1;
  const spawn = lots.length;
  const owner = new Int32Array(natural.length).fill(FREE);
  const group = Array.from({ length: spawn + 1 }, (_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : find(group[i]));

  for (let v = 0; v < natural.length; v++) {
    const x = VERTEX_X[v];
    const z = VERTEX_Z[v];
    if (Math.hypot(x, z) < SPAWN_FLAT_RADIUS) owner[v] = spawn;
    lots.forEach((p, i) => {
      if (Math.hypot(x - p.x, z - p.z) >= LOT_FLAT) return;
      if (owner[v] !== FREE) group[find(i)] = find(owner[v]);
      owner[v] = i;
    });
  }
  const height: number[] = new Array(spawn + 1).fill(0);
  const share = new Array<number>(spawn + 1).fill(0);
  for (let v = 0; v < natural.length; v++) {
    if (owner[v] === FREE) continue;
    owner[v] = find(owner[v]);
    height[owner[v]] += natural[v];
    share[owner[v]]++;
  }
  for (let i = 0; i <= spawn; i++) height[i] = Math.max(height[i] / (share[i] || 1), LOT_MIN_HEIGHT);
  height[find(spawn)] = 0;

  for (let v = 0; v < natural.length; v++) {
    if (owner[v] !== FREE || roads.distance(VERTEX_X[v], VERTEX_Z[v]) >= ROAD_FLAT) continue;
    owner[v] = height.push(Math.max(natural[v], ROAD_MIN_HEIGHT)) - 1;
  }

  // --- Neighbours, and how much they may differ --------------------------------------
  const a: number[] = [];
  const b: number[] = [];
  const most: number[] = [];
  const tie = (i: number, j: number, difference: number): void => {
    if (i === FREE || j === FREE || i === j) return;
    a.push(i);
    b.push(j);
    most.push(difference);
  };
  for (let v = 0; v < natural.length; v++) {
    const col = v % SIDE;
    if (col < WORLD_CELLS) tie(owner[v], owner[v + 1], CELL * ROAD_GRADE);
    if (v + SIDE >= natural.length) continue;
    tie(owner[v], owner[v + SIDE], CELL * ROAD_GRADE);
    if (col < WORLD_CELLS) tie(owner[v], owner[v + SIDE + 1], CELL * Math.SQRT2 * ROAD_GRADE);
    if (col > 0) tie(owner[v], owner[v + SIDE - 1], CELL * Math.SQRT2 * ROAD_GRADE);
  }

  [...lots, { x: 0, z: 0 }].forEach((p, i, all) => {
    all.slice(0, i).forEach((q, j) => {
      const apart = Math.hypot(p.x - q.x, p.z - q.z) - 2 * LOT_FLAT;
      if (apart < 12) tie(find(i), find(j), Math.max(CELL * ROAD_GRADE, apart * LOT_BANK));
    });
  });

  // --- Lots no road between them would be too steep for -------------------------------
  /** Per lot: how far every vertex may lie above or below it, by the gentlest way there. */
  const leeway = height.slice(0, spawn + 1).map((_, lot) => {
    const far = new Float64Array(height.length).fill(Infinity);
    if (find(lot) !== lot) return far;
    far[lot] = 0;
    for (let round = 0, changed = true; changed; round++) {
      changed = false;
      for (let k = 0; k < a.length; k++) {
        const e = round % 2 ? a.length - 1 - k : k;
        const [i, j] = [a[e], b[e]];
        if (far[i] + most[e] < far[j]) far[j] = far[i] + most[e];
        else if (far[j] + most[e] < far[i]) far[i] = far[j] + most[e];
        else continue;
        changed = true;
      }
    }
    return far;
  });
  const fixed = find(spawn);
  for (let round = 0; round < LOT_ROUNDS; round++) {
    for (let i = 0; i <= spawn; i++) {
      for (let j = 0; j < i; j++) {
        const drop = height[i] - height[j];
        const excess = Math.abs(drop) - leeway[i][j];
        if (!(excess > 0)) continue;
        const give = Math.sign(drop) * excess;
        height[i] -= give * (i === fixed ? 0 : j === fixed ? 1 : 0.5);
        height[j] += give * (j === fixed ? 0 : i === fixed ? 1 : 0.5);
      }
    }
  }

  // --- Smooth, then make every step gentle enough -------------------------------------
  const wish = Float64Array.from(height);
  const sum = new Float64Array(height.length);
  const count = new Uint16Array(height.length);
  for (let round = 0; round < SMOOTH_ROUNDS; round++) {
    sum.fill(0);
    count.fill(0);
    for (let e = 0; e < a.length; e++) {
      sum[a[e]] += height[b[e]];
      sum[b[e]] += height[a[e]];
      count[a[e]]++;
      count[b[e]]++;
    }
    for (let i = spawn + 1; i < height.length; i++) {
      if (count[i]) height[i] = (1 - HOLD) * (sum[i] / count[i]) + HOLD * wish[i];
    }
  }
  for (let i = spawn + 1; i < height.length; i++) {
    let [low, high] = [-Infinity, Infinity];
    for (let lot = 0; lot <= spawn; lot++) {
      low = Math.max(low, height[lot] - leeway[lot][i]);
      high = Math.min(high, height[lot] + leeway[lot][i]);
    }
    height[i] = Math.min(high, Math.max(low, height[i]));
  }
  for (let round = 0; round < GRADE_ROUNDS; round++) {
    let worst = 0;
    for (let k = 0; k < a.length; k++) {
      // There and back, so a change runs the length of a road in one go.
      const e = round % 2 ? a.length - 1 - k : k;
      const i = a[e];
      const j = b[e];
      const drop = height[i] - height[j];
      const excess = Math.abs(drop) - most[e];
      if (excess <= 0 || (i <= spawn && j <= spawn)) continue;
      worst = Math.max(worst, excess);
      const give = Math.sign(drop) * excess;
      const [giveI, giveJ] = i <= spawn ? [0, 1] : j <= spawn ? [1, 0] : [0.5, 0.5];
      height[i] -= give * giveI;
      height[j] += give * giveJ;
    }
    if (worst < 0.004) break;
  }

  // --- The land around follows ----------------------------------------------------------
  const lift = new Float32Array(natural.length);
  for (let v = 0; v < natural.length; v++) if (owner[v] !== FREE) lift[v] = height[owner[v]] - natural[v];
  const follow = (v: number): void => {
    const col = v % SIDE;
    if (owner[v] !== FREE || col === 0 || col === WORLD_CELLS || v < SIDE || v + SIDE >= natural.length) return;
    lift[v] = ((lift[v - 1] + lift[v + 1] + lift[v - SIDE] + lift[v + SIDE]) / 4) * (1 - SPREAD);
  };
  for (let round = 0; round < SPREAD_ROUNDS; round += 2) {
    for (let v = 0; v < natural.length; v++) follow(v);
    for (let v = natural.length - 1; v >= 0; v--) follow(v);
  }
  // Works may fill in a bit of the lake, but never widen it.
  const ground = natural.map((h, v) => Math.max(h + lift[v], Math.min(h, WATER_LEVEL + 0.06)));
  const free = (v: number): boolean =>
    owner[v] === FREE &&
    v % SIDE > 0 &&
    v % SIDE < WORLD_CELLS &&
    v >= SIDE &&
    v < natural.length - SIDE &&
    !AROUND.some((step) => natural[v + step] < WATER_LEVEL || natural[v - step] < WATER_LEVEL);
  easeBanks(ground, free);
  return ground;
}

/** Ground that has to be level: a building stands on it. */
export interface Pad extends Point {
  radius: number;
}

/** Level `ground` under the pads, but not where roads, lots or the lake have their own height. */
export function levelPads(ground: Float32Array, pads: readonly Pad[], roads: RoadLayout, lots: readonly Point[]): void {
  /** How far a vertex may follow a pad, 0 to 1. A road's shoulder gives a little. */
  const free = (v: number): number => {
    const [x, z] = [VERTEX_X[v], VERTEX_Z[v]];
    if (ground[v] < WATER_LEVEL + 0.1 || Math.hypot(x, z) < SPAWN_FLAT_RADIUS) return 0;
    if (lots.some((p) => Math.hypot(x - p.x, z - p.z) < LOT_FLAT)) return 0;
    return smoothstep(0.4, 1.3, roads.distance(x, z));
  };
  const wanted = new Map<number, { most: number; sum: number; weight: number }>();
  for (const { x, z, radius } of pads) {
    const flat = radius + PAD_RIM;
    const under: Array<readonly [vertex: number, share: number, pull: number]> = [];
    let level = 0;
    let count = 0;
    for (let v = 0; v < ground.length; v++) {
      const d = Math.hypot(VERTEX_X[v] - x, VERTEX_Z[v] - z);
      if (d > flat + PAD_EASE) continue;
      // Between two buildings the nearer one decides.
      under.push([v, 1 - smoothstep(flat, flat + PAD_EASE, d), Math.exp(-4 * (d - radius))]);
      if (d > radius) continue;
      level += ground[v];
      count++;
    }
    if (!count) continue;
    level /= count;
    for (const [v, share, pull] of under) {
      const w = wanted.get(v) ?? { most: 0, sum: 0, weight: 0 };
      w.most = Math.max(w.most, share);
      w.sum += pull * level;
      w.weight += pull;
      wanted.set(v, w);
    }
  }
  for (const [v, { most, sum, weight }] of wanted) ground[v] += (sum / weight - ground[v]) * most * free(v);
}

/** Cut free ground that stands too steeply over its neighbours, then fill what lies too far below them. */
function easeBanks(ground: Float32Array, free: (v: number) => boolean): void {
  for (const sign of [1, -1]) {
    // One sweep down the lattice and one back carry a bank as far as it needs to go.
    for (const way of [-1, 1, -1, 1]) {
      for (let k = 0; k < ground.length; k++) {
        const v = way < 0 ? k : ground.length - 1 - k;
        if (!free(v)) continue;
        for (const step of AROUND) {
          const n = v + way * step;
          const limit = ground[n] + sign * BANK * Math.hypot(VERTEX_X[v] - VERTEX_X[n], VERTEX_Z[v] - VERTEX_Z[n]);
          if (sign * (ground[v] - limit) > 0) ground[v] = limit;
        }
      }
    }
  }
}
