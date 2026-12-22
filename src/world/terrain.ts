/**
 * terrain.ts — the ground and the single height authority (PRD §5.1).
 *
 * createTerrain(scene, assets, seed) reads the 'terrain' heightfield from the
 * terrain GLB (its 'water' mesh belongs to water.ts) and answers
 * sampleGround(x, z): the ground surface under (x, z) as { height, normal },
 * on the hills too once prepare() has added them, and flat 0 where there is no
 * ground at all. heightGrid.ts keeps a sample to a few triangle tests, and
 * nothing is allocated per call. Tank, scatter, buildings and shells all use it.
 *
 * prepare(spots) then turns the bare field into the built world: it lays the
 * roads, evens out the ground under them, levels every lot, paints the result
 * and adds the hills beyond the map.
 */

import * as THREE from 'three';
import type { AssetLibrary, GroundSample, PoiSpot, TerrainSystem } from '../types';
import { SITE_LOT_RADIUS, WATER_LEVEL, WORLD_SIZE } from '../config';
import { createHills } from './edge';
import { createGroundMaterial, paintFacets, paintMask } from './groundPaint';
import { createHeightGrid, type HeightGrid } from './heightGrid';
import { noise, smoothstep } from './noise';
import { layRoads, type RoadLayout } from './roads';

export interface Ground extends TerrainSystem {
  prepare(spots: readonly PoiSpot[]): RoadLayout;
  /** True on the beach and under the lake. */
  isSand(x: number, z: number): boolean;
}

/** The field is a square lattice: SIDE × SIDE vertices, CELL units apart. */
const CELLS = 90;
const SIDE = CELLS + 1;
const CELL = WORLD_SIZE / CELLS;

/** Beyond this every triangle that touches a lot has its corners on the lot's level. */
const LOT_FLAT = SITE_LOT_RADIUS + CELL * Math.SQRT2 + 0.01;
const LOT_BLEND = 4.5;
const LOT_MIN_HEIGHT = WATER_LEVEL + 0.5;
const ROAD_MIN_HEIGHT = WATER_LEVEL + 0.4;
const ROAD_FLAT = 1.6;
const ROAD_BLEND = 3;

const BEACH_WIDTH = 2.4;
/** Sand never climbs above this, however close the water is. */
const BEACH_TOP = WATER_LEVEL + 1;

const vertexAt = (x: number, z: number): number =>
  Math.round((z + WORLD_SIZE / 2) / CELL) * SIDE + Math.round((x + WORLD_SIZE / 2) / CELL);
const vertexX = (v: number): number => (v % SIDE) * CELL - WORLD_SIZE / 2;
const vertexZ = (v: number): number => Math.floor(v / SIDE) * CELL - WORLD_SIZE / 2;

export function createTerrain(scene: THREE.Scene, assets: AssetLibrary, seed = 1): Ground {
  const source = assets.scene('terrain').getObjectByName('terrain');
  if (!(source instanceof THREE.Mesh) || !source.geometry.index) {
    throw new Error("terrain: no 'terrain' mesh in low-poly-terrain.glb (run tools/slim-terrain.mjs)");
  }
  const geometry: THREE.BufferGeometry = source.geometry.toNonIndexed();
  const positions = geometry.getAttribute('position').array as Float32Array;

  const natural = new Float32Array(SIDE * SIDE);
  const corners = new Uint16Array(positions.length / 3);
  for (let c = 0; c < corners.length; c++) {
    corners[c] = vertexAt(positions[c * 3], positions[c * 3 + 2]);
    natural[corners[c]] = positions[c * 3 + 1];
  }

  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geometry, new THREE.MeshLambertMaterial());
  mesh.receiveShadow = true;
  scene.add(mesh);

  let grid = createHeightGrid([mesh]);
  let shore: Float32Array = new Float32Array(SIDE * SIDE).fill(Infinity);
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
    const roads = layRoads(spots, seed, (x, z) => natural[vertexAt(x, z)]);
    const heights = levelLots(gradeRoads(natural, roads), spots);
    for (let c = 0; c < corners.length; c++) positions[c * 3 + 1] = heights[corners[c]];
    geometry.getAttribute('position').needsUpdate = true;
    geometry.computeBoundingSphere();
    geometry.computeVertexNormals();
    grid = createHeightGrid([mesh]);

    shore = shoreline(heights, seed);
    geometry.setAttribute('shore', new THREE.BufferAttribute(Float32Array.from(corners, (v) => shore[v]), 1));
    geometry.setAttribute('color', new THREE.BufferAttribute(paintFacets(positions, seed), 3));
    mesh.material = createGroundMaterial(paintMask(roads, spots, seed));

    if (beyond) scene.remove(beyond.hills);
    beyond = createHills((x, z) => heights[vertexAt(x, z)], mesh.material, seed);
    scene.add(beyond.hills);
    return roads;
  }

  return { sampleGround, mesh, prepare, isSand: (x, z) => shore[vertexAt(x, z)] < CELL / 2 };
}

/** Even out the ground across each road, and lift it clear of the water. */
function gradeRoads(natural: Float32Array, roads: RoadLayout): Float32Array {
  return natural.map((height, v) => {
    const off = roads.distance(vertexX(v), vertexZ(v));
    if (off > ROAD_FLAT + ROAD_BLEND) return height;
    let sum = 0;
    let count = 0;
    const col = v % SIDE;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = Math.max(-2, -col); dx <= Math.min(2, CELLS - col); dx++) {
        const h = natural[v + dz * SIDE + dx];
        if (h === undefined) continue;
        sum += h;
        count++;
      }
    }
    const road = Math.max(sum / count, ROAD_MIN_HEIGHT);
    return road + (height - road) * smoothstep(ROAD_FLAT, ROAD_FLAT + ROAD_BLEND, off);
  });
}

function levelLots(ground: Float32Array, spots: readonly PoiSpot[]): Float32Array {
  const levels = spots.map(({ position: p }) => {
    const under = Array.from(ground.keys()).filter(
      (v) => Math.hypot(vertexX(v) - p.x, vertexZ(v) - p.z) < SITE_LOT_RADIUS,
    );
    const mean = under.reduce((sum, v) => sum + ground[v], 0) / under.length;
    return Math.max(mean, LOT_MIN_HEIGHT);
  });
  // Lots this close share terrain triangles, so they must share a level too.
  spots.forEach(({ position: a }, i) => {
    spots.slice(0, i).forEach(({ position: b }, j) => {
      if (Math.hypot(a.x - b.x, a.z - b.z) > 2 * LOT_FLAT) return;
      const [li, lj] = [levels[i], levels[j]];
      const shared = (li + lj) / 2;
      levels.forEach((l, k) => {
        if (l === li || l === lj) levels[k] = shared;
      });
    });
  });

  return ground.map((height, v) => {
    let level = 0;
    let weight = 0;
    let strongest = 0;
    spots.forEach(({ position: p }, i) => {
      const w = 1 - smoothstep(LOT_FLAT, LOT_FLAT + LOT_BLEND, Math.hypot(vertexX(v) - p.x, vertexZ(v) - p.z));
      if (w === 0) return;
      // Fully inside one lot, that lot outweighs any neighbour's blend.
      const pull = w / (1 - w + 1e-9);
      level += levels[i] * pull;
      weight += pull;
      strongest = Math.max(strongest, w);
    });
    return weight === 0 ? height : height + (level / weight - height) * strongest;
  });
}

/** Per vertex: distance to the edge of the beach, negative on the sand. */
function shoreline(heights: Float32Array, seed: number): Float32Array {
  const toWater = heights.map((h) => (h < WATER_LEVEL ? 0 : Infinity));
  const relaxFrom = (v: number, col: number, dCol: number, dRow: number): void => {
    const u = v + dRow * SIDE + dCol;
    if (col + dCol < 0 || col + dCol > CELLS || u < 0 || u >= toWater.length) return;
    toWater[v] = Math.min(toWater[v], toWater[u] + CELL * Math.hypot(dCol, dRow));
  };
  const sweep = (v: number, way: 1 | -1): void => {
    for (const [dCol, dRow] of [[-1, 0], [-1, -1], [0, -1], [1, -1]]) relaxFrom(v, v % SIDE, dCol * way, dRow * way);
  };
  for (let v = 0; v < toWater.length; v++) sweep(v, 1);
  for (let v = toWater.length - 1; v >= 0; v--) sweep(v, -1);

  return toWater.map((d, v) => {
    const width = BEACH_WIDTH * (0.6 + 0.8 * noise(vertexX(v), vertexZ(v), 7, seed + 21));
    return Math.max(d - width, (heights[v] - BEACH_TOP) * 3);
  });
}
