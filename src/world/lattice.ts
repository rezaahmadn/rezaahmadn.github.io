/**
 * lattice.ts — the vertices of the ground: a square lattice over the whole map.
 * Vertices inside the map are nudged off their places, which gives the low-poly
 * facets their uneven shapes; those on the rim stay put, where edge.ts joins on.
 */

import { WORLD_CELLS, WORLD_SIZE } from '../config';
import { noise } from './noise';

export const SIDE = WORLD_CELLS + 1;
export const CELL = WORLD_SIZE / WORLD_CELLS;
const NUDGE = 0.24;
/** Two vertices of one triangle are never further apart than this. */
export const TRIANGLE_SPAN = CELL * Math.SQRT2 * (1 + 2 * NUDGE);

export const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

const nudge = (col: number, row: number, salt: number): number =>
  col === 0 || row === 0 || col === WORLD_CELLS || row === WORLD_CELLS
    ? 0
    : (noise(col, row, 1, salt) * 2 - 1) * NUDGE * CELL;

const at = (salt: number, place: (col: number, row: number) => number): Float32Array =>
  Float32Array.from({ length: SIDE * SIDE }, (_, v) => {
    const col = v % SIDE;
    const row = Math.floor(v / SIDE);
    return place(col, row) * CELL - WORLD_SIZE / 2 + nudge(col, row, salt);
  });

export const VERTEX_X = at(501, (col) => col);
export const VERTEX_Z = at(502, (_, row) => row);

const line = (w: number): number => Math.min(WORLD_CELLS, Math.max(0, Math.round((w + WORLD_SIZE / 2) / CELL)));
/** A vertex next to (x, z); on the map the nearest one but for the nudge. */
export const vertexAt = (x: number, z: number): number => line(z) * SIDE + line(x);
