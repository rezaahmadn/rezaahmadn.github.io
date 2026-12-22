/**
 * groundPaint.ts — the colours of the ground: grass, beach, roads and lots.
 *
 * Broad areas (grass tones, bare earth on steep banks, the beach line) are vertex
 * attributes, so they keep the low-poly facets. Everything with a sharp edge (asphalt, road paint, lots)
 * is stored as a signed distance to that edge in one small texture over the
 * map, a channel per shape, and the ground's shader cuts the shape out at the
 * zero line. The edges stay crisp at any zoom, which a painted picture of the
 * same size would not. The dashed line at the map's border needs no picture: the
 * shader works it out from the position.
 */

import * as THREE from 'three';
import type { PoiSpot } from '../types';
import type { PoiBuilding } from '../data/projects';
import { SITE_LOT_RADIUS, WATER_LEVEL, WORLD_BOUND } from '../config';
import { PADDY_STEP } from './landform';
import { noise, smoothstep } from './noise';
import { ROADS_REACH, type Point, type RoadLayout, type RoadPath } from './roads';

// --- Colours -------------------------------------------------------------------

const hex = (h: number): THREE.Color => new THREE.Color(h);

const GRASS = hex(0x7ea04a);
const GRASS_LUSH = hex(0x6b9040);
const GRASS_PALE = hex(0x9fae58);
const GRASS_DRY = hex(0xc4b472);
const GRASS_HOLLOW = hex(0x4f8238);
const EARTH = hex(0xa67c4f);
const EARTH_DARK = hex(0x8a6340);
const PADDY = hex(0x70a63a);
const PADDY_RIPE = hex(0xa3b24a);

export const GROUND_COLORS = {
  sand: hex(0xe3c88f),
  sandWet: hex(0xb0905c),
  lakebed: hex(0x4f7a70),
  asphalt: hex(0x6b6b69),
  asphaltWorn: hex(0x86837b),
  shoulder: hex(0xb9a274),
  roadPaint: hex(0xf1e6cc),
  dirt: hex(0xb2966c),
  dirtRim: hex(0xc9b186),
  paving: hex(0xc2b295),
  pavingJoint: hex(0xa39478),
  kerb: hex(0x4c4a4c),
  border: hex(0xfff6df),
  borderEdge: hex(0x5d5a3c),
} as const;

/** Rise over run from which grass gives way to bare earth. */
export const BARE_SLOPE = 0.55;

/**
 * Grass colour at (x, z), `height` up: lush, pale and dry patches over a middle
 * green, richer in the hollows and drier on the hilltops.
 */
export function grassTone(x: number, z: number, height: number, seed: number, out: THREE.Color): THREE.Color {
  const broad = noise(x, z, 17, seed) * 0.7 + noise(x, z, 6, seed + 1) * 0.3;
  const dry = noise(x, z, 13, seed + 2) * 0.7 + noise(x, z, 4, seed + 3) * 0.3;
  out.copy(GRASS);
  out.lerp(GRASS_LUSH, smoothstep(0.52, 0.7, broad));
  out.lerp(GRASS_PALE, smoothstep(0.46, 0.3, broad));
  out.lerp(GRASS_HOLLOW, 0.6 * smoothstep(0.5, -0.5, height));
  const top = smoothstep(2.2, 6.5, height);
  return out.lerp(GRASS_DRY, Math.min(0.9, 0.85 * smoothstep(0.6, 0.76, dry + 0.14 * top) + 0.42 * top));
}

// --- Lots ------------------------------------------------------------------------

/** Lots on packed earth; every other lot is paved. */
const DIRT_LOTS: ReadonlySet<PoiBuilding> = new Set<PoiBuilding>([
  'wallet-branch',
  'wallet-vault',
  'bot-station',
  'billboard-yard',
  'command-post',
  'fold-hangar',
  'water-tower',
  'wrecked-building',
  'low-poly-house',
]);
/** Lots are octagons, turned with their building; this is centre to side. */
const LOT_APOTHEM = SITE_LOT_RADIUS - 0.05;
const KERB_WIDTH = 0.3;

const EIGHTH = Math.PI / 4;

function octagon(x: number, z: number, { position: p, yaw }: PoiSpot): number {
  const dx = x - p.x;
  const dz = z - p.z;
  const turn = (((Math.atan2(dx, dz) - yaw) % EIGHTH) + 1.5 * EIGHTH) % EIGHTH;
  return Math.hypot(dx, dz) * Math.cos(turn - EIGHTH / 2) - LOT_APOTHEM;
}

// --- Road paint --------------------------------------------------------------------

/** A painted rectangle: centre, unit direction along its length, half sizes. */
interface Stripe extends Point {
  ux: number;
  uz: number;
  halfLength: number;
  halfWidth: number;
}

const DASH = 1.3;
const DASH_GAP = 1.2;
const DASH_HALF_WIDTH = 0.09;
/** No centre line this close to a junction, or to a road's dead end. */
const JUNCTION_CLEAR = 3;
const END_CLEAR = 4.4;
const CROSSING_REACH = 1.7;

function walkPath(points: readonly Point[]): { length: number; at(s: number): Point & { ux: number; uz: number } } {
  const ends = [0];
  for (let i = 1; i < points.length; i++) {
    ends.push(ends[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  return {
    length: ends[ends.length - 1],
    at(s) {
      let i = 1;
      while (i < ends.length - 1 && ends[i] < s) i++;
      const a = points[i - 1];
      const b = points[i];
      const run = ends[i] - ends[i - 1] || 1;
      const ux = (b.x - a.x) / run;
      const uz = (b.z - a.z) / run;
      return { x: a.x + ux * (s - ends[i - 1]), z: a.z + uz * (s - ends[i - 1]), ux, uz };
    },
  };
}

/** Zebra bars where a drive comes out onto the middle of a road. */
function crossing(road: RoadPath, door: Point): { from: number; to: number; stripes: Stripe[] } | null {
  const path = walkPath(road.points);
  let best = { s: 0, d: Infinity };
  for (let s = 0; s <= path.length; s += 0.5) {
    const p = path.at(s);
    const d = Math.hypot(p.x - door.x, p.z - door.z);
    if (d < best.d) best = { s, d };
  }
  const clear = JUNCTION_CLEAR + CROSSING_REACH;
  if (best.d > 0.5 || best.s < clear || best.s > path.length - clear) return null;
  const p = path.at(best.s);
  const stripes: Stripe[] = [];
  for (let k = -2; k <= 2; k++) {
    const off = k * 0.6;
    stripes.push({ x: p.x - p.uz * off, z: p.z + p.ux * off, ux: p.ux, uz: p.uz, halfLength: 0.95, halfWidth: 0.16 });
  }
  return { from: best.s - CROSSING_REACH, to: best.s + CROSSING_REACH, stripes };
}

function roadStripes({ paths }: RoadLayout): Stripe[] {
  const doors = paths.filter((p) => p.kind === 'drive').map((p) => p.points[p.points.length - 1]);
  const stripes: Stripe[] = [];
  for (const road of paths) {
    if (road.kind !== 'road') continue;
    const crossings = doors.flatMap((door) => crossing(road, door) ?? []);
    for (const c of crossings) stripes.push(...c.stripes);

    const path = walkPath(road.points);
    const start = road.junctions[0] ? JUNCTION_CLEAR : END_CLEAR;
    const end = path.length - (road.junctions[1] ? JUNCTION_CLEAR : END_CLEAR);
    const count = Math.floor((end - start + DASH_GAP) / (DASH + DASH_GAP));
    const lead = start + (end - start - count * (DASH + DASH_GAP) + DASH_GAP) / 2;
    for (let i = 0; i < count; i++) {
      const s = lead + i * (DASH + DASH_GAP) + DASH / 2;
      if (crossings.some((c) => s + DASH / 2 > c.from && s - DASH / 2 < c.to)) continue;
      stripes.push({ ...path.at(s), halfLength: DASH / 2, halfWidth: DASH_HALF_WIDTH });
    }
  }
  return stripes;
}

/** White blocks along a paved lot's kerb, the way Jakarta paints them. */
function kerbBlocks({ position: p, yaw }: PoiSpot): Stripe[] {
  const side = 2 * LOT_APOTHEM * Math.tan(EIGHTH / 2);
  const blocks = 4;
  const pitch = side / blocks;
  const stripes: Stripe[] = [];
  for (let i = 0; i < 8; i++) {
    const a = yaw + i * EIGHTH;
    const nx = Math.sin(a);
    const nz = Math.cos(a);
    const out = LOT_APOTHEM - KERB_WIDTH / 2;
    for (let k = 0; k < blocks; k++) {
      const along = (k + 0.25) * pitch - side / 2;
      stripes.push({
        x: p.x + nx * out + nz * along,
        z: p.z + nz * out - nx * along,
        ux: nz,
        uz: -nx,
        halfLength: pitch / 4,
        halfWidth: KERB_WIDTH / 2,
      });
    }
  }
  return stripes;
}

// --- The distance texture --------------------------------------------------------------

/** The texture covers the part of the map that has roads and lots, this far from the middle. */
const MASK_HALF = ROADS_REACH + 1;
const MASK_SIZE = 1280;
const TEXEL = (2 * MASK_HALF) / MASK_SIZE;
/** Distances are stored from −RANGE to +RANGE units. */
const RANGE = 2;
const enum Channel { Road, Stripe, Dirt, Paving }

/** Roads that meet are blended over this many units, which rounds the corners. */
const FILLET = 1.3;
const ROUGH_EDGE = 0.16;

const texelAt = (v: number): number => Math.floor((v + MASK_HALF) / TEXEL);
const worldAt = (t: number): number => (t + 0.5) * TEXEL - MASK_HALF;

/** Visit the texels within `reach` of the box (x0, z0)–(x1, z1). */
function forTexels(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  reach: number,
  visit: (texel: number, x: number, z: number) => void,
): void {
  const i0 = Math.max(0, texelAt(Math.min(x0, x1) - reach));
  const i1 = Math.min(MASK_SIZE - 1, texelAt(Math.max(x0, x1) + reach));
  const j0 = Math.max(0, texelAt(Math.min(z0, z1) - reach));
  const j1 = Math.min(MASK_SIZE - 1, texelAt(Math.max(z0, z1) + reach));
  for (let j = j0; j <= j1; j++) {
    const z = worldAt(j);
    for (let i = i0; i <= i1; i++) visit(j * MASK_SIZE + i, worldAt(i), z);
  }
}

function roadField(paths: readonly RoadPath[], seed: number): Float32Array {
  const field = new Float32Array(MASK_SIZE * MASK_SIZE).fill(RANGE + FILLET);
  const own = new Float32Array(MASK_SIZE * MASK_SIZE);
  for (const { points, halfWidth } of paths) {
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as const;
    const reach = halfWidth + RANGE;
    const far = reach * reach;
    forTexels(...box, reach, (t) => (own[t] = far));
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const inv = 1 / (dx * dx + dz * dz || 1);
      forTexels(a.x, a.z, b.x, b.z, reach, (t, x, z) => {
        const px = x - a.x;
        const pz = z - a.z;
        const along = Math.min(1, Math.max(0, (px * dx + pz * dz) * inv));
        const ex = px - dx * along;
        const ez = pz - dz * along;
        const d2 = ex * ex + ez * ez;
        if (d2 < own[t]) own[t] = d2;
      });
    }
    forTexels(...box, reach, (t, x, z) => {
      if (own[t] >= far) return;
      const d = Math.sqrt(own[t]) - halfWidth;
      const blend = Math.max(0, FILLET - Math.abs(field[t] - d)) / FILLET;
      field[t] = Math.min(field[t], d) - (blend * blend * FILLET) / 4;
      if (blend === 0 && Math.abs(d) < 0.7 && field[t] === Math.fround(d)) {
        field[t] += (noise(x, z, 0.9, seed) - 0.5) * ROUGH_EDGE;
      }
    });
  }
  return field;
}

export function paintMask(roads: RoadLayout, spots: readonly PoiSpot[], seed: number): THREE.DataTexture {
  const data = new Uint8Array(MASK_SIZE * MASK_SIZE * 4).fill(255);
  const encode = (d: number): number => Math.min(255, Math.max(0, Math.round((d / RANGE) * 127.5 + 127.5)));

  roadField(roads.paths, seed).forEach((d, t) => {
    if (d < RANGE) data[t * 4 + Channel.Road] = encode(d);
  });

  const paved = spots.filter((s) => !DIRT_LOTS.has(s.site.building));
  for (const spot of spots) {
    const { x, z } = spot.position;
    const dirt = DIRT_LOTS.has(spot.site.building);
    const reach = SITE_LOT_RADIUS + 0.6 + RANGE;
    forTexels(x, z, x, z, reach, (t, wx, wz) => {
      const out = (wx - x) ** 2 + (wz - z) ** 2;
      if (out > reach * reach) return;
      const d = octagon(wx, wz, spot) + (dirt ? (noise(wx, wz, 1.6, seed) - 0.5) * 0.5 : 0);
      const at = t * 4 + (dirt ? Channel.Dirt : Channel.Paving);
      data[at] = Math.min(data[at], encode(d));
    });
  }

  for (const s of [...roadStripes(roads), ...paved.flatMap(kerbBlocks)]) {
    const reach = s.halfLength + 0.6;
    forTexels(s.x, s.z, s.x, s.z, reach, (t, x, z) => {
      const along = Math.abs((x - s.x) * s.ux + (z - s.z) * s.uz) - s.halfLength;
      const across = Math.abs((z - s.z) * s.ux - (x - s.x) * s.uz) - s.halfWidth;
      const at = t * 4 + Channel.Stripe;
      data[at] = Math.min(data[at], encode(Math.max(along, across)));
    });
  }

  const texture = new THREE.DataTexture(data, MASK_SIZE, MASK_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// --- The border --------------------------------------------------------------------------

/** Dashes along the line where the tank stops, with a dash round every corner. */
const BORDER_DASHES = 28;
const BORDER_PITCH = (2 * WORLD_BOUND) / BORDER_DASHES;
const BORDER_HALF_DASH = BORDER_PITCH * 0.31;
const BORDER_HALF_WIDTH = 0.36;
const BORDER_EDGE = 0.13;

// --- The material -----------------------------------------------------------------------

const VERTEX = /* glsl */ `
attribute float shore;
varying vec3 vGround;
varying float vShore;`;

const FRAGMENT = /* glsl */ `
uniform sampler2D mask;
uniform vec3 ${Object.keys(GROUND_COLORS).join(', ')};
varying vec3 vGround;
varying float vShore;
float inside(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }`;

const PAINT = /* glsl */ `
{
  vec3 c = diffuseColor.rgb;
  float px = max(length(dFdx(vGround.xz)), length(dFdy(vGround.xz)));
  float depth = ${WATER_LEVEL.toFixed(2)} - vGround.y;

  c = mix(c, sand, inside(vShore, px));
  c = mix(c, sandWet, inside(-depth - 0.16, max(fwidth(depth), 1e-4)));
  c = mix(c, lakebed, smoothstep(0.0, 1.4, depth));

  vec4 m = (texture2D(mask, vGround.xz / ${(2 * MASK_HALF).toFixed(2)} + 0.5) - 0.5) * ${(2 * RANGE).toFixed(1)};
  c = mix(c, shoulder, inside(m.r - 0.45, px));
  c = mix(c, asphaltWorn, inside(m.r, px));
  c = mix(c, asphalt, inside(m.r + 0.28, px));

  c = mix(c, dirtRim, inside(m.b, px));
  c = mix(c, dirt, inside(m.b + 0.35, px));

  vec2 slab = abs(fract(vec2(vGround.x + vGround.z, vGround.x - vGround.z) / 2.2) - 0.5) * 2.2;
  c = mix(c, kerb, inside(m.a, px));
  c = mix(c, paving, inside(m.a + ${KERB_WIDTH.toFixed(2)}, px));
  c = mix(c, pavingJoint, inside(max(min(slab.x, slab.y) - 0.05, m.a + 0.4), px));

  c = mix(c, roadPaint, 0.92 * inside(m.g, px));

  vec2 fromLine = abs(vGround.xz) - ${WORLD_BOUND.toFixed(1)};
  float across = max(fromLine.x, fromLine.y);
  float along = fromLine.x > fromLine.y ? vGround.z : vGround.x;
  along = abs(fract((along + ${WORLD_BOUND.toFixed(1)}) / ${BORDER_PITCH.toFixed(5)} + 0.5) - 0.5) * ${BORDER_PITCH.toFixed(5)};
  float dash = max(abs(across) - ${BORDER_HALF_WIDTH.toFixed(2)}, along - ${BORDER_HALF_DASH.toFixed(3)});
  c = mix(c, borderEdge, 0.75 * inside(dash - ${BORDER_EDGE.toFixed(2)}, px));
  c = mix(c, border, inside(dash, px));
  diffuseColor.rgb = c;
}`;

export function createGroundMaterial(mask: THREE.Texture): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mask = { value: mask };
    for (const [name, color] of Object.entries(GROUND_COLORS)) shader.uniforms[name] = { value: color };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;\nvShore = shore;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${PAINT}`);
  };
  return material;
}

/** Per-facet colours of the open ground for non-indexed triangles that face up. */
export function paintFacets(
  positions: Float32Array,
  seed: number,
  { paddy = () => 0, bareSlope = BARE_SLOPE }: { paddy?: (x: number, z: number) => number; bareSlope?: number } = {},
): Float32Array {
  const colors = new Float32Array(positions.length);
  const tone = new THREE.Color();
  for (let f = 0; f < positions.length; f += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = positions.subarray(f, f + 9);
    const x = (ax + bx + cx) / 3;
    const y = (ay + by + cy) / 3;
    const z = (az + bz + cz) / 3;
    const flat = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const slope = Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / flat;

    grassTone(x, z, y, seed, tone);
    if (paddy(x, z) > 0.5) {
      // Every field is of one ripeness, up to the bank that a facet makes where it climbs.
      const climb = Math.max(ay, by, cy) - Math.min(ay, by, cy);
      const field = Math.round(Math.min(ay, by, cy) / PADDY_STEP);
      if (climb > PADDY_STEP * 0.4) tone.copy(EARTH_DARK);
      else tone.copy(PADDY).lerp(PADDY_RIPE, noise(field, 3, 1, seed + 6));
    } else {
      const bare = smoothstep(bareSlope * 0.85, bareSlope * 1.1, slope + 0.2 * (noise(x, z, 5, seed + 5) - 0.6));
      tone.lerp(EARTH, 0.9 * bare);
    }
    tone.multiplyScalar(0.95 + 0.1 * noise(x * 7, z * 7, 1, seed + 4));
    for (let v = 0; v < 9; v += 3) tone.toArray(colors, f + v);
  }
  return colors;
}
