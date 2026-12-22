/**
 * layout.ts — decides where every piece of scenery stands. Pure: it reads the ground,
 * the sites and the roads, and draws from its own seeded rng.
 *
 *   0. The two tanks on display get their ground beside Commander HQ (parade.ts).
 *   1. Power poles walk along the roads, street lamps stand between them.
 *   2. Kampungs: a few houses side by side facing the road, with a stall or a guard
 *      post, something parked in front, and a garden.
 *   3. Single stalls and vehicles by the roadside.
 *   4. Plants: palms on the lake's islet, a green frame outside the map's border, then
 *      clumps of one main kind with a skirt of bushes. The ground between clumps stays
 *      open.
 *
 * Everything goes through `free`, which keeps the lots, the roads, the spawn, the lake
 * and the camera's view of each project and of the border clear.
 */

import {
  CAMERA_OFFSET,
  DECO_BUSHES,
  DECO_LOT_MARGIN,
  DECO_MIN_FROM_SPAWN,
  DECO_ROAD_MARGIN,
  DECO_ROCKS,
  DECO_TREES,
  LAKE_CENTER,
  LAKE_REACH,
  POI_MAX_FROM_ORIGIN,
  SITE_LOT_RADIUS,
  WORLD_BOUND,
  WORLD_SIZE,
} from '../../config';
import type { GameContext, PoiSpot, RoadNet } from '../../types';
import { makeRng } from '../../util/rng';
import type { Pad } from '../earthworks';
import { kindOf, type KindName } from './catalog';
import { placeParade } from './parade';

export interface Prop {
  kind: KindName;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  /** Linear RGB multiplier of the kind's tinted parts. */
  tint: readonly [number, number, number];
}

export interface Layout {
  props: Prop[];
  /** Neighbouring power poles, as indices into `props`. */
  spans: Array<readonly [number, number]>;
  /** Where the ground has to be level. */
  pads: Pad[];
}

const SEED_SALT = 0x5ce7e41;
/** Below this the ground is lake or beach. */
const SHORE = -0.9;
/** Plants may stand this far out, beyond where the tank can drive. */
const EDGE = WORLD_SIZE / 2 - 1;
/** Houses, stalls and traffic keep to the built-up middle, this far out at most. */
const TOWN = POI_MAX_FROM_ORIGIN + 4;
/** Clear ground on both sides of the border's dashed line. */
const BORDER_CLEAR = 0.9;
/** Nothing roots on ground that rises more than this per unit. */
const PLANT_MAX_SLOPE = 0.6;
/** Height a prop may gain per unit it moves from a lot toward the camera. */
const SIGHT_SLOPE = CAMERA_OFFSET.y / Math.hypot(CAMERA_OFFSET.x, CAMERA_OFFSET.z);
/** Props lower than this never hide a project. */
const LOW = 1.6;
/** Where the tank stands to look at a site: this far along +x and +z of its centre. */
const VISIT = (SITE_LOT_RADIUS + 2.5) * Math.SQRT1_2;
/** How uneven the ground under a building may be before it gets its level floor. */
const BUILT_MAX_SPREAD = 1.2;
/** Radius around a tank on display that the camera has to see. */
const PARADE_VIEW = 2.6;

const POLE_GAP = 1.4;
const POLE_SPACING = 8.5;
const POLE_SPAN_MAX = 13;
const POLES = 40;
const LAMPS = 18;
const KAMPUNGS = 8;
/** Rough land leaves room for few houses beside the first ones: then more kampungs, up to twice as many. */
const MIN_HOUSES = 11;
/** Least `facing` of a kerb for a stall or a gate; below it the camera would see its back. */
const SHOWS_FRONT = -0.45;

type Rgb = readonly [number, number, number];
const linear = (hex: number): Rgb =>
  [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2) as unknown as Rgb;

const WALLS = [0xe8dfc4, 0xece9e0, 0xc9d8bf, 0xc3d5dc, 0xe9d3a8, 0xe6cdbf].map(linear);
const PAINT: Partial<Record<KindName, readonly Rgb[]>> = {
  'house-gable': WALLS,
  'house-hip': WALLS,
  'house-carport': WALLS,
  angkot: [0x4f9bc4, 0xb23a2e, 0x3f7f5c].map(linear),
  bajaj: [linear(0xd9692b)],
  becak: [0xb8352a, 0x2f7d4f, 0x2f5f9a].map(linear),
  gerobak: [0x2f62a3, 0x2f7d4f].map(linear),
  motorbike: [0xa32c26, 0x2b3f7a, 0x3a3d42].map(linear),
  bicycle: [0x2c4a3c, 0x2a2c30].map(linear),
  warung: [0x2f5fa8, 0xc9702f, 0x3f7f6a].map(linear),
  'cigarette-stall': [0x3a78b0, 0xb23a2e].map(linear),
};

/** These stand on the slope itself, tilted with it (scenery/index.ts). */
const WHEELED: ReadonlySet<KindName> = new Set<KindName>([
  'angkot', 'bajaj', 'becak', 'gerobak', 'motorbike', 'bicycle', 'heavy-tank', 'tank-destroyer',
]);
/** These get a level floor. */
const FLOORS: ReadonlySet<KindName> = new Set<KindName>(['house-gable', 'house-hip', 'house-carport', 'warung', 'cigarette-stall', 'guard-post']);
/** How far down the walls of a house reach on the low side. */
const FOUNDATION = 0.4;
/** Radius around the middle of the two parked tanks that holds both. */
const PARADE_PAD = 4.8;
const HOUSES: readonly KindName[] = ['house-gable', 'house-hip', 'house-carport'];
const BUSH_KINDS: readonly KindName[] = ['boxwood', 'boxwood', 'boxwood', 'fern', 'fern', 'croton'];

/** Set every prop on the ground as it is now. */
export function seat(ctx: GameContext, props: readonly Prop[]): void {
  const height = (x: number, z: number): number => ctx.sampleGround(x, z).height;
  for (const p of props) {
    p.y = height(p.x, p.z);
    if (WHEELED.has(p.kind)) continue;
    // On a slope the downhill side must not float.
    const r = kindOf(p.kind).room * p.scale * (FLOORS.has(p.kind) ? 1 : 0.6);
    let low = p.y;
    for (let a = 0; a < 8; a++) {
      low = Math.min(low, height(p.x + Math.cos((a * Math.PI) / 4) * r, p.z + Math.sin((a * Math.PI) / 4) * r));
    }
    p.y = Math.min(p.y, low + (HOUSES.includes(p.kind) ? FOUNDATION : 0));
  }
}

export function planScenery(
  ctx: GameContext,
  spots: readonly PoiSpot[],
  roads: RoadNet,
  field: (x: number, z: number) => boolean = () => false,
): Layout {
  const rng = makeRng(ctx.seed ^ SEED_SALT);
  const props: Prop[] = [];
  /** x, z and radius of the ground each prop needs for itself. */
  const taken: number[] = [];
  const spans: Array<readonly [number, number]> = [];
  const hasRoads = Number.isFinite(roads.distance(0, 0));

  const between = (a: number, b: number): number => a + rng() * (b - a);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  /** Bell-shaped in [-1, 1]. */
  const bell = (): number => (rng() + rng() + rng()) / 1.5 - 1;
  const height = (x: number, z: number): number => ctx.sampleGround(x, z).height;

  // --- What may stand where ---------------------------------------------------

  /** True if something that reaches `h` above the circle's ground would stand between it and the camera. */
  function hides(x: number, z: number, room: number, h: number, cx: number, cz: number, r: number): boolean {
    const along = (x - cx + z - cz) * Math.SQRT1_2;
    const across = Math.abs(x - cx - (z - cz)) * Math.SQRT1_2;
    return along > 0 && across < r + room && along < r + h / SIGHT_SLOPE;
  }

  /** True if something `h` high at (x, z) covers a piece of the border's line in the camera's view. */
  function hidesBorder(x: number, z: number, h: number): boolean {
    // In that view its top stands over the ground this much further toward -x and -z.
    const reach = (h / SIGHT_SLOPE) * Math.SQRT1_2;
    const crosses = (v: number): boolean =>
      (v > WORLD_BOUND && v - reach < WORLD_BOUND) || (v > -WORLD_BOUND && v - reach < -WORLD_BOUND);
    return crosses(x) || crosses(z);
  }

  /** Chosen before everything else, which then keeps clear of it. */
  const parade = placeParade(ctx, spots, roads, (kind, x, z) => {
    const { room, height: tall } = kindOf(kind);
    if (Math.max(Math.abs(x), Math.abs(z)) > WORLD_BOUND - room || Math.hypot(x, z) < DECO_MIN_FROM_SPAWN + room) return false;
    const top = height(x, z) + tall;
    return !spots.some(({ position: { x: sx, y: sy, z: sz } }) =>
      hides(x, z, room, top - sy, sx, sz, SITE_LOT_RADIUS * 0.85) || hides(x, z, room, top - sy, sx + VISIT, sz + VISIT, 3.2));
  });

  /** Lowest and highest ground within `r` of (x, z). */
  function footing(x: number, z: number, r: number): [number, number] {
    let low = height(x, z);
    let high = low;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const y = height(x + dx, z + dz);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    return [low, high];
  }

  function free(kind: KindName, x: number, z: number, scale: number, room = kindOf(kind).room): boolean {
    const k = kindOf(kind);
    const r = room * scale;
    const tall = !k.airy && k.height * scale > LOW;
    const h = k.height * scale;
    const out = Math.max(Math.abs(x), Math.abs(z));
    if (out > (k.sway ? EDGE : WORLD_BOUND - r)) return false;
    if (Math.abs(out - WORLD_BOUND) < BORDER_CLEAR + Math.min(r, 0.8)) return false;
    if (tall && hidesBorder(x, z, h)) return false;

    if (kind !== 'coconut' && kind !== 'banana' && field(x, z)) return false;

    const spawn = Math.hypot(x, z);
    if (spawn < DECO_MIN_FROM_SPAWN + r) return false;
    const y = height(x, z);
    if (tall && hides(x, z, r, h + y, 0, 0, DECO_MIN_FROM_SPAWN * 0.6)) return false;
    for (const s of spots) {
      const { x: sx, y: sy, z: sz } = s.position;
      if (Math.hypot(x - sx, z - sz) < SITE_LOT_RADIUS + DECO_LOT_MARGIN + r) return false;
      if (!tall) continue;
      if (hides(x, z, r * 0.6, h + y - sy, sx, sz, SITE_LOT_RADIUS * 0.85)) return false;
      if (hides(x, z, r * 0.6, h + y - sy, sx + VISIT, sz + VISIT, 3.2)) return false;
    }
    if (tall && parade.some((q) => hides(x, z, r * 0.6, h + y - height(q.x, q.z), q.x, q.z, PARADE_VIEW))) return false;
    if (roads.distance(x, z) < DECO_ROAD_MARGIN + r) return false;
    for (let i = 0; i < taken.length; i += 3) {
      const dx = x - taken[i];
      const dz = z - taken[i + 1];
      const apart = r + taken[i + 2];
      if (dx * dx + dz * dz < apart * apart) return false;
    }

    const [low, high] = footing(x, z, r);
    return low > SHORE && high - low < (k.sway ? 2 * r * PLANT_MAX_SLOPE : BUILT_MAX_SPREAD);
  }

  function foliage(): Rgb {
    const light = between(0.8, 1.15);
    const warm = between(-0.12, 0.16);
    return [light * (1 + warm), light, light * (1 - warm)];
  }

  function add(kind: KindName, x: number, z: number, yaw: number, scale = 1): number {
    const paint = PAINT[kind];
    const tint: Rgb = paint ? pick(paint) : kindOf(kind).sway ? foliage() : [1, 1, 1];
    taken.push(x, z, kindOf(kind).room * scale);
    return props.push({ kind, x, y: 0, z, yaw, scale, tint }) - 1;
  }

  // --- Roadsides ------------------------------------------------------------------

  /** A spot and the unit direction from it to the road (to the camera when there is none). */
  interface Kerb {
    x: number;
    z: number;
    fx: number;
    fz: number;
  }

  /** Unit direction toward the nearest road, or null in the middle between two. */
  function toRoad(x: number, z: number): { fx: number; fz: number } | null {
    const e = 0.3;
    const gx = roads.distance(x + e, z) - roads.distance(x - e, z);
    const gz = roads.distance(x, z + e) - roads.distance(x, z - e);
    const len = Math.hypot(gx, gz);
    return len < e ? null : { fx: -gx / len, fz: -gz / len };
  }

  /** Slide (x, z) to `gap` from the road's edge. */
  function kerb(x: number, z: number, gap: number): Kerb | null {
    if (!hasRoads) {
      const a = Math.PI / 4 + between(-0.5, 0.5);
      return { x, z, fx: Math.sin(a), fz: Math.cos(a) };
    }
    let dir: { fx: number; fz: number } | null = null;
    for (let i = 0; i < 5; i++) {
      dir = toRoad(x, z);
      if (!dir) return null;
      const off = roads.distance(x, z) - gap;
      if (Math.abs(off) < 0.002) break;
      x += dir.fx * off;
      z += dir.fz * off;
    }
    return dir && Math.abs(roads.distance(x, z) - gap) < 0.15 ? { x, z, ...dir } : null;
  }

  /** How much of its front something facing (fx, fz) shows the camera, -1 to 1. */
  const facing = (k: Kerb): number => (k.fx + k.fz) * Math.SQRT1_2;
  const yawFront = (k: Kerb): number => Math.atan2(k.fx, k.fz);
  /** Vehicles drive toward local +X: parked along the road, either way round. */
  const yawAlong = (k: Kerb): number => Math.atan2(k.fx, k.fz) + (rng() < 0.5 ? Math.PI : 0) + between(-0.1, 0.1);

  /** Best of several free kerbs for `kind`, drawn around (cx, cz). */
  function roadside(
    kind: KindName,
    gap: number,
    cx: number,
    cz: number,
    reach: number,
    score: (k: Kerb) => number,
    tries = 60,
  ): Kerb | null {
    let best: Kerb | null = null;
    let bestScore = -Infinity;
    for (let i = 0; i < tries; i++) {
      const k = kerb(cx + between(-reach, reach), cz + between(-reach, reach), gap);
      if (!k || !free(kind, k.x, k.z, 1)) continue;
      const s = score(k);
      if (s > bestScore) {
        best = k;
        bestScore = s;
      }
    }
    return best;
  }

  const nearest = (x: number, z: number, list: ReadonlyArray<{ x: number; z: number }>): number =>
    list.reduce((d, p) => Math.min(d, Math.hypot(x - p.x, z - p.z)), Infinity);

  /** Gap from the road's edge to the centre of a prop standing right beside it. */
  const beside = (kind: KindName, extra = 0.1): number => DECO_ROAD_MARGIN + kindOf(kind).room + extra;

  // --- 1. Poles and lamps -----------------------------------------------------------

  function polesAndLamps(): void {
    const line: Array<{ x: number; z: number }> = [];
    let poles = 0;

    /** Runs of poles met while following the kerb from a start; a run ends where the gap gets too wide. */
    const walk = (from: Kerb): Kerb[][] => {
      const runs: Kerb[][] = [[]];
      let at = from;
      let since = POLE_SPACING;
      for (let gone = 0; gone < 90; gone += 0.7) {
        const next = kerb(at.x - at.fz * 0.7, at.z + at.fx * 0.7, POLE_GAP);
        if (!next || Math.hypot(next.x - at.x, next.z - at.z) < 0.3) break;
        at = next;
        since += 0.7;
        if (Math.max(Math.abs(at.x), Math.abs(at.z)) > WORLD_BOUND || nearest(at.x, at.z, line) < 6) break;
        if (since < POLE_SPACING || !free('power-pole', at.x, at.z, 1, 0.3)) continue;
        if (since > POLE_SPAN_MAX) runs.push([]);
        runs[runs.length - 1].push(at);
        since = 0;
      }
      return runs;
    };

    for (let i = 0; i < 220 && poles < POLES; i++) {
      const from = kerb(between(-TOWN, TOWN), between(-TOWN, TOWN), POLE_GAP);
      if (!from || nearest(from.x, from.z, line) < 10) continue;
      for (const run of walk(from)) {
        if (run.length < 2 || poles + run.length > POLES) continue;
        poles += run.length;
        line.push(...run);
        run.forEach((p, n) => {
          const id = add('power-pole', p.x, p.z, yawFront(p));
          if (n > 0) spans.push([id - 1, id]);
        });
      }
    }

    const lamps: Kerb[] = [];
    for (let i = 0; i < LAMPS; i++) {
      const spot = roadside('street-lamp', beside('street-lamp'), 0, 0, TOWN, (k) => Math.min(20, nearest(k.x, k.z, lamps)) + facing(k), 30);
      if (!spot || nearest(spot.x, spot.z, lamps) < 10) continue;
      lamps.push(spot);
      add('street-lamp', spot.x, spot.z, yawFront(spot));
    }
  }

  // --- 2. Kampungs --------------------------------------------------------------------

  function garden(x: number, z: number): void {
    const plants: Array<readonly [KindName, number]> = [['banana', 2], ['frangipani', 1], ['croton', 2], ['boxwood', 2], ['fern', 1]];
    for (const [kind, n] of plants) {
      for (let i = 0; i < n; i++) {
        for (let t = 0; t < 10; t++) {
          const a = rng() * Math.PI * 2;
          const d = between(3.4, 5);
          const s = between(0.75, 1.05);
          if (!free(kind, x + Math.cos(a) * d, z + Math.sin(a) * d, s)) continue;
          add(kind, x + Math.cos(a) * d, z + Math.sin(a) * d, rng() * Math.PI * 2, s);
          break;
        }
      }
    }
  }

  function park(kind: KindName, cx: number, cz: number, reach: number): void {
    const spot = roadside(kind, beside(kind), cx, cz, reach, () => rng(), 24);
    if (spot) add(kind, spot.x, spot.z, yawAlong(spot));
  }

  /** Something with a front worth seeing: it turns from the road toward the camera. */
  function stand(kind: KindName, cx: number, cz: number, reach: number): void {
    const others = props.filter((p) => p.kind === kind);
    const spot = roadside(kind, beside(kind), cx, cz, reach, (k) => facing(k) + Math.min(1, nearest(k.x, k.z, others) / 25), 80);
    if (!spot || facing(spot) < SHOWS_FRONT) return;
    add(kind, spot.x, spot.z, Math.atan2(spot.fx + Math.SQRT1_2, spot.fz + Math.SQRT1_2));
  }

  function kampungs(): void {
    const centres: Kerb[] = [];
    const extras: readonly KindName[] = ['guard-post', 'warung', 'gapura', 'cigarette-stall', 'warung', 'guard-post', 'warung', 'cigarette-stall'];
    const parked: readonly KindName[] = ['bajaj', 'becak', 'motorbike', 'gerobak', 'bicycle', 'motorbike'];
    let houses = 0;
    for (let i = 0; i < KAMPUNGS || (houses < MIN_HOUSES && i < 2 * KAMPUNGS); i++) {
      const gap = beside('house-gable', 0.6);
      const centre = roadside(HOUSES[i % 3], gap, 0, 0, TOWN, (k) => Math.min(26, nearest(k.x, k.z, centres)) + 6 * facing(k), 320);
      if (!centre) continue;
      centres.push(centre);
      const homes: Kerb[] = [centre];
      add(HOUSES[i % 3], centre.x, centre.z, yawFront(centre));
      const n = 1 + Math.floor(rng() * 2.4);
      for (let j = 1; j <= n; j++) {
        const kind = HOUSES[(i + j) % 3];
        // Close to the first house, and turned the same way.
        const next = roadside(kind, gap, centre.x, centre.z, 13, (k) => 3 * facing(k) + 4 * (k.fx * centre.fx + k.fz * centre.fz) - 0.4 * nearest(k.x, k.z, homes), 150);
        if (!next) continue;
        homes.push(next);
        add(kind, next.x, next.z, yawFront(next));
      }
      houses += homes.length;
      stand(extras[i % extras.length], centre.x, centre.z, 12);
      park(parked[i % parked.length], centre.x, centre.z, 9);
      park(parked[(i + 2) % parked.length], centre.x, centre.z, 11);
      for (const h of homes) garden(h.x, h.z);
    }
  }

  // --- 3. Along the road -----------------------------------------------------------------

  function wayside(): void {
    if (!props.some((p) => p.kind === 'gapura')) stand('gapura', 0, 0, TOWN);
    for (const kind of ['warung', 'cigarette-stall', 'warung', 'guard-post'] as const) stand(kind, 0, 0, TOWN);
    const kinds: readonly KindName[] = ['angkot', 'bajaj', 'angkot', 'becak', 'angkot', 'gerobak', 'motorbike', 'bajaj', 'angkot', 'becak', 'bajaj'];
    for (const kind of kinds) {
      const others = props.filter((p) => !kindOf(p.kind).sway && kindOf(p.kind).room > 1);
      const spot = roadside(kind, beside(kind), 0, 0, TOWN, (k) => nearest(k.x, k.z, others), 40);
      if (spot) add(kind, spot.x, spot.z, yawAlong(spot));
    }
  }

  // --- 4. Plants --------------------------------------------------------------------------

  let trees = 0;
  let bushes = 0;
  let rocks = 0;

  function plant(kind: KindName, x: number, z: number, scale: number): boolean {
    if (!free(kind, x, z, scale)) return false;
    add(kind, x, z, rng() * Math.PI * 2, scale);
    return true;
  }

  function tree(kind: KindName, x: number, z: number): void {
    if (trees < DECO_TREES && plant(kind, x, z, between(0.78, 1.18))) trees++;
  }

  /** A thicket: one kind of bush, a big one with smaller ones leaning on it. */
  function thicket(x: number, z: number): void {
    const kind = pick(BUSH_KINDS);
    const n = 1 + Math.floor(rng() * 3.5);
    for (let i = 0; i < n && bushes < DECO_BUSHES; i++) {
      const a = rng() * Math.PI * 2;
      const d = i === 0 ? 0 : between(0.8, 1.3);
      if (plant(kind, x + Math.cos(a) * d, z + Math.sin(a) * d, i === 0 ? between(1, 1.4) : between(0.6, 1))) bushes++;
    }
  }

  function rock(x: number, z: number): void {
    if (rocks < DECO_ROCKS && plant('rocks', x, z, between(0.5, 1.1))) rocks++;
  }

  const TALL: readonly KindName[] = ['shade-tree', 'shade-tree', 'shade-tree', 'bamboo', 'coconut'];

  /** A belt of trees outside the border; on the camera's side it is low, so it hides nothing. */
  function frame(): void {
    // Start corner, direction along the edge, and whether that edge is on the camera's side.
    const edges = [[-1, -1, 1, 0, false], [1, -1, 0, 1, true], [1, 1, -1, 0, true], [-1, 1, 0, -1, false]] as const;
    for (const [cx, cz, dx, dz, near] of edges) {
      let kind = pick(TALL);
      for (let s = 0; s < 2 * EDGE; s += between(1.6, 3.2)) {
        if (rng() < 0.25) kind = pick(TALL);
        const inset = rng() * 2;
        const x = cx * EDGE + dx * s - (dx === 0 ? cx * inset : 0);
        const z = cz * EDGE + dz * s - (dz === 0 ? cz * inset : 0);
        if (!near && rng() < 0.75) tree(kind, x, z);
        else thicket(x, z);
      }
    }
  }

  function islet(): void {
    const top = { x: 0, z: 0, y: SHORE };
    for (let dx = -8; dx <= 8; dx++) {
      for (let dz = -8; dz <= 8; dz++) {
        const [x, z] = [LAKE_CENTER.x + dx, LAKE_CENTER.z + dz];
        if (height(x, z) > top.y) Object.assign(top, { x, z, y: height(x, z) });
      }
    }
    for (let i = 0; i < 40 && trees < 3; i++) tree('coconut', top.x + bell() * 2.5, top.z + bell() * 2.5);
    for (let i = 0; i < 4; i++) thicket(top.x + bell() * 3, top.z + bell() * 3);
  }

  function clumps(): void {
    for (let i = 0; i < 700 && trees < DECO_TREES; i++) {
      const x = between(-WORLD_BOUND, WORLD_BOUND);
      const z = between(-WORLD_BOUND, WORLD_BOUND);
      // Denser toward the edge, open in the middle.
      const out = Math.max(Math.abs(x), Math.abs(z)) / WORLD_BOUND;
      if (rng() > 0.15 + 0.85 * out * out) continue;
      const lakeside = Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z) < LAKE_REACH;
      const main: KindName = lakeside ? 'coconut' : pick(['shade-tree', 'shade-tree', 'bamboo', 'banana', 'coconut', 'frangipani']);
      const size = between(1.5, 4.2);
      const n = 2 + Math.floor(rng() * size);
      for (let j = 0; j < n; j++) tree(rng() < 0.85 ? main : 'shade-tree', x + bell() * size, z + bell() * size);
      const skirt = 1 + Math.floor(rng() * 2.5);
      for (let j = 0; j < skirt; j++) {
        const a = rng() * Math.PI * 2;
        const d = size * between(0.5, 0.95) + 0.5;
        thicket(x + Math.cos(a) * d, z + Math.sin(a) * d);
      }
      if (rng() < 0.4) {
        const a = rng() * Math.PI * 2;
        rock(x + Math.cos(a) * (size + 1), z + Math.sin(a) * (size + 1));
        rock(x + Math.cos(a + 0.5) * (size + 1.6), z + Math.sin(a + 0.5) * (size + 1.6));
      }
    }
  }

  /** A few low thickets and stones in the open, where trees would block a view. */
  function strays(): void {
    for (let i = 0; i < 55; i++) {
      const x = between(-TOWN - 6, TOWN + 6);
      const z = between(-TOWN - 6, TOWN + 6);
      if (i % 4) thicket(x, z);
      else rock(x, z);
    }
  }

  for (const { kind, x, z, yaw } of parade) add(kind, x, z, yaw);
  if (hasRoads) polesAndLamps();
  kampungs();
  wayside();
  islet();
  frame();
  strays();
  clumps();
  seat(ctx, props);
  const pads: Pad[] = props.filter((p) => FLOORS.has(p.kind)).map((p) => ({ x: p.x, z: p.z, radius: kindOf(p.kind).room * p.scale * 0.85 }));
  if (parade.length) {
    const [a, b] = parade;
    pads.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, radius: PARADE_PAD });
  }
  return { props, spans, pads };
}
