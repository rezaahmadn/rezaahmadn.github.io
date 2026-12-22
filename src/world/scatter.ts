/**
 * scatter.ts — §5.3 seeded procedural placement.
 *
 * generateWorld(ctx) runs once at load, entirely from ctx.rng, in a fixed order
 * so the same seed always yields the same world:
 *   1. Sites  — one per game-visible project plus each landmark (data/sites.ts),
 *               by best-candidate sampling: of several valid spots, take the one
 *               farthest from the sites already placed. That spreads any number
 *               of sites evenly, and lots never overlap: centres stay at least
 *               2·SITE_LOT_RADIUS + SITE_LOT_GAP apart (never relaxed).
 *   2. Decoration — ambience buildings (the ex-POI house/wreck assets), then
 *      trees / bushes / rocks around, and outside, every site's lot.
 *
 * Buildings and rocks register footprint colliders; trees a small trunk-sized
 * radius (stopped near the trunk, not the canopy); bushes are drive-through.
 */

import * as THREE from 'three';
import type { AssetKey, Collider, GameContext, PoiSpot, RoadNet, ScatterResult } from '../types';
import { MAX_GAME_SITES, getGameSites } from '../data/sites';
import {
  DECO_BUSHES,
  DECO_LOT_MARGIN,
  DECO_MIN_FROM_SPAWN,
  DECO_MIN_SPACING,
  DECO_ROCKS,
  DECO_TREES,
  POI_MAX_FROM_ORIGIN,
  POI_MIN_FROM_SPAWN,
  POI_RADIUS,
  SITE_LOT_GAP,
  SITE_LOT_RADIUS,
  WORLD_BOUND,
} from '../config';

// --- Local tunables (not named by config) ---------------------------------
/** Ground below this height is lake / beach — nothing is placed there (§5.3). */
const GROUND_MIN_HEIGHT = -0.9;
/** Corner offset (units) used to probe local slope via a 4-sample height spread. */
const SLOPE_PROBE = 1.5;
/** Max height spread across the 4 corners for a POI (≈ 15° over 2·SLOPE_PROBE). */
const POI_SLOPE_MAX_SPREAD = 0.8;
/**
 * Hard minimum between site centres: lots never overlap, and neither do the
 * shell hit zones (POI_RADIUS) of two neighbours.
 */
export const SITE_MIN_SPACING = Math.max(2 * SITE_LOT_RADIUS + SITE_LOT_GAP, 2 * POI_RADIUS);
/** Valid candidate spots compared per site (best-candidate sampling). */
const SITE_CANDIDATES = 30;
/** Random draws per site per round, valid or not (guarantees termination). */
const SITE_ATTEMPTS = 3000;
/** Rounds per site; each loosens only the slope limit (×1.4), never spacing. */
const SITE_ROUNDS = 4;
/** The lot's edge, probed at this fraction of its radius, must be dry land too. */
const LOT_EDGE_PROBE = 0.75;
/** Sites turn their front (+Z) toward the fixed camera (from +x/+z), ± jitter. */
const SITE_FACING = Math.PI / 4;
const SITE_FACING_JITTER = 0.4;
/** Attempts per decoration instance before it is skipped. */
const DECO_ATTEMPTS = 150;

/** Target heights (units) that decoration clones are normalized to before jitter. */
const TREE_HEIGHT = 4;
const BUSH_HEIGHT = 1.2;
const ROCK_HEIGHT = 1.4;
/** Ambience buildings (ex-POI assets) normalize by LARGEST dimension — the
 *  low-poly-house is wide and flat, so height-normalizing would inflate it. */
const HOUSE_MAX_DIM = 7;
const WRECK_MAX_DIM = 6.5;
/** A box normalised to max dimension D reaches at most ≈ D·√2/2 from its centre. */
const HALF_DIAGONAL = Math.SQRT1_2;
const DECO_HOUSES = 4;
const DECO_WRECKS = 3;
/** Buildings need breathing room from every other placed item. */
const BUILDING_SPACING = 12;
/** Uniform per-instance scale jitter: ±15%. */
const SCALE_JITTER = 0.15;

/**
 * Trunk-sized collider radius for trees. Deliberately small (a trunk, not the
 * canopy) so the tank is stopped near the trunk rather than out at the leaves.
 */
const TREE_TRUNK_RADIUS = 0.7;

const TREE_KEYS: AssetKey[] = ['low-poly-tree', 'lowpoly-oak-tree'];

interface Placed {
  x: number;
  z: number;
  /** Radius later candidates must stay outside of (buildings > shrubs). */
  keepOut: number;
}

function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

/** 4-corner height spread around (x,z); large spread ⇒ steep ⇒ reject. */
function slopeSpread(ctx: GameContext, x: number, z: number): number {
  const d = SLOPE_PROBE;
  const h0 = ctx.sampleGround(x - d, z - d).height;
  const h1 = ctx.sampleGround(x + d, z - d).height;
  const h2 = ctx.sampleGround(x - d, z + d).height;
  const h3 = ctx.sampleGround(x + d, z + d).height;
  const min = Math.min(h0, h1, h2, h3);
  const max = Math.max(h0, h1, h2, h3);
  return max - min;
}

/**
 * Normalize a clone to `target` (its height, or its largest dimension when
 * `byMaxDim` — right for wide/flat assets like the house), apply yaw + jitter,
 * and seat its base on the ground. Returns the xz footprint radius.
 */
function seat(
  obj: THREE.Object3D,
  x: number,
  z: number,
  groundHeight: number,
  yaw: number,
  target: number,
  jitter: number,
  byMaxDim = false,
): number {
  obj.rotation.y = yaw;
  obj.scale.setScalar(1);
  obj.position.set(0, 0, 0);
  obj.updateMatrixWorld(true);

  const box0 = new THREE.Box3().setFromObject(obj);
  const size0 = box0.getSize(new THREE.Vector3());
  const natural = (byMaxDim ? Math.max(size0.x, size0.y, size0.z) : size0.y) || 1;
  const s = (target / natural) * jitter;
  obj.scale.setScalar(s);
  obj.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(obj);
  obj.position.set(x, groundHeight - box.min.y, z);

  const sx = box.max.x - box.min.x;
  const sz = box.max.z - box.min.z;
  return Math.max(sx, sz) / 2;
}

/** True if (x, z) is dry and flat enough for a site, lot edge included. */
function siteGroundOk(ctx: GameContext, x: number, z: number, slopeMax: number): number | null {
  // Capture the height now: sampleGround returns a reused scratch.
  const groundHeight = ctx.sampleGround(x, z).height;
  if (groundHeight <= GROUND_MIN_HEIGHT) return null;
  const r = SITE_LOT_RADIUS * LOT_EDGE_PROBE;
  for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    if (ctx.sampleGround(x + dx, z + dz).height <= GROUND_MIN_HEIGHT) return null;
  }
  if (slopeSpread(ctx, x, z) > slopeMax) return null;
  return groundHeight;
}

function placeSites(ctx: GameContext): PoiSpot[] {
  const sites = getGameSites();
  if (sites.length > MAX_GAME_SITES) {
    console.warn(
      `[scatter] ${sites.length} sites exceeds the ${MAX_GAME_SITES} the 100×100 terrain fits readably; consider a larger terrain export.`,
    );
  }

  const spots: PoiSpot[] = [];
  const minSpacing2 = SITE_MIN_SPACING * SITE_MIN_SPACING;
  const spawn2 = POI_MIN_FROM_SPAWN * POI_MIN_FROM_SPAWN;

  for (const site of sites) {
    let best: { x: number; z: number; h: number; score: number } | null = null;
    let slopeMax = POI_SLOPE_MAX_SPREAD;

    for (let round = 0; round < SITE_ROUNDS && !best; round++, slopeMax *= 1.4) {
      let valid = 0;
      for (let attempt = 0; attempt < SITE_ATTEMPTS && valid < SITE_CANDIDATES; attempt++) {
        const x = (ctx.rng() * 2 - 1) * POI_MAX_FROM_ORIGIN;
        const z = (ctx.rng() * 2 - 1) * POI_MAX_FROM_ORIGIN;
        if (dist2(x, z, 0, 0) < spawn2) continue;

        // Distance to the nearest placed site: the candidate's score.
        let nearest2 = Infinity;
        for (const s of spots) nearest2 = Math.min(nearest2, dist2(x, z, s.position.x, s.position.z));
        if (nearest2 < minSpacing2) continue;

        const h = siteGroundOk(ctx, x, z, slopeMax);
        if (h === null) continue;

        valid++;
        if (!best || nearest2 > best.score) best = { x, z, h, score: nearest2 };
      }
    }

    if (!best) {
      console.warn(`[scatter] could not place site "${site.id}" without crowding; skipping.`);
      continue;
    }
    const yaw = SITE_FACING + (ctx.rng() * 2 - 1) * SITE_FACING_JITTER;
    spots.push({ site, position: new THREE.Vector3(best.x, best.h, best.z), yaw });
  }

  return spots;
}

function scatterDecoration(
  ctx: GameContext,
  spots: PoiSpot[],
  _roads: RoadNet,
): { decoration: THREE.Object3D[]; colliders: Collider[] } {
  const decoration: THREE.Object3D[] = [];
  const decoColliders: Collider[] = [];
  const placed: Placed[] = [];

  // Kinds place in order; buildings go FIRST so later greenery nestles around
  // them (each placed item's keepOut stops trees spawning inside walls).
  const kinds: Array<{
    count: number;
    size: number;
    byMaxDim?: boolean;
    /** footprint: solid at seat() radius · trunk: small fixed radius · none */
    collider: 'footprint' | 'trunk' | 'none';
    /** Min distance this kind demands from everything already placed. */
    spacing?: number;
    pick: () => AssetKey;
  }> = [
    {
      count: DECO_HOUSES,
      size: HOUSE_MAX_DIM,
      byMaxDim: true,
      collider: 'footprint',
      spacing: BUILDING_SPACING,
      pick: () => 'low-poly-house',
    },
    {
      count: DECO_WRECKS,
      size: WRECK_MAX_DIM,
      byMaxDim: true,
      collider: 'footprint',
      spacing: BUILDING_SPACING,
      pick: () => 'wrecked-building',
    },
    {
      count: DECO_TREES,
      size: TREE_HEIGHT,
      collider: 'trunk',
      pick: () => (ctx.rng() < 0.5 ? TREE_KEYS[0] : TREE_KEYS[1]),
    },
    { count: DECO_BUSHES, size: BUSH_HEIGHT, collider: 'none', pick: () => 'low-poly-bush' },
    { count: DECO_ROCKS, size: ROCK_HEIGHT, collider: 'footprint', pick: () => 'low-poly-rocks' },
  ];

  const spawnMin2 = DECO_MIN_FROM_SPAWN * DECO_MIN_FROM_SPAWN;

  for (const kind of kinds) {
    const kindGap = kind.spacing ?? DECO_MIN_SPACING;
    // Stay outside every site's lot; ambience buildings also keep their own
    // half-diagonal clear of it, so walls never cut into a lot.
    const ownRadius = kind.byMaxDim ? kind.size * HALF_DIAGONAL * (1 + SCALE_JITTER) : 0;
    const lotMin = SITE_LOT_RADIUS + DECO_LOT_MARGIN + ownRadius;
    const lotMin2 = lotMin * lotMin;
    for (let i = 0; i < kind.count; i++) {
      for (let attempt = 0; attempt < DECO_ATTEMPTS; attempt++) {
        const x = (ctx.rng() * 2 - 1) * WORLD_BOUND;
        const z = (ctx.rng() * 2 - 1) * WORLD_BOUND;

        if (dist2(x, z, 0, 0) < spawnMin2) continue;

        const ground = ctx.sampleGround(x, z);
        if (ground.height <= GROUND_MIN_HEIGHT) continue;

        // Keep every site's lot (and sightlines to it) clear.
        let ok = true;
        for (const s of spots) {
          if (dist2(x, z, s.position.x, s.position.z) < lotMin2) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;

        // Respect both this kind's demanded gap and each placed item's keepOut.
        for (const p of placed) {
          const need = Math.max(kindGap, p.keepOut);
          if (dist2(x, z, p.x, p.z) < need * need) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;

        const yaw = ctx.rng() * Math.PI * 2;
        const jitter = 1 + (ctx.rng() * 2 - 1) * SCALE_JITTER;
        const obj = ctx.assets.clone(kind.pick());
        const radius = seat(obj, x, z, ground.height, yaw, kind.size, jitter, kind.byMaxDim);

        // Now that its real size is known, make sure its solid part (and a
        // building's walls) stays out of every lot; otherwise try elsewhere.
        const solid = kind.collider === 'footprint' ? radius : kind.collider === 'trunk' ? TREE_TRUNK_RADIUS : 0;
        const clear = SITE_LOT_RADIUS + DECO_LOT_MARGIN + solid;
        if (spots.some((s) => dist2(x, z, s.position.x, s.position.z) < clear * clear)) continue;

        // Everything casts (the sun's shadow box only covers the view, so this
        // costs one shadow draw per nearby object) and takes building shadows.
        obj.traverse((o) => {
          o.castShadow = true;
          o.receiveShadow = true;
        });
        ctx.scene.add(obj);
        decoration.push(obj);
        placed.push({
          x,
          z,
          // Buildings fence off their walls (+1 margin); small stuff just its spot.
          keepOut: kind.collider === 'footprint' && kind.byMaxDim ? radius + 1 : DECO_MIN_SPACING,
        });

        if (kind.collider === 'footprint') {
          const collider: Collider = { x, z, radius };
          decoColliders.push(collider);
          ctx.colliders.push(collider);
        } else if (kind.collider === 'trunk') {
          // Trees block the tank near the trunk — small fixed radius, not the
          // wide canopy footprint that seat() returns in `radius`.
          const collider: Collider = { x, z, radius: TREE_TRUNK_RADIUS };
          decoColliders.push(collider);
          ctx.colliders.push(collider);
        }

        break;
      }
    }
  }

  return { decoration, colliders: decoColliders };
}

const NO_ROADS: RoadNet = { distance: () => Infinity };

/**
 * `prepareGround` runs between the two steps: it may level the lots, so it also
 * re-reads each spot's height before decoration is seated on the new ground.
 */
export function generateWorld(
  ctx: GameContext,
  prepareGround?: (spots: readonly PoiSpot[]) => RoadNet,
): ScatterResult {
  const poiSpots = placeSites(ctx);
  const roads = prepareGround?.(poiSpots) ?? NO_ROADS;
  for (const s of poiSpots) s.position.y = ctx.sampleGround(s.position.x, s.position.z).height;
  const { decoration, colliders } = scatterDecoration(ctx, poiSpots, roads);
  return { colliders, poiSpots, decoration, scenery: { update() {}, hitTest: () => false } };
}
