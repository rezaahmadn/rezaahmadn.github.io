/**
 * tank/surface.ts — what the tracks run on: the ground, the rocks on it, and the
 * heaps of ctx.bumps. Height at a point, in world units.
 *
 * near() picks out what lies around the tank; height() then only looks at that.
 */

import type { Bump, GameContext } from '../types';
import { rockHeight, type Rock } from '../world/rocks';

/** Half the tank with its belts, and a little more. */
const REACH = 3.4;
/** A heap rises to its full height over this long, so one that appears under the tank lifts it. */
const RISE_S = 0.35;

export interface Surface {
  /** Look around (x, z). `dt` lets new heaps rise. Returns true if heaps came or went. */
  near(x: number, z: number, dt: number): boolean;
  height(x: number, z: number): number;
}

interface Heap {
  bump: Bump;
  risen: number;
}

/** A round heap, level in the middle and at its rim. */
function heapHeight({ bump, risen }: Heap, x: number, z: number): number {
  const dx = x - bump.x;
  const dz = z - bump.z;
  const share = 1 - (dx * dx + dz * dz) / (bump.radius * bump.radius);
  return share > 0 ? bump.height * risen * share * share : 0;
}

function inReach(o: { x: number; z: number; radius: number }, x: number, z: number): boolean {
  const reach = REACH + o.radius;
  return Math.abs(o.x - x) < reach && Math.abs(o.z - z) < reach;
}

export function createSurface(ctx: Pick<GameContext, 'sampleGround' | 'bumps'>, rocks: readonly Rock[]): Surface {
  const close: Rock[] = [];
  let count = 0;
  const heaps: Heap[] = [];
  let known = 0;

  function isKnown(bump: Bump): boolean {
    for (const heap of heaps) if (heap.bump === bump) return true;
    return false;
  }

  return {
    near(x, z, dt) {
      count = 0;
      for (const rock of rocks) if (inReach(rock, x, z)) close[count++] = rock;

      for (let i = heaps.length - 1; i >= 0; i--) {
        const heap = heaps[i];
        heap.risen = Math.min(1, heap.risen + dt / RISE_S);
        if (!inReach(heap.bump, x, z) || !ctx.bumps.includes(heap.bump)) heaps.splice(i, 1);
      }
      for (const bump of ctx.bumps) if (inReach(bump, x, z) && !isKnown(bump)) heaps.push({ bump, risen: 0 });
      const changed = ctx.bumps.length !== known;
      known = ctx.bumps.length;
      return changed;
    },

    height(x, z) {
      let y = ctx.sampleGround(x, z).height;
      let heap = 0;
      for (let i = 0; i < heaps.length; i++) heap = Math.max(heap, heapHeight(heaps[i], x, z));
      y += heap;
      for (let i = 0; i < count; i++) y = Math.max(y, rockHeight(close[i], x, z));
      return y;
    },
  };
}
