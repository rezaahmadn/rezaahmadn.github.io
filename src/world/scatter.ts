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
 *   2. Scenery — plants, houses, street furniture and vehicles around the lots and
 *      roads. scenery/layout.ts decides where, scenery/index.ts draws it and makes
 *      it react. It has its own rng, so it never moves a site.
 */

import * as THREE from 'three';
import type { GameContext, PoiSpot, RoadNet, ScatterResult } from '../types';
import { MAX_GAME_SITES, getGameSites } from '../data/sites';
import {
  POI_MAX_FROM_ORIGIN,
  POI_MIN_FROM_SPAWN,
  POI_RADIUS,
  SITE_LOT_GAP,
  SITE_LOT_RADIUS,
} from '../config';
import { createRocks } from './rocks';
import { createScenery } from './scenery';
import { planScenery } from './scenery/layout';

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

export function placeSites(ctx: GameContext): PoiSpot[] {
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

const NO_ROADS: RoadNet = { distance: () => Infinity };

/**
 * `prepareGround` runs between the two steps: it may level the lots, so it also
 * re-reads each spot's height before the scenery is placed on the new ground.
 */
export function generateWorld(
  ctx: GameContext,
  prepareGround?: (spots: readonly PoiSpot[]) => RoadNet,
): ScatterResult {
  const poiSpots = placeSites(ctx);
  const roads = prepareGround?.(poiSpots) ?? NO_ROADS;
  for (const s of poiSpots) s.position.y = ctx.sampleGround(s.position.x, s.position.z).height;
  const layout = planScenery(ctx, poiSpots, roads);
  const { objects, colliders, scenery } = createScenery(ctx, layout);
  const rocks = createRocks(ctx, layout.props.filter((p) => p.kind === 'rocks'));
  return { colliders, poiSpots, decoration: objects, scenery, rocks };
}
