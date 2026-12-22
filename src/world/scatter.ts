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
import type { Pad } from './earthworks';
import { planScenery, seat } from './scenery/layout';

// --- Local tunables (not named by config) ---------------------------------
/** Ground below this height is lake / beach — nothing is placed there (§5.3). */
const GROUND_MIN_HEIGHT = -0.8;
/** Most the natural ground may differ around a lot's edge: beyond it the banks get too high. */
const LOT_MAX_SPREAD = 2.4;
/** The lake keeps this far from a lot's centre, so there is room for a bank and a beach. */
const LOT_SHORE = SITE_LOT_RADIUS + 3;
const LOT_PROBES = 8;
/**
 * Hard minimum between site centres: lots never overlap, and neither do the
 * shell hit zones (POI_RADIUS) of two neighbours.
 */
export const SITE_MIN_SPACING = Math.max(2 * SITE_LOT_RADIUS + SITE_LOT_GAP, 2 * POI_RADIUS);
/** Valid candidate spots compared per site (best-candidate sampling). */
const SITE_CANDIDATES = 30;
/** Random draws per site per round, valid or not (guarantees termination). */
const SITE_ATTEMPTS = 3000;
/** Rounds per site; each loosens only LOT_MAX_SPREAD (×1.4), never spacing. */
const SITE_ROUNDS = 4;
/** Sites turn their front (+Z) toward the fixed camera (from +x/+z), ± jitter. */
const SITE_FACING = Math.PI / 4;
const SITE_FACING_JITTER = 0.4;
function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

/** The ground at (x, z) if a whole lot fits there: dry, and no steeper than `spread` across. */
function siteGround(ctx: GameContext, x: number, z: number, spread: number): number | null {
  // Capture the height now: sampleGround returns a reused scratch.
  const middle = ctx.sampleGround(x, z).height;
  let low = middle;
  let high = middle;
  for (let i = 0; i < LOT_PROBES; i++) {
    const a = (i / LOT_PROBES) * Math.PI * 2;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    if (ctx.sampleGround(x + dx * LOT_SHORE, z + dz * LOT_SHORE).height < GROUND_MIN_HEIGHT) return null;
    const { height } = ctx.sampleGround(x + dx * SITE_LOT_RADIUS, z + dz * SITE_LOT_RADIUS);
    low = Math.min(low, height);
    high = Math.max(high, height);
  }
  return high - low <= spread ? middle : null;
}

export function placeSites(ctx: GameContext, field: (x: number, z: number) => boolean = () => false): PoiSpot[] {
  const sites = getGameSites();
  if (sites.length > MAX_GAME_SITES) {
    console.warn(
      `[scatter] ${sites.length} sites exceeds the ${MAX_GAME_SITES} the map fits readably; consider a larger POI_MAX_FROM_ORIGIN.`,
    );
  }

  const spots: PoiSpot[] = [];
  const minSpacing2 = SITE_MIN_SPACING * SITE_MIN_SPACING;
  const spawn2 = POI_MIN_FROM_SPAWN * POI_MIN_FROM_SPAWN;

  for (const site of sites) {
    let best: { x: number; z: number; h: number; score: number } | null = null;
    let spread = LOT_MAX_SPREAD;

    for (let round = 0; round < SITE_ROUNDS && !best; round++, spread *= 1.4) {
      let valid = 0;
      for (let attempt = 0; attempt < SITE_ATTEMPTS && valid < SITE_CANDIDATES; attempt++) {
        const x = (ctx.rng() * 2 - 1) * POI_MAX_FROM_ORIGIN;
        const z = (ctx.rng() * 2 - 1) * POI_MAX_FROM_ORIGIN;
        const fromSpawn2 = dist2(x, z, 0, 0);
        if (fromSpawn2 < spawn2 || fromSpawn2 > POI_MAX_FROM_ORIGIN * POI_MAX_FROM_ORIGIN) continue;

        // Distance to the nearest placed site: the candidate's score.
        let nearest2 = Infinity;
        for (const s of spots) nearest2 = Math.min(nearest2, dist2(x, z, s.position.x, s.position.z));
        if (nearest2 < minSpacing2 || field(x, z)) continue;

        const h = siteGround(ctx, x, z, spread);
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

/** Shapes the land as the world grows on it (terrain.ts). */
export interface GroundWorks {
  /** Levels the lots and lays the roads, once the sites have their places. */
  prepare(spots: readonly PoiSpot[]): RoadNet;
  /** Levels the ground under the buildings of the scenery, once those have theirs. */
  finish?(pads: readonly Pad[]): void;
}

/** Neither sites nor scenery stand on a `field`. */
export function generateWorld(
  ctx: GameContext,
  works?: GroundWorks,
  field: (x: number, z: number) => boolean = () => false,
): ScatterResult {
  const poiSpots = placeSites(ctx, field);
  const roads = works?.prepare(poiSpots) ?? NO_ROADS;
  for (const s of poiSpots) s.position.y = ctx.sampleGround(s.position.x, s.position.z).height;
  const layout = planScenery(ctx, poiSpots, roads, field);
  if (works?.finish) {
    works.finish(layout.pads);
    seat(ctx, layout.props);
  }
  const { objects, colliders, scenery } = createScenery(ctx, layout);
  const rocks = createRocks(ctx, layout.props.filter((p) => p.kind === 'rocks'));
  return { colliders, poiSpots, decoration: objects, layout, scenery, rocks };
}
