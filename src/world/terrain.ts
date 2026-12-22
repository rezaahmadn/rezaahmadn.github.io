/**
 * terrain.ts — the ground and the single height authority (PRD §5.1).
 *
 * createTerrain(scene, seed) lays the seed's natural land (landform.ts) over a
 * lattice and answers sampleGround(x, z): the ground surface under (x, z) as
 * { height, normal }, on the hills too once prepare() has added them, and flat 0
 * where there is no ground at all. heightGrid.ts keeps a sample to a few triangle
 * tests, and nothing is allocated per call. Tank, scatter, buildings and shells all
 * use it.
 *
 * prepare(spots) then turns the natural land into the built world: it lays the
 * roads, levels the lots and grades the roads (earthworks.ts). finish(pads), once the
 * scenery has its places, levels the ground under its buildings, paints the result and
 * adds the hills beyond the map. The ground is drawn in square pieces, so only those in
 * view cost anything.
 */

import * as THREE from 'three';
import type { GroundSample, PoiSpot, TerrainSystem } from '../types';
import { WATER_LEVEL, WORLD_CELLS } from '../config';
import { levelGround, levelPads, type Pad } from './earthworks';
import { createHills } from './edge';
import { createGroundMaterial, paintFacets, paintMask } from './groundPaint';
import { createHeightGrid, type HeightGrid } from './heightGrid';
import { createLandform, type Landform } from './landform';
import { CELL, NEIGHBOURS, SIDE, VERTEX_X, VERTEX_Z, vertexAt } from './lattice';
import { noise } from './noise';
import { layRoads, type RoadLayout } from './roads';

export interface Ground extends TerrainSystem {
  prepare(spots: readonly PoiSpot[]): RoadLayout;
  /** After prepare(). Until then nothing is drawn. */
  finish(pads: readonly Pad[]): void;
  /** True on the beach and under the lake. */
  isSand(x: number, z: number): boolean;
  landform: Landform;
}

/** The ground is drawn in PIECES × PIECES squares. */
const PIECES = 6;
const PIECE_CELLS = WORLD_CELLS / PIECES;

const BEACH_WIDTH = 2.4;
/** Sand never climbs above this, however close the water is. */
const BEACH_TOP = WATER_LEVEL + 0.9;

export function createTerrain(scene: THREE.Scene, seed = 1): Ground {
  const landform = createLandform(seed);
  const natural = Float32Array.from(VERTEX_X, (x, v) => landform.height(x, VERTEX_Z[v]));

  const mesh = new THREE.Group();
  mesh.name = 'terrain';
  scene.add(mesh);

  let grid = createHeightGrid(triangles(natural).positions);
  let shore: Float32Array = new Float32Array(SIDE * SIDE).fill(Infinity);
  let built: { roads: RoadLayout; spots: readonly PoiSpot[]; heights: Float32Array; positions: Float32Array; corners: Uint16Array } | undefined;
  let beyond: { hills: THREE.Object3D; heights: HeightGrid } | undefined;

  // Reused for every sample: callers read it before they ask for the next one.
  const out: GroundSample = { height: 0, normal: new THREE.Vector3(0, 1, 0) };

  function sampleGround(x: number, z: number): GroundSample {
    const hit = grid.sample(x, z) ?? beyond?.heights.sample(x, z);
    out.height = hit ? hit.height : 0;
    if (hit) out.normal.set(hit.nx, hit.ny, hit.nz);
    else out.normal.set(0, 1, 0);
    return out;
  }

  function prepare(spots: readonly PoiSpot[]): RoadLayout {
    const roads = layRoads(spots, seed, (x, z) => grid.sample(x, z)?.height ?? 0);
    const heights = levelGround(natural, roads, spots.map((s) => s.position));
    const { positions, corners } = triangles(heights);
    grid = createHeightGrid(positions);
    built = { roads, spots, heights, positions, corners };
    return roads;
  }

  function finish(pads: readonly Pad[]): void {
    if (!built) throw new Error('terrain: finish() before prepare()');
    const { roads, spots, heights, positions, corners } = built;
    levelPads(heights, pads, roads, spots.map((s) => s.position));
    // The grid reads these positions, and only their heights change.
    corners.forEach((v, i) => (positions[i * 3 + 1] = heights[v]));
    shore = shoreline(heights, seed);

    const colors = paintFacets(positions, seed, { paddy: landform.paddy });
    const material = createGroundMaterial(paintMask(roads, spots, seed));
    mesh.clear();
    const length = corners.length / PIECES ** 2;
    // Facets are shaded from the surface itself; only shadows ask for a normal.
    const upright = new THREE.BufferAttribute(Float32Array.from({ length: length * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3);
    for (let p = 0; p < PIECES ** 2; p++) {
      const [from, to] = [p * length, (p + 1) * length];
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions.slice(from * 3, to * 3), 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors.slice(from * 3, to * 3), 3));
      geometry.setAttribute('shore', new THREE.BufferAttribute(Float32Array.from(corners.subarray(from, to), (v) => shore[v]), 1));
      geometry.setAttribute('normal', upright);
      const piece = new THREE.Mesh(geometry, material);
      piece.receiveShadow = true;
      mesh.add(piece);
    }

    if (beyond) scene.remove(beyond.hills);
    beyond = createHills((x, z) => heights[vertexAt(x, z)], material, seed);
    scene.add(beyond.hills);
  }

  return {
    sampleGround,
    mesh,
    prepare,
    finish,
    isSand: (x, z) => shore[vertexAt(x, z)] < CELL / 2,
    landform,
  };
}

/** Every triangle's corners, piece by piece, and the vertex each corner is. */
function triangles(heights: Float32Array): { positions: Float32Array; corners: Uint16Array } {
  const corners = new Uint16Array(WORLD_CELLS * WORLD_CELLS * 6);
  let n = 0;
  for (let p = 0; p < PIECES ** 2; p++) {
    const col0 = (p % PIECES) * PIECE_CELLS;
    const row0 = Math.floor(p / PIECES) * PIECE_CELLS;
    for (let row = row0; row < row0 + PIECE_CELLS; row++) {
      for (let col = col0; col < col0 + PIECE_CELLS; col++) {
        const a = row * SIDE + col;
        const b = a + 1;
        const c = a + SIDE;
        const d = c + 1;
        // Fold each square along its more level diagonal, so ridges and banks stay sharp.
        const quad = Math.abs(heights[a] - heights[d]) < Math.abs(heights[b] - heights[c]) ? [a, c, d, a, d, b] : [a, c, b, b, c, d];
        corners.set(quad, n);
        n += 6;
      }
    }
  }
  const positions = new Float32Array(n * 3);
  corners.forEach((v, i) => {
    positions[i * 3] = VERTEX_X[v];
    positions[i * 3 + 1] = heights[v];
    positions[i * 3 + 2] = VERTEX_Z[v];
  });
  return { positions, corners };
}

/** Per vertex: distance to the edge of the beach, negative on the sand. */
function shoreline(heights: Float32Array, seed: number): Float32Array {
  const toWater = heights.map((h) => (h < WATER_LEVEL ? 0 : Infinity));
  const relaxFrom = (v: number, dCol: number, dRow: number): void => {
    const col = (v % SIDE) + dCol;
    const u = v + dRow * SIDE + dCol;
    if (col < 0 || col >= SIDE || u < 0 || u >= toWater.length) return;
    toWater[v] = Math.min(toWater[v], toWater[u] + CELL * Math.hypot(dCol, dRow));
  };
  // Forward over the neighbours already passed, then back over the others.
  for (let v = 0; v < toWater.length; v++) for (const [c, r] of NEIGHBOURS) if (r * SIDE + c < 0) relaxFrom(v, c, r);
  for (let v = toWater.length - 1; v >= 0; v--) for (const [c, r] of NEIGHBOURS) if (r * SIDE + c > 0) relaxFrom(v, c, r);

  return toWater.map((d, v) => {
    const width = BEACH_WIDTH * (0.6 + 0.8 * noise(VERTEX_X[v], VERTEX_Z[v], 7, seed + 21));
    return Math.max(d - width, (heights[v] - BEACH_TOP) * 3);
  });
}
