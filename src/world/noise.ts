/** noise.ts — smooth seeded value noise over the xz plane. */

function lattice(i: number, j: number, seed: number): number {
  let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(seed, 83492791);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Value in [0, 1] at (x, z); features are about `size` units wide. */
export function noise(x: number, z: number, size: number, seed: number): number {
  const u = x / size;
  const v = z / size;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const s = (u - i) * (u - i) * (3 - 2 * (u - i));
  const t = (v - j) * (v - j) * (3 - 2 * (v - j));
  const near = lattice(i, j, seed) * (1 - s) + lattice(i + 1, j, seed) * s;
  const far = lattice(i, j + 1, seed) * (1 - s) + lattice(i + 1, j + 1, seed) * s;
  return near * (1 - t) + far * t;
}

export function smoothstep(lo: number, hi: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}
