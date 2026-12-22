/** Straight roads for tests: distance to the nearest edge, negative on the asphalt. */
import type { PoiSpot, RoadNet } from '../../src/types';

type Segment = readonly [number, number, number, number];

export function segmentRoads(segments: readonly Segment[], width = 4): RoadNet {
  return {
    distance(x, z) {
      let best = Infinity;
      for (const [ax, az, bx, bz] of segments) {
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return best - width / 2;
    },
  };
}

/** A few crossing roads over the whole world. */
export const CROSSROADS = segmentRoads([[-46, -8, 46, 20], [20, -46, -24, 46], [-10, -46, -46, 30]]);

/** Every site joined to the nearest one already on the network, from the spawn outward. */
export function siteRoads(spots: readonly PoiSpot[], width = 4): RoadNet {
  const joined: Array<[number, number]> = [[0, 0]];
  const waiting = spots.map((s): [number, number] => [s.position.x + Math.sin(s.yaw) * 7, s.position.z + Math.cos(s.yaw) * 7]);
  const segments: Segment[] = [];
  while (waiting.length) {
    let best = { d: Infinity, from: joined[0], to: 0 };
    waiting.forEach((w, to) => {
      for (const from of joined) {
        const d = Math.hypot(w[0] - from[0], w[1] - from[1]);
        if (d < best.d) best = { d, from, to };
      }
    });
    const [next] = waiting.splice(best.to, 1);
    segments.push([...best.from, ...next]);
    joined.push(next);
  }
  return Object.assign(segmentRoads(segments, width), { segments });
}
