/**
 * landform.ts — the natural shape of the land for a seed, before anything is built
 * on it: height at (x, z) as a plain function.
 *
 * Low ground around the spawn, rolling hills that grow toward the rim, one long
 * ridge with a steep face, a hillside cut into rice terraces, and the lake with an
 * islet. The ridge and the terraces are turned toward the camera, which looks from
 * +x/+z, so their steep sides are seen and never hide what is behind them.
 */

import { LAKE_CENTER, SPAWN_FLAT_RADIUS, WATER_LEVEL, WORLD_SIZE } from '../config';
import { makeRng } from '../util/rng';
import { noise, smoothstep } from './noise';

export interface Landform {
  height(x: number, z: number): number;
  /** How much of the ground at (x, z) is rice terrace, 0 to 1. */
  paddy(x: number, z: number): number;
  /** True on the rice terraces and right beside them. */
  isField(x: number, z: number): boolean;
}

const RIM = WORLD_SIZE / 2;
const SALT = 0x3a9d;

/** Below this the land sinks ever more slowly, and never by more than HOLLOW. */
const LOWLAND = 0.3;
const HOLLOW = 0.95;
const LAKE_DEPTH = 2.7;
/** Land this far from the shore no longer slopes down to the lake. */
const LAKE_BASIN = 14;
const SHORE_SLOPE = 0.15;
const ISLET_RADIUS = 5;

const RIDGE_HEIGHT = 4.4;
const RIDGE_HALF_LENGTH = 27;
/** Reach of the ridge's steep face and of its long back. */
const RIDGE_FACE = 6.5;
const RIDGE_BACK = 15;

const PADDY_RADIUS = 15;
/** The hill the terraces are cut into: its top is this far behind them as the camera sees it. */
const PADDY_BEHIND = 9;
const PADDY_REACH = 27;
const PADDY_HEIGHT = 4.8;
export const PADDY_STEP = 0.85;
/** Share of each step that is bank rather than field. */
const PADDY_BANK = 0.2;

const LAKE_BEARING = Math.atan2(LAKE_CENTER.z, LAKE_CENTER.x);

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export function createLandform(seed: number): Landform {
  const rng = makeRng(seed ^ SALT);
  const between = (a: number, b: number): number => a + rng() * (b - a);
  /** Noise in [-1, 1], its lattice turned away from the map's own axes. */
  const wave = (x: number, z: number, size: number, salt: number): number =>
    2 * noise(x * 0.8 - z * 0.6, x * 0.6 + z * 0.8, size, seed + salt) - 1;

  // The ridge and the terraces take the two sides of the map the lake leaves free.
  const side = rng() < 0.5 ? 1 : -1;
  const ridgeBearing = LAKE_BEARING + side * between(1.75, 2.35);
  const ridgeOut = between(33, 39);
  const ridge = { x: Math.cos(ridgeBearing) * ridgeOut, z: Math.sin(ridgeBearing) * ridgeOut };
  const ridgeTurn = ridgeBearing + Math.PI / 2 + between(-0.35, 0.35);
  const [ridgeX, ridgeZ] = [Math.cos(ridgeTurn), Math.sin(ridgeTurn)];
  const faceSign = ridgeX - ridgeZ > 0 ? 1 : -1;

  const paddyBearing = LAKE_BEARING - side * between(1.5, 2.2);
  const paddyOut = between(49, 53);
  const paddyAt = { x: Math.cos(paddyBearing) * paddyOut, z: Math.sin(paddyBearing) * paddyOut };
  const paddyTop = { x: paddyAt.x - PADDY_BEHIND * Math.SQRT1_2, z: paddyAt.z - PADDY_BEHIND * Math.SQRT1_2 };

  const lakeTurn = between(0, Math.PI);
  const [lakeX, lakeZ] = [Math.cos(lakeTurn), Math.sin(lakeTurn)];
  const lobes = ([[2, 2.4], [3, 1.5], [5, 0.6]] as const).map(([n, size]) => ({
    n,
    size: size * between(0.6, 1),
    phase: between(0, 2 * Math.PI),
  }));
  const isletBearing = between(0, 2 * Math.PI);
  const islet = { x: LAKE_CENTER.x + Math.cos(isletBearing) * 5, z: LAKE_CENTER.z + Math.sin(isletBearing) * 5 };

  /** Distance to the lake's shore, negative on the water. */
  function fromShore(x: number, z: number): number {
    const dx = x - LAKE_CENTER.x;
    const dz = z - LAKE_CENTER.z;
    const along = (dx * lakeX + dz * lakeZ) / 1.18;
    const across = (dz * lakeX - dx * lakeZ) * 1.02;
    const a = Math.atan2(across, along);
    let radius = 13.2;
    for (const { n, size, phase } of lobes) radius += size * Math.sin(n * a + phase);
    return Math.hypot(along, across) - radius - 0.9 * wave(x, z, 5, 17);
  }

  function ridgeHeight(x: number, z: number): number {
    const dx = x - ridge.x;
    const dz = z - ridge.z;
    const along = dx * ridgeX + dz * ridgeZ;
    const end = 1 - smoothstep(RIDGE_HALF_LENGTH * 0.55, RIDGE_HALF_LENGTH, Math.abs(along));
    if (end === 0) return 0;
    const across = (dz * ridgeX - dx * ridgeZ) * faceSign + 5 * wave(along, 0, 15, 5);
    const reach = across > 0 ? RIDGE_FACE : RIDGE_BACK;
    const crest = 0.72 + 0.28 * wave(along, 9, 11, 6);
    return RIDGE_HEIGHT * crest * end * (1 - smoothstep(0, reach, Math.abs(across)));
  }

  function paddy(x: number, z: number): number {
    const d = Math.hypot(x - paddyAt.x, z - paddyAt.z) + 3 * wave(x, z, 9, 8);
    return 1 - smoothstep(PADDY_RADIUS - 2, PADDY_RADIUS, d);
  }

  function height(x: number, z: number): number {
    const r = Math.hypot(x, z);
    const calm = smoothstep(10, 42, r);
    const rim = smoothstep(RIM * 0.55, RIM * 1.02, (x ** 4 + z ** 4) ** 0.25);

    let h = 1.1 + 0.7 * calm + (1.3 + 2.7 * calm) * wave(x, z, 25, 1) + (0.45 + 0.6 * calm) * wave(x, z, 11, 2);
    h += 2.6 * rim + ridgeHeight(x, z);
    h += 0.12 * wave(x, z, 3.5, 3);

    const hill = Math.hypot(x - paddyTop.x, z - paddyTop.z);
    if (hill < PADDY_REACH) {
      const slope = 0.4 + 0.3 * h + PADDY_HEIGHT * (1 - hill / PADDY_REACH);
      h = mix(h, slope, 1 - smoothstep(PADDY_REACH * 0.5, PADDY_REACH, hill));
      const terraced = paddy(x, z);
      if (terraced > 0) {
        const step = h / PADDY_STEP;
        const field = Math.floor(step);
        h = mix(h, (field + smoothstep(1 - PADDY_BANK, 1, step - field)) * PADDY_STEP, terraced);
      }
    }
    // Hollows flatten out instead of reaching down to the water.
    if (h < LOWLAND) h = LOWLAND - HOLLOW * (1 - Math.exp((h - LOWLAND) / 1.6));
    h *= smoothstep(SPAWN_FLAT_RADIUS + 1, SPAWN_FLAT_RADIUS + 13, r);

    const shore = fromShore(x, z);
    if (shore >= LAKE_BASIN) return h;
    if (shore > 0) return mix(WATER_LEVEL + SHORE_SLOPE * shore, h, smoothstep(0, LAKE_BASIN, shore));
    const bed = WATER_LEVEL - LAKE_DEPTH * smoothstep(-2, 9.5, -shore) + LAKE_DEPTH * smoothstep(-2, 9.5, 0);
    const top = 1.3 * (1 - smoothstep(0, ISLET_RADIUS, Math.hypot(x - islet.x, z - islet.z)));
    return top > 0 ? mix(bed, WATER_LEVEL + 0.85, Math.min(1, top)) : bed;
  }

  return { height, paddy, isField: (x, z) => paddy(x, z) > 0.3 };
}
