/**
 * edge.ts — the country beyond the map. The tank stops at WORLD_BOUND but the
 * camera looks past it, so the ground runs on into low hills until the fog and
 * the frame end it. The hills use the ground's own material and join the
 * terrain's rim vertex for vertex; woods on them close the view.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD_CELLS, WORLD_SIZE } from '../config';
import { BAKED_MATERIAL } from '../util/bake';
import { makeRng } from '../util/rng';
import { P } from './buildings/palette';
import { paintFacets } from './groundPaint';
import { createHeightGrid, type HeightGrid } from './heightGrid';
import { noise, smoothstep } from './noise';

const RIM = WORLD_SIZE / 2;
/** This many of the ground's cells along the rim share one hill cell. */
const CELLS_PER_HILL = 3;
const HILL_CELLS = WORLD_CELLS / CELLS_PER_HILL;
/** Distance of each hill row from the rim. */
const ROWS = [0, 3.2, 6.8, 11, 16, 22, 30, 41, 56, 78];
const HILL_RISE = 26;

/** Woods: trees tried per map side, and how far out they stand from the rim. */
const TREES_PER_SIDE = 210;
const TREE_NEAR = 2.5;
const TREE_DEPTH = 27;

export function createHills(
  rimHeight: (x: number, z: number) => number,
  ground: THREE.Material,
  seed: number,
): { hills: THREE.Object3D; heights: HeightGrid } {
  const positions = hillPositions(rimHeight, seed);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('shore', new THREE.BufferAttribute(new Float32Array(positions.length / 3).fill(9), 1));
  geometry.setAttribute('color', new THREE.BufferAttribute(paintFacets(positions, seed, { bareSlope: 0.85 }), 3));
  geometry.computeVertexNormals();
  const hills = new THREE.Mesh(geometry, ground);
  hills.name = 'hills';
  hills.receiveShadow = true;
  const heights = createHeightGrid(positions);
  hills.add(...createWoods(heights, seed));
  return { hills, heights };
}

/** A trunk under a broad, flat crown like the map's own rain trees, 4 units tall. */
function treeGeometry(): THREE.BufferGeometry {
  const rng = makeRng(5);
  const lump = (r: number, y: number, x: number): THREE.BufferGeometry => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    return g.scale(1, 0.6, 1).rotateY(rng() * 3).translate(x, y, x * 0.6);
  };
  const parts: [THREE.BufferGeometry, THREE.Color][] = [
    [new THREE.CylinderGeometry(0.16, 0.26, 1.8, 5, 1, true).translate(0, 0.9, 0).toNonIndexed(), P.woodDark],
    [lump(1.7, 2.5, -0.35), P.leaf],
    [lump(1.4, 2.8, 0.7), P.leaf],
    [lump(1.15, 3.3, 0.1), P.leaf],
  ];
  for (const [g, color] of parts) {
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return mergeGeometries(parts.map(([g]) => g));
}

/** One instanced mesh per side of the map, so the sides out of view cost nothing. */
function createWoods(heights: HeightGrid, seed: number): THREE.InstancedMesh[] {
  const rng = makeRng(seed + 31);
  const tree = treeGeometry();
  const place = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();

  return [0, 1, 2, 3].map((side) => {
    const spots: THREE.Vector3[] = [];
    for (let i = 0; i < TREES_PER_SIDE; i++) {
      const out = RIM + TREE_NEAR + TREE_DEPTH * rng() ** 1.3;
      // Each side runs past one corner, so the four together close the ring.
      const along = -RIM + rng() * (WORLD_SIZE + TREE_NEAR + TREE_DEPTH);
      const [x, z] = [[along, -out], [out, along], [-along, out], [-out, -along]][side];
      if (noise(x, z, 11, seed + 32) < 0.42) continue;
      if (spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 4)) continue;
      spots.push(new THREE.Vector3(x, heights.sample(x, z)?.height ?? 0, z));
    }
    const woods = new THREE.InstancedMesh(tree, BAKED_MATERIAL, spots.length);
    spots.forEach((spot, i) => {
      const s = 0.85 + rng() * 0.6;
      turn.setFromAxisAngle(up, rng() * Math.PI * 2);
      woods.setMatrixAt(i, place.compose(spot, turn, new THREE.Vector3(s, s * (0.9 + rng() * 0.3), s)));
      woods.setColorAt(i, tint.setRGB(0.75 + rng() * 0.45, 0.72 + rng() * 0.25, 0.6 + rng() * 0.2));
    });
    woods.castShadow = true;
    woods.receiveShadow = true;
    woods.computeBoundingSphere();
    return woods;
  });
}

/** Triangles (non-indexed positions) from the rim outward. `rimHeight` is the terrain's own. */
function hillPositions(rimHeight: (x: number, z: number) => number, seed: number): Float32Array {
  const lines = [
    ...ROWS.slice(1).reverse().map((r) => -RIM - r),
    ...Array.from({ length: HILL_CELLS + 1 }, (_, i) => -RIM + (i * WORLD_SIZE) / HILL_CELLS),
    ...ROWS.slice(1).map((r) => RIM + r),
  ];
  const last = lines.length - 1;
  const clampRim = (v: number): number => Math.min(RIM, Math.max(-RIM, v));

  const point = (i: number, j: number): [number, number, number] => {
    let x = lines[i];
    let z = lines[j];
    const out = Math.hypot(x - clampRim(x), z - clampRim(z));
    if (out > 0) {
      const wobble = Math.min(2.4, out * 0.3);
      const dx = (noise(x, z, 2.7, seed + 11) - 0.5) * wobble;
      const dz = (noise(x, z, 2.7, seed + 12) - 0.5) * wobble;
      x += dx;
      z += dz;
    }
    const hill = 1.2 + 9 * noise(x, z, 24, seed + 13) + 2.5 * noise(x, z, 8, seed + 14);
    const y = rimHeight(clampRim(lines[i]), clampRim(lines[j]));
    return [x, y + hill * smoothstep(0, HILL_RISE, out), z];
  };

  const out: number[] = [];
  const triangle = (...corners: [number, number, number][]): void => {
    const [a, b, c] = corners;
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    for (const p of up > 0 ? [a, b, c] : [a, c, b]) out.push(...p);
  };

  for (let j = 0; j < last; j++) {
    for (let i = 0; i < last; i++) {
      const insideX = lines[i] >= -RIM && lines[i + 1] <= RIM;
      const insideZ = lines[j] >= -RIM && lines[j + 1] <= RIM;
      if (insideX && insideZ) continue;
      const corners = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
      const rimSide = !insideX && !insideZ ? -1 : [
        insideX && lines[j] === RIM,
        insideZ && lines[i + 1] === -RIM,
        insideX && lines[j + 1] === -RIM,
        insideZ && lines[i] === RIM,
      ].indexOf(true);
      if (rimSide < 0) {
        const flip = (i + j) % 2;
        triangle(corners[flip], corners[flip + 1], corners[flip + 2]);
        triangle(corners[flip], corners[flip + 2], corners[(flip + 3) % 4]);
        continue;
      }
      // One hill cell meets three terrain cells: fan them from an outer corner.
      const a = corners[rimSide];
      const b = corners[(rimSide + 1) % 4];
      const c = corners[(rimSide + 2) % 4];
      const d = corners[(rimSide + 3) % 4];
      const rim = [a];
      for (let k = 1; k < CELLS_PER_HILL; k++) {
        const t = k / CELLS_PER_HILL;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[2] + (b[2] - a[2]) * t;
        rim.push([x, rimHeight(x, z), z]);
      }
      rim.push(b);
      for (let k = 1; k < rim.length; k++) triangle(rim[k - 1], rim[k], k === rim.length - 1 ? c : d);
      triangle(rim[rim.length - 2], c, d);
    }
  }
  return new Float32Array(out);
}
