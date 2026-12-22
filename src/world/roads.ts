/**
 * roads.ts — the road network between the spawn point and every site.
 *
 * Roads are routed on a 2-unit grid that leaves out the lots, the lake and the
 * outer band of the map, and go round hills rather than over them. A minimum spanning tree over the sites is routed first, each
 * route preferring road that already exists, then a few extra links close loops
 * where the way round is long. The grid routes are then cut into chains between
 * junctions and relaxed into gentle curves, never leaving the clear ground.
 *
 * The same spots and seed always give the same roads.
 */

import type { RoadNet } from '../types';
import { POI_MAX_FROM_ORIGIN, SITE_LOT_RADIUS, WATER_LEVEL } from '../config';
import { NEIGHBOURS } from './lattice';
import { noise } from './noise';

export interface Point {
  x: number;
  z: number;
}

export interface RoadPath {
  /** `road` joins places; `drive` is the short link from a road to a lot. */
  kind: 'road' | 'drive';
  points: readonly Point[];
  halfWidth: number;
  /** Whether the first and last points are junctions with other roads. */
  junctions: readonly [boolean, boolean];
}

export interface RoadLayout extends RoadNet {
  paths: readonly RoadPath[];
}

export interface Lot {
  position: Point;
  yaw: number;
}

const ROAD_HALF_WIDTH = 1.6;
const DRIVE_HALF_WIDTH = 1.2;
/** Roads and drives run this far under a lot's edge, so the lot cuts them off square. */
const UNDER_LOT = 0.6;

const LOT_CLEAR = SITE_LOT_RADIUS + ROAD_HALF_WIDTH;
const GATE_MAX = LOT_CLEAR + 4.5;

const STEP = 2;
/** Far enough out to go round the outermost lots. */
const HALF = Math.floor((POI_MAX_FROM_ORIGIN + GATE_MAX) / STEP);
const SIDE = 2 * HALF + 1;
/** Nothing of a road lies further out than this. */
export const ROADS_REACH = HALF * STEP + 1.5 + ROAD_HALF_WIDTH;

const SHORE_MIN_HEIGHT = WATER_LEVEL + 0.03;
/** The road never bends further than this from the spawn point it starts at. */
const SPAWN_DRIFT = 1;

/** How much room a road centreline needs from the lots, the water and the map's rim. */
interface Room {
  lot: number;
  shore: number;
  bound: number;
}
const ROOMY: Room = { lot: LOT_CLEAR + 0.2, shore: ROAD_HALF_WIDTH + 0.8, bound: HALF * STEP + 0.5 };
/** Along the water's edge, for where a lot leaves no other way past the lake. */
const TIGHT: Room = { lot: LOT_CLEAR + 0.05, shore: ROAD_HALF_WIDTH + 0.15, bound: HALF * STEP + 1.5 };
/** Lets a lot cut into the side of the road; at 0 it takes half of it. */
const squeezed = (beyondLot: number): Room => ({ ...TIGHT, lot: SITE_LOT_RADIUS + beyondLot });
/** From the most room to the least, and what running through each costs. */
const ROOMS = [ROOMY, TIGHT, squeezed(1.2), squeezed(0.6), squeezed(0)];
const ROOM_COST = [1, 6, 20, 40, 80, Infinity];
/** A map uses this many of ROOMS, and more only while a site is left without a road. */
const USUAL_ROOMS = 2;

const TREE_ON_ROAD_COST = 0.3;
/** A loop is only worth building where it is new road. */
const LOOP_ON_ROAD_COST = 1.3;
/** Running beside a road without joining it would look like a mistake. */
const BESIDE_ROAD_COST = 2.2;
const WANDER = 1.4;
/** Ground this steep (rise over run) costs twice as much as level ground. */
const STEEP = 0.12;

const MAX_LOOPS = 3;
const LOOP_DETOUR = 2.2;
/** A loop with more of its new road than this beside another road is not built. */
const LOOP_MAX_BESIDE = 0.35;
const RELAX_ROUNDS = 45;
/** Points closer than this to a straight line are dropped from it. */
const STRAIGHT = 0.02;

const nodeX = (n: number): number => ((n % SIDE) - HALF) * STEP;
const nodeZ = (n: number): number => (Math.floor(n / SIDE) - HALF) * STEP;
const span = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const SPAWN_NODE = HALF * SIDE + HALF;

export function layRoads(
  lots: readonly Lot[],
  seed: number,
  heightAt: (x: number, z: number) => number,
): RoadLayout {
  // --- Clear ground ----------------------------------------------------------
  const lakeClose = new Uint8Array(SIDE * SIDE);
  for (let n = 0; n < lakeClose.length; n++) {
    lakeClose[n] = dry(nodeX(n), nodeZ(n), ROOMY.shore + STEP) ? 0 : 1;
  }

  function dry(x: number, z: number, reach: number): boolean {
    if (heightAt(x, z) < SHORE_MIN_HEIGHT) return false;
    for (const [dx, dz] of NEIGHBOURS) {
      const r = dx !== 0 && dz !== 0 ? reach * Math.SQRT1_2 : reach;
      if (heightAt(x + dx * r, z + dz * r) < SHORE_MIN_HEIGHT) return false;
    }
    return true;
  }

  function fits(x: number, z: number, room: Room): boolean {
    if (Math.abs(x) > room.bound || Math.abs(z) > room.bound) return false;
    for (const { position: p } of lots) {
      if ((x - p.x) ** 2 + (z - p.z) ** 2 < room.lot * room.lot) return false;
    }
    const col = Math.min(SIDE - 1, Math.max(0, Math.round(x / STEP) + HALF));
    const row = Math.min(SIDE - 1, Math.max(0, Math.round(z / STEP) + HALF));
    return !lakeClose[row * SIDE + col] || dry(x, z, room.shore);
  }

  const steepness = new Float32Array(SIDE * SIDE);
  for (let n = 0; n < steepness.length; n++) {
    const x = nodeX(n);
    const z = nodeZ(n);
    const rise = Math.hypot(heightAt(x + STEP, z) - heightAt(x - STEP, z), heightAt(x, z + STEP) - heightAt(x, z - STEP));
    steepness[n] = rise / (2 * STEP);
  }

  let rooms = USUAL_ROOMS;

  /** Index of the first of ROOMS that fits, or ROOMS.length where no road does. */
  function roomAt(x: number, z: number): number {
    for (let i = 0; i < rooms; i++) if (fits(x, z, ROOMS[i])) return i;
    return ROOMS.length;
  }

  /** Cost of running over each node; Infinity where no road fits. */
  const ground = new Float64Array(SIDE * SIDE);

  function survey(): void {
    for (let n = 0; n < ground.length; n++) {
      const x = nodeX(n);
      const z = nodeZ(n);
      ground[n] = ROOM_COST[roomAt(x, z)] * (1 + WANDER * noise(x, z, 9, seed)) * (1 + (steepness[n] / STEEP) ** 2);
    }
  }

  // --- Routing ---------------------------------------------------------------
  const links = new Map<number, Set<number>>();
  const beside = new Uint8Array(SIDE * SIDE);
  const linked = (a: number, b: number): boolean => links.get(a)?.has(b) ?? false;

  const cost = new Float64Array(SIDE * SIDE);
  const from = new Int32Array(SIDE * SIDE);

  /**
   * Fill `cost` and `from` with the cheapest way from `start` to every node, or to
   * `end` and what is nearer than it.
   */
  function explore(start: number, stepCost: (a: number, b: number, length: number) => number, end = -1): void {
    cost.fill(Infinity);
    from.fill(-1);
    cost[start] = 0;
    const done = new Uint8Array(SIDE * SIDE);
    const queue = createQueue();
    queue.push(start, 0);
    while (queue.size() > 0) {
      const a = queue.pop();
      if (done[a]) continue;
      if (a === end) return;
      done[a] = 1;
      for (const [dx, dz] of NEIGHBOURS) {
        const col = (a % SIDE) + dx;
        const b = a + dz * SIDE + dx;
        if (col < 0 || col >= SIDE || b < 0 || b >= SIDE * SIDE || done[b] || ground[b] === Infinity) continue;
        const c = cost[a] + stepCost(a, b, dx !== 0 && dz !== 0 ? Math.SQRT2 * STEP : STEP);
        if (c >= cost[b]) continue;
        cost[b] = c;
        from[b] = a;
        queue.push(b, c);
      }
    }
  }

  function link(a: number, b: number): void {
    for (const [p, q] of [[a, b], [b, a]]) {
      const set = links.get(p) ?? new Set<number>();
      set.add(q);
      links.set(p, set);
    }
  }

  function route(start: number, end: number, onRoadCost: number): number[] {
    explore(start, (a, b, length) => {
      if (linked(a, b)) return length * onRoadCost;
      // Two diagonals of one grid square would cross without a junction.
      const acrossA = Math.floor(a / SIDE) * SIDE + (b % SIDE);
      const acrossB = Math.floor(b / SIDE) * SIDE + (a % SIDE);
      if (acrossA !== a && acrossA !== b && linked(acrossA, acrossB)) return Infinity;
      return length * ground[b] * (beside[b] && !links.has(b) ? BESIDE_ROAD_COST : 1);
    }, end);
    const nodes = [end];
    while (nodes[nodes.length - 1] !== start) nodes.push(from[nodes[nodes.length - 1]]);
    return nodes;
  }

  function build(route: readonly number[]): void {
    for (let i = 1; i < route.length; i++) link(route[i - 1], route[i]);
    for (const n of route) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const col = (n % SIDE) + dx;
          const m = n + dz * SIDE + dx;
          if (col >= 0 && col < SIDE && m >= 0 && m < SIDE * SIDE) beside[m] = 1;
        }
      }
    }
  }

  // --- Gates: where each lot meets the network -------------------------------
  function findGates(): number[] {
    survey();
    explore(SPAWN_NODE, (_a, _b, length) => length);
    return lots.map(gateOf);
  }

  /** The best node for a lot among those the last `explore` reached, or -1. */
  function gateOf({ position: p, yaw }: Lot): number {
    let best = -1;
    let bestScore = Infinity;
    for (let n = 0; n < cost.length; n++) {
      if (cost[n] === Infinity) continue;
      const dx = nodeX(n) - p.x;
      const dz = nodeZ(n) - p.z;
      const d = Math.hypot(dx, dz);
      if (d > GATE_MAX) continue;
      const offFront = Math.acos(Math.min(1, Math.max(-1, (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d)));
      const score = offFront * 5 + d - LOT_CLEAR + ground[n];
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  let gates = findGates();
  while (gates.includes(-1) && rooms < ROOMS.length) {
    rooms++;
    gates = findGates();
  }
  const stops = [...new Set([SPAWN_NODE, ...gates.filter((n) => n >= 0)])];
  const at = (n: number): Point => ({ x: nodeX(n), z: nodeZ(n) });

  // --- Spanning tree, then loops ---------------------------------------------
  const joined = [stops[0]];
  const waiting = stops.slice(1);
  const tree = new Set<string>();
  while (waiting.length > 0) {
    let best = { a: 0, w: 0, d: Infinity };
    for (const a of joined) {
      waiting.forEach((n, w) => {
        const d = span(at(a), at(n));
        if (d < best.d) best = { a, w, d };
      });
    }
    const [next] = waiting.splice(best.w, 1);
    build(route(best.a, next, TREE_ON_ROAD_COST));
    tree.add(`${best.a},${next}`);
    joined.push(next);
  }

  const pairs = stops
    .flatMap((a, i) => stops.slice(i + 1).map((b) => ({ a, b, d: span(at(a), at(b)) })))
    .filter(({ a, b, d }) => d < 40 && !tree.has(`${a},${b}`) && !tree.has(`${b},${a}`))
    .sort((p, q) => p.d - q.d);
  let loops = 0;
  for (const { a, b, d } of pairs) {
    if (loops === MAX_LOOPS) break;
    explore(a, (p, q, length) => (linked(p, q) ? length : Infinity));
    if (cost[b] < d * LOOP_DETOUR) continue;
    const loop = route(a, b, LOOP_ON_ROAD_COST);
    const fresh = loop.filter((n) => !links.has(n));
    if (fresh.length === 0 || fresh.filter((n) => beside[n]).length > fresh.length * LOOP_MAX_BESIDE + 2) continue;
    build(loop);
    loops++;
  }

  // Three nodes all linked to each other are one junction, not a tiny block.
  for (const [a, next] of links) {
    for (const b of next) {
      if (a % SIDE === b % SIDE || Math.floor(a / SIDE) === Math.floor(b / SIDE)) continue;
      if ([...next].some((c) => linked(b, c))) {
        next.delete(b);
        links.get(b)?.delete(a);
      }
    }
  }

  // --- Chains between junctions, relaxed into curves -------------------------
  const isEnd = (n: number): boolean => links.get(n)?.size !== 2;
  const paths: RoadPath[] = [];
  const walked = new Set<string>();

  function walk(start: number, second: number): void {
    if (walked.has(`${start},${second}`)) return;
    const nodes = [start, second];
    while (!isEnd(nodes[nodes.length - 1]) && nodes[nodes.length - 1] !== start) {
      const here = nodes[nodes.length - 1];
      const before = nodes[nodes.length - 2];
      nodes.push([...(links.get(here) ?? [])].find((n) => n !== before) ?? before);
    }
    for (let i = 1; i < nodes.length; i++) {
      walked.add(`${nodes[i - 1]},${nodes[i]}`);
      walked.add(`${nodes[i]},${nodes[i - 1]}`);
    }
    const last = nodes[nodes.length - 1];
    const points = relax(nodes.map(at));
    if (links.get(start)?.size === 1) points.unshift(...intoLot(start));
    if (links.get(last)?.size === 1) points.push(...intoLot(last));
    paths.push({
      kind: 'road',
      points,
      halfWidth: ROAD_HALF_WIDTH,
      junctions: [(links.get(start)?.size ?? 0) > 2, (links.get(last)?.size ?? 0) > 2],
    });
  }

  /** A road that ends at a lot's gate turns in and runs up to the lot. */
  function intoLot(end: number): Point[] {
    const lot = lots[gates.indexOf(end)];
    return lot ? [underEdge(lot.position, at(end))] : [];
  }

  function underEdge(c: Point, from: Point): Point {
    const t = (SITE_LOT_RADIUS - UNDER_LOT) / span(c, from);
    return { x: c.x + (from.x - c.x) * t, z: c.z + (from.z - c.z) * t };
  }

  function relax(coarse: Point[]): Point[] {
    const points = coarse.flatMap((p, i) => {
      const q = coarse[i + 1];
      return q ? [p, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }] : [p];
    });
    const spawn = points.findIndex((p) => p.x === 0 && p.z === 0);
    for (let round = 0; round < RELAX_ROUNDS; round++) {
      for (let i = 1; i < points.length - 1; i++) {
        const x = (points[i - 1].x + points[i + 1].x) / 2;
        const z = (points[i - 1].z + points[i + 1].z) / 2;
        if (i === spawn && Math.hypot(x, z) > SPAWN_DRIFT) continue;
        const room = roomAt(x, z);
        if (room < rooms && room <= roomAt(points[i].x, points[i].z)) points[i] = { x, z };
      }
    }
    return simplify(points);
  }

  for (const [n, next] of links) if (isEnd(n)) for (const m of next) walk(n, m);
  // A closed ring has no end to start from.
  for (const [n, next] of links) for (const m of next) walk(n, m);

  function nearestOnRoads(p: Point): Point {
    let best = p;
    let bestSpan = Infinity;
    for (const { points } of paths) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const dx = points[i].x - a.x;
        const dz = points[i].z - a.z;
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        const q = { x: a.x + dx * t, z: a.z + dz * t };
        if (span(p, q) < bestSpan) {
          bestSpan = span(p, q);
          best = q;
        }
      }
    }
    return best;
  }

  // --- Drives ----------------------------------------------------------------
  lots.forEach(({ position: c }, i) => {
    if (gates[i] < 0 || links.get(gates[i])?.size === 1) return;
    const gate = at(gates[i]);
    const door = nearestOnRoads(gate);
    paths.push({
      kind: 'drive',
      points: [underEdge(c, door), door],
      halfWidth: DRIVE_HALF_WIDTH,
      junctions: [false, true],
    });
  });

  return { paths, distance: distanceTo(paths, lots) };
}

/** A binary heap of nodes, the cheapest first. */
function createQueue(): { push(node: number, cost: number): void; pop(): number; size(): number } {
  const nodes: number[] = [];
  const costs: number[] = [];
  const swap = (i: number, j: number): void => {
    [nodes[i], nodes[j]] = [nodes[j], nodes[i]];
    [costs[i], costs[j]] = [costs[j], costs[i]];
  };
  return {
    size: () => nodes.length,
    push(node, cost) {
      let i = nodes.push(node) - 1;
      costs.push(cost);
      for (let up = (i - 1) >> 1; i > 0 && costs[up] > costs[i]; i = up, up = (i - 1) >> 1) swap(i, up);
    },
    pop() {
      const top = nodes[0];
      swap(0, nodes.length - 1);
      nodes.pop();
      costs.pop();
      for (let i = 0; ; ) {
        const left = 2 * i + 1;
        if (left >= nodes.length) return top;
        const least = left + 1 < nodes.length && costs[left + 1] < costs[left] ? left + 1 : left;
        if (costs[least] >= costs[i]) return top;
        swap(i, least);
        i = least;
      }
    },
  };
}

/** Drop points that sit on the line between their neighbours. */
function simplify(points: Point[]): Point[] {
  const out = [points[0]];
  let from = 0;
  for (let to = 2; to < points.length; to++) {
    const a = points[from];
    const b = points[to];
    const length = span(a, b) || 1;
    const straight = points
      .slice(from + 1, to)
      .every((p) => Math.abs((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) / length < STRAIGHT);
    if (straight) continue;
    from = to - 1;
    out.push(points[from]);
  }
  out.push(points[points.length - 1]);
  return out;
}

/** Segments per run. */
const RUN = 6;

function distanceTo(paths: readonly RoadPath[], lots: readonly Lot[]): RoadNet['distance'] {
  // In short runs, so that most of them are out of reach by their bounds alone.
  const runs = paths.flatMap(({ points, halfWidth }) =>
    Array.from({ length: Math.ceil((points.length - 1) / RUN) }, (_, i) => ({ points: points.slice(i * RUN, (i + 1) * RUN + 1), halfWidth })),
  );
  const shapes = runs.map(({ points, halfWidth }) => {
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    const segments = new Float64Array((points.length - 1) * 5);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const dx = points[i].x - a.x;
      const dz = points[i].z - a.z;
      segments.set([a.x, a.z, dx, dz, 1 / (dx * dx + dz * dz || 1)], (i - 1) * 5);
    }
    return {
      halfWidth,
      segments,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  });

  return (x, z) => {
    let best = Infinity;
    for (const s of shapes) {
      const boxX = Math.max(s.minX - x, 0, x - s.maxX);
      const boxZ = Math.max(s.minZ - z, 0, z - s.maxZ);
      const worthIt = best + s.halfWidth;
      if (worthIt > 0 && boxX * boxX + boxZ * boxZ > worthIt * worthIt) continue;
      let nearest = Infinity;
      for (let o = 0; o < s.segments.length; o += 5) {
        const px = x - s.segments[o];
        const pz = z - s.segments[o + 1];
        const dx = s.segments[o + 2];
        const dz = s.segments[o + 3];
        const t = Math.min(1, Math.max(0, (px * dx + pz * dz) * s.segments[o + 4]));
        const ex = px - dx * t;
        const ez = pz - dz * t;
        nearest = Math.min(nearest, ex * ex + ez * ez);
      }
      best = Math.min(best, Math.sqrt(nearest) - s.halfWidth);
    }
    // The ends that run under a lot belong to the lot.
    if (best < 0) for (const { position: p } of lots) best = Math.max(best, SITE_LOT_RADIUS - Math.hypot(x - p.x, z - p.z));
    return best;
  };
}
