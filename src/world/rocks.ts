/**
 * rocks.ts — the stones of the scenery layout: flat slabs, stones and a few boulders.
 *
 * Every stone is a convex shape, so its surface is the lowest of a few planes. The
 * mesh is made of those same planes, and rockHeight() reads them: what the tracks
 * climb and shells hit is exactly what is drawn. All stones are one mesh.
 *
 * The tank climbs them. Only a boulder too high for the tracks is a collider as well.
 */

import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Collider, GameContext } from '../types';
import { makeRng } from '../util/rng';
import { createPuffs } from './scenery/puffs';

export interface Rock {
  x: number;
  z: number;
  /** Nothing of it lies further from (x, z). */
  radius: number;
  top: number;
  /** Upper planes, three numbers each: height = a·dx + b·dz + c, from (x, z). */
  planes: Float64Array;
}

export interface Rocks {
  list: readonly Rock[];
  /** How far along `from` → `to` (0..1) a shell strikes a stone, which then gives off dust; or null. */
  hitTest(from: THREE.Vector3, to: THREE.Vector3): number | null;
  update(dt: number): void;
}

/** Where a group of stones lies. `scale` is its size: 1 spreads about 1.2 around (x, z). */
export interface RockSpot {
  x: number;
  z: number;
  scale: number;
}

const SEED_SALT = 0x70c4b1d;
/** Highest a stone gets, and from where the tracks no longer take it. */
const BOULDER = 0.85;
const CLIMB = 0.7;
/** A boulder is as wide to the hull as it is at this height. */
const HULL_MEETS = 0.4;
/** Faces steeper than this are sides, not ground. */
const FACE_UP = 0.02;
const SHELL_STEP = 0.12;

const GREY = [0.255, 0.267, 0.278] as const;
const DARK = [0.102, 0.11, 0.122] as const;
const EARTH = [0.333, 0.275, 0.204] as const;
const MOSS = [0.145, 0.204, 0.078] as const;

/** Height of a rock's surface at (x, z), or -Infinity beside it. */
export function rockHeight(rock: Rock, x: number, z: number): number {
  const dx = x - rock.x;
  const dz = z - rock.z;
  if (dx * dx + dz * dz > rock.radius * rock.radius) return -Infinity;
  const { planes } = rock;
  let y = Infinity;
  for (let i = 0; i < planes.length; i += 3) y = Math.min(y, planes[i] * dx + planes[i + 1] * dz + planes[i + 2]);
  return y;
}

/** A stone `high` and about `wide` in radius: a squashed half ball of points with a broken top. */
function shape(rng: () => number, high: number, wide: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const add = (a: number, r: number, y: number): void => {
    points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * 0.85));
  };
  for (let i = 0; i < 14; i++) {
    const sin = rng() * 0.95;
    add(rng() * Math.PI * 2, Math.sqrt(1 - sin * sin) * wide * (0.85 + rng() * 0.3), sin * high);
  }
  for (let i = 0; i < 5; i++) add(i * 1.257 + rng() * 0.5, wide * 0.45, high * (0.88 + rng() * 0.12));
  // A foot below the ground, wider than the rest: no gap where the ground falls away,
  // and no overhang, which the planes could not tell.
  for (let i = 0; i < 7; i++) add(((i + rng() * 0.3) / 7) * Math.PI * 2, wide * 1.32, -Math.max(high, wide * 0.8));
  return new ConvexGeometry(points);
}

function paint(geometry: THREE.BufferGeometry, high: number, rng: () => number): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = new Float32Array(position.count * 3);
  const light = 0.85 + rng() * 0.35;
  const mossy = rng() < 0.4;
  for (let i = 0; i < position.count; i += 3) {
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3 / high;
    const up = normal.getY(i);
    const pick = rng();
    let tone: readonly number[] = GREY;
    if (up < 0.35 && y < 0.55) tone = DARK;
    else if (up > 0.6 && mossy && pick < 0.45) tone = MOSS;
    else if (pick < 0.22) tone = EARTH;
    const shade = light * (0.92 + rng() * 0.16);
    for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) color[(i + v) * 3 + c] = tone[c] * shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
}

export function createRocks(ctx: GameContext, spots: readonly RockSpot[]): Rocks {
  const rng = makeRng(ctx.seed ^ SEED_SALT);
  const between = (a: number, b: number): number => a + rng() * (b - a);
  const list: Rock[] = [];
  const shapes: THREE.BufferGeometry[] = [];

  function add(x: number, z: number, high: number, wide: number): void {
    const geometry = shape(rng, high, wide);
    geometry.deleteAttribute('uv');
    paint(geometry, high, rng);
    const y = ctx.sampleGround(x, z).height - 0.02;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const planes: number[] = [];
    let radius = 0;
    let wideAtHull = 0;
    for (let i = 0; i < position.count; i++) {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
      radius = Math.max(radius, Math.hypot(px, pz));
      if (py > HULL_MEETS) wideAtHull = Math.max(wideAtHull, Math.hypot(px, pz));
      const up = normal.getY(i);
      if (i % 3 || up < FACE_UP) continue;
      const [a, b] = [-normal.getX(i) / up, -normal.getZ(i) / up];
      planes.push(a, b, y + py - a * px - b * pz);
    }
    list.push({ x, z, radius, top: y + high, planes: Float64Array.from(planes) });
    if (high > CLIMB) {
      const boulder: Collider = { x, z, radius: wideAtHull };
      ctx.colliders.push(boulder);
    }
    shapes.push(geometry.translate(x, y, z));
  }

  for (const { x, z, scale } of spots) {
    const kind = rng();
    // The biggest places get the boulders.
    const high = scale > 0.75 && kind < 0.45 ? between(0.55, BOULDER) : kind < 0.7 ? between(0.3, 0.55) : between(0.14, 0.26);
    const wide = scale * between(0.62, 0.8) + (high < 0.3 ? 0.12 : 0);
    add(x, z, high, Math.max(wide, high * 1.05));
    const around = 2 + Math.floor(rng() * 3);
    const turn = rng() * Math.PI * 2;
    for (let i = 0; i < around; i++) {
      const a = turn + (i / around) * Math.PI * 2 + between(-0.5, 0.5);
      const small = between(0.1, 0.3) * Math.max(0.75, scale);
      const d = wide + between(0.1, 0.45);
      add(x + Math.cos(a) * d, z + Math.sin(a) * d, small, small * between(1.2, 1.9) + 0.06);
    }
  }

  const puffs = createPuffs();
  if (shapes.length > 0) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    material.name = 'rocks';
    const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
    mesh.name = 'rocks';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    ctx.scene.add(mesh, puffs.mesh);
  }

  function hitTest(from: THREE.Vector3, to: THREE.Vector3): number | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const low = Math.min(from.y, to.y);
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / SHELL_STEP));
    for (const rock of list) {
      if (low > rock.top) continue;
      const reach = rock.radius + Math.hypot(dx, dz);
      if (Math.abs(from.x - rock.x) > reach || Math.abs(from.z - rock.z) > reach) continue;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const y = from.y + dy * t;
        if (y > rockHeight(rock, from.x + dx * t, from.z + dz * t)) continue;
        puffs.dust(from.x + dx * t, y + 0.1, from.z + dz * t, 0.35);
        return t;
      }
    }
    return null;
  }

  return { list, hitTest, update: puffs.update };
}
