/**
 * heightGrid.ts — a uniform xz grid over the terrain's triangles, so a ground
 * sample tests only the handful of triangles under (x, z) instead of raycasting
 * every one of the ~32k terrain faces. The tank asks over a thousand times a frame.
 *
 * The triangles face up and none lies over another, so the first one found under a
 * point is the answer, the same as for a straight-down raycast: its height there and
 * its world-space normal. Off the mesh there is no hit (the caller decides the
 * fallback).
 */

/** Grid resolution per axis: about 1.5 units over the ground. */
const GRID_CELLS = 96;
/** Slack, in square units, so points exactly on a shared edge still register a hit. */
const EDGE_EPS = 1e-6;

export interface HeightHit {
  height: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface HeightGrid {
  /** The surface under (x, z), or null when off the mesh. */
  sample(x: number, z: number): HeightHit | null;
}

/** `tris` holds world-space triangles as [ax,ay,az,bx,by,bz,cx,cy,cz]. */
export function createHeightGrid(tris: Float32Array): HeightGrid {
  const triCount = tris.length / 9;

  // --- Bounds ---------------------------------------------------------------
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let t = 0; t < triCount; t++) {
    for (let v = 0; v < 3; v++) {
      const x = tris[t * 9 + v * 3];
      const z = tris[t * 9 + v * 3 + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  const cellW = Math.max(maxX - minX, 1e-6) / GRID_CELLS;
  const cellD = Math.max(maxZ - minZ, 1e-6) / GRID_CELLS;
  const cellX = (x: number): number =>
    Math.min(GRID_CELLS - 1, Math.max(0, Math.floor((x - minX) / cellW)));
  const cellZ = (z: number): number =>
    Math.min(GRID_CELLS - 1, Math.max(0, Math.floor((z - minZ) / cellD)));

  // --- Bucket triangles by the cells their xz bounds overlap (CSR layout) ---
  const triRange = (t: number): [number, number, number, number] => {
    const o = t * 9;
    const x0 = Math.min(tris[o], tris[o + 3], tris[o + 6]);
    const x1 = Math.max(tris[o], tris[o + 3], tris[o + 6]);
    const z0 = Math.min(tris[o + 2], tris[o + 5], tris[o + 8]);
    const z1 = Math.max(tris[o + 2], tris[o + 5], tris[o + 8]);
    return [cellX(x0), cellX(x1), cellZ(z0), cellZ(z1)];
  };

  const counts = new Int32Array(GRID_CELLS * GRID_CELLS + 1);
  for (let t = 0; t < triCount; t++) {
    const [cx0, cx1, cz0, cz1] = triRange(t);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) counts[cz * GRID_CELLS + cx + 1]++;
    }
  }
  for (let i = 1; i < counts.length; i++) counts[i] += counts[i - 1];
  const starts = counts; // starts[cell]..starts[cell+1] after the prefix sum
  const cursor = starts.slice(0, GRID_CELLS * GRID_CELLS);
  const cellTris = new Int32Array(starts[starts.length - 1]);
  for (let t = 0; t < triCount; t++) {
    const [cx0, cx1, cz0, cz1] = triRange(t);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) cellTris[cursor[cz * GRID_CELLS + cx]++] = t;
    }
  }

  // Reused result object — callers consume it before the next sample.
  const hit: HeightHit = { height: 0, nx: 0, ny: 1, nz: 0 };

  function sample(x: number, z: number): HeightHit | null {
    if (x < minX || x > maxX || z < minZ || z > maxZ) return null;
    const cell = cellZ(z) * GRID_CELLS + cellX(x);

    for (let k = starts[cell]; k < starts[cell + 1]; k++) {
      const o = cellTris[k] * 9;
      const ax = tris[o];
      const az = tris[o + 2];
      const px = x - ax;
      const pz = z - az;
      const e1x = tris[o + 3] - ax;
      const e1z = tris[o + 5] - az;
      // Facing up, the cross product of the edges is negative in xz; so are u and v times it.
      const v = e1x * pz - px * e1z;
      if (v > EDGE_EPS) continue;
      const e2x = tris[o + 6] - ax;
      const e2z = tris[o + 8] - az;
      const u = px * e2z - e2x * pz;
      const det = e1x * e2z - e2x * e1z;
      if (u > EDGE_EPS || u + v < det - EDGE_EPS) continue;

      const ay = tris[o + 1];
      const e1y = tris[o + 4] - ay;
      const e2y = tris[o + 7] - ay;
      const nx = e1y * e2z - e1z * e2y;
      const nz = e1x * e2y - e1y * e2x;
      const len = Math.sqrt(nx * nx + det * det + nz * nz);
      hit.height = ay + (u * e1y + v * e2y) / det;
      hit.nx = nx / len;
      hit.ny = -det / len;
      hit.nz = nz / len;
      return hit;
    }
    return null;
  }

  return { sample };
}
