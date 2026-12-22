/** grass.ts — grass clumps over the open ground, drawn around the view. */

import type { GameContext, GrassSystem, PoiSpot, RoadNet } from '../types';

export function createGrass(
  _ctx: GameContext,
  _spots: readonly PoiSpot[],
  _roads: RoadNet | undefined,
): GrassSystem {
  return { update() {} };
}
