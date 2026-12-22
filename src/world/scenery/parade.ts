/**
 * parade.ts — finds the ground for the two tanks on display beside Commander HQ.
 *
 * They stand side by side and point the same way, toward the camera's side and past the
 * building. The search is a fixed grid around the site, nearest and most level places
 * first, so a seed always gives the same answer.
 */

import type { GameContext, PoiSpot, RoadNet } from '../../types';
import { SITE_LOT_RADIUS } from '../../config';
import type { KindName } from './catalog';

export const PARADE_SITE = 'commander-hq';

export interface Parked {
  kind: 'heavy-tank' | 'tank-destroyer';
  x: number;
  z: number;
  yaw: number;
}

/** Middle to middle of the two. */
const APART = 3.7;
/** Each one's ground, as half length and half width. */
const PLOT = { 'heavy-tank': [3.2, 1.85], 'tank-destroyer': [2.6, 1.6] } as const;
/** Clear ground between the concrete and a road or a lot. */
const MARGIN = 0.8;
const NEAREST = SITE_LOT_RADIUS + 2.6;
const FARTHEST = NEAREST + 11;
/** Height the ground may differ under one tank; the second is for a seed with nothing better. */
const LEVEL = [0.7, 1.2, 2.2];
/** Below this the ground is lake or beach. */
const SHORE = -0.9;

/**
 * `clear` says whether a kind may stand at a spot without hiding a site from the camera
 * or leaving the map; it knows nothing yet of roads and slopes.
 */
export function placeParade(
  ctx: GameContext,
  spots: readonly PoiSpot[],
  roads: RoadNet,
  clear: (kind: KindName, x: number, z: number) => boolean,
): Parked[] {
  const home = spots.find((s) => s.site.id === PARADE_SITE);
  if (!home) return [];
  const { x: hx, z: hz } = home.position;

  /** Rise of the ground under one tank, or null where it cannot stand. */
  function rise({ kind, x, z, yaw }: Parked): number | null {
    if (!clear(kind, x, z)) return null;
    const [long, wide] = PLOT[kind];
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    let low = Infinity;
    let high = -Infinity;
    for (let i = -2; i <= 2; i++) {
      for (let j = -1; j <= 1; j++) {
        const u = (i / 2) * long;
        const v = j * wide;
        const px = x + u * cos + v * sin;
        const pz = z + v * cos - u * sin;
        if (roads.distance(px, pz) < MARGIN) return null;
        if (spots.some((s) => Math.hypot(px - s.position.x, pz - s.position.z) < SITE_LOT_RADIUS + MARGIN)) return null;
        const { height } = ctx.sampleGround(px, pz);
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
    }
    return low < SHORE ? null : high - low;
  }

  for (const level of LEVEL) {
    let best: Parked[] = [];
    let least = Infinity;
    for (let d = NEAREST; d <= FARTHEST; d += 0.6) {
      for (let a = 0; a < 48; a++) {
        const angle = (a / 48) * Math.PI * 2;
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        const x = hx + dx * d;
        const z = hz + dz * d;
        // Left of the building on the screen they point right, on the other side left.
        const yaw = dx < dz ? 0 : -Math.PI / 2;
        const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)];
        // Best beside the building as the camera sees it, not behind or in front of it.
        const inLine = Math.abs(dx + dz) * Math.SQRT1_2;
        if (d + 5 * inLine >= least) continue;
        for (const side of [1, -1]) {
          const pair: Parked[] = [
            { kind: 'heavy-tank', x: x + (sx * side * APART) / 2, z: z + (sz * side * APART) / 2, yaw },
            { kind: 'tank-destroyer', x: x - (sx * side * APART) / 2, z: z - (sz * side * APART) / 2, yaw },
          ];
          const [one, two] = pair.map(rise);
          if (one === null || two === null || Math.max(one, two) > level) continue;
          // The big one stands behind the small one.
          const hidden = pair[0].x + pair[0].z > pair[1].x + pair[1].z ? 2 : 0;
          const score = d + 5 * inLine + 3 * (one + two) + hidden;
          if (score < least) {
            least = score;
            best = pair;
          }
        }
      }
    }
    if (best.length) return best;
  }
  return [];
}
