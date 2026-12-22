/**
 * heightGrid.ts — a uniform xz grid over the terrain's triangles, so a ground
 * sample tests only the handful of triangles under (x, z) instead of raycasting
 * every one of the ~32k terrain faces.
 *
 * Every triangle must face up. Semantics match a straight-down raycast from above:
 *   - when several surfaces overlap, the highest one wins — it is the first thing
 *     a downward ray hits;
 *   - the normal is the hit face's world-space normal;
 *   - off the mesh there is no hit (the caller decides the fallback).
 */

/** Grid resolution per axis: about 1.5 units over the ground. */
const GRID_CELLS = 96;
/** Barycentric slack so points exactly on a shared edge still register a hit. */
const EDGE_EPS = 1e-7;
/** Triangles flatter than this in xz (near-vertical walls) can't be stood on. */
const MIN_XZ_AREA = 1e-9;

export interface HeightHit {
  height: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface HeightGrid {
  /** Topmost upward-facing surface under (x, z), or null when off the mesh. */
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
    let best = -Infinity;
    let bestTri = -1;

    for (let k = starts[cell]; k < starts[cell + 1]; k++) {
      const o = cellTris[k] * 9;
      const ax = tris[o];
      const az = tris[o + 2];
      const e1x = tris[o + 3] - ax;
      const e1z = tris[o + 5] - az;
      const e2x = tris[o + 6] - ax;
      const e2z = tris[o + 8] - az;
      const det = e1x * e2z - e2x * e1z;
      if (Math.abs(det) < MIN_XZ_AREA) continue;
      const px = x - ax;
      const pz = z - az;
      const u = (px * e2z - e2x * pz) / det;
      const v = (e1x * pz - px * e1z) / det;
      if (u < -EDGE_EPS || v < -EDGE_EPS || u + v > 1 + EDGE_EPS) continue;
      const ay = tris[o + 1];
      const h = ay + u * (tris[o + 4] - ay) + v * (tris[o + 7] - ay);
      if (h > best) {
        best = h;
        bestTri = o;
      }
    }

    if (bestTri < 0) return null;

    const o = bestTri;
    const e1x = tris[o + 3] - tris[o];
    const e1y = tris[o + 4] - tris[o + 1];
    const e1z = tris[o + 5] - tris[o + 2];
    const e2x = tris[o + 6] - tris[o];
    const e2y = tris[o + 7] - tris[o + 1];
    const e2z = tris[o + 8] - tris[o + 2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    hit.height = best;
    hit.nx = nx;
    hit.ny = ny;
    hit.nz = nz;
    return hit;
  }

  return { sample };
}
