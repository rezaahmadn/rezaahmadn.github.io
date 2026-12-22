/**
 * wrecks.ts — vehicles and stalls after they are broken.
 *
 * A hit swaps the model for its wreck, which starts at the height the thing had and
 * crumples down to its own. From then on it stays, and the tank flattens it where its
 * tracks press: each corner of the footprint has its own `crush` and the shader blends
 * between them, so a car goes down first where the tank climbs on. What is left is a
 * bump that the tracks ride over.
 */

import * as THREE from 'three';
import type { Bump, GameContext } from '../../types';
import { createBatch, type Batch } from './batch';
import type { Footprint } from './footprint';
import { sceneryMaterials } from './models';
import { onSlope, SLOPE_REACH, type LiveProp } from './prop';

/** Share of its height a wreck can lose under the tank. */
const FLATTEN = 0.84;
/** Wider when flat. */
const SPREAD = 0.14;
/** How fast the full weight presses a corner down (1/s). */
const PRESS = 2.6;
/** How fast the metal follows. */
const FOLLOW = 16;
/** A bump is a smooth heap: this share of the wreck's height carries the tracks. */
const FIRM = 0.72;
const LEAST_BUMP = 0.05;
/** Sheet metal and planks give way under the tracks: no wreck lifts them higher. */
const MOST_BUMP = 0.5;
const DRAG = 4.2;
const GRAVITY = 11;

const LOOK = sceneryMaterials(
  {
    name: 'wreck',
    head: /* glsl */ `
attribute vec2 aAt;
attribute vec4 aCrush;
attribute vec2 aShear;
`,
    body: /* glsl */ `
vOpacity = 1.0;
vPlant = 0.0;
vClears = 0.0;
float crush = mix(mix(aCrush.x, aCrush.y, aAt.x), mix(aCrush.z, aCrush.w, aAt.x), aAt.y);
float high = max(transformed.y, 0.0);
transformed.xz *= 1.0 + ${SPREAD.toFixed(2)} * max(crush, 0.0);
transformed.xz += aShear * high;
transformed.y = min(transformed.y, 0.0) + high * (1.0 - ${FLATTEN.toFixed(2)} * crush);
`,
  },
  true,
);

/** Size of a wreck model over the ground, in its own frame. */
interface Shape {
  middle: THREE.Vector2;
  half: THREE.Vector2;
  height: number;
}

interface Wreck {
  p: LiveProp;
  shape: Shape;
  /** At the corners (-x -z), (+x -z), (-x +z), (+x +z): 1 is flat, below 0 is taller than the model. */
  crush: Float32Array;
  goal: Float32Array;
  /** How far the top leans per unit of height, in its own frame. */
  shearX: number;
  shearZ: number;
  goalShearX: number;
  goalShearZ: number;
  vx: number;
  vy: number;
  vz: number;
  /** Height above the ground while it hops. */
  hop: number;
  spin: number;
  bumps: Bump[];
  still: boolean;
}

export interface Wrecks {
  batches: Batch[];
  /** Turn it into its wreck, pushed along (dx, dz) at `speed`; `lift` throws it up. */
  wreck(p: LiveProp, dx: number, dz: number, speed: number, lift: number): void;
  update(dt: number, foot: Footprint): void;
}

/** Marks where each vertex is over the footprint, for the shader. */
function measure(geometry: THREE.BufferGeometry): Shape {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const pos = geometry.getAttribute('position');
  const at = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    at[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x);
    at[i * 2 + 1] = (pos.getZ(i) - min.z) / (max.z - min.z);
  }
  geometry.setAttribute('aAt', new THREE.BufferAttribute(at, 2));
  return {
    middle: new THREE.Vector2((min.x + max.x) / 2, (min.z + max.z) / 2),
    half: new THREE.Vector2((max.x - min.x) / 2, (max.z - min.z) / 2),
    height: max.y,
  };
}

export function createWrecks(ctx: GameContext, props: readonly LiveProp[], models: ReadonlyMap<string, THREE.BufferGeometry>): Wrecks {
  const batches: Batch[] = [];
  const byProp = new Map<LiveProp, Wreck>();
  const lying: Wreck[] = [];

  const write = (p: LiveProp, n: number, mesh: THREE.InstancedMesh, { aCrush, aShear }: Readonly<Record<string, THREE.InstancedBufferAttribute>>): void => {
    const w = byProp.get(p)!;
    mesh.setMatrixAt(n, p.matrix);
    aCrush.setXYZW(n, w.crush[0], w.crush[1], w.crush[2], w.crush[3]);
    aShear.setXY(n, w.shearX, w.shearZ);
  };

  const wrecked = props.filter((p) => p.spec.breaks?.how === 'wreck' && models.has(`${p.kind}-wreck`));
  for (const kind of new Set(wrecked.map((p) => p.kind))) {
    const geometry = models.get(`${kind}-wreck`)!;
    const shape = measure(geometry);
    const members = wrecked.filter((p) => p.kind === kind);
    for (const p of members) {
      byProp.set(p, {
        p, shape,
        crush: new Float32Array(4), goal: new Float32Array(4),
        shearX: 0, shearZ: 0, goalShearX: 0, goalShearZ: 0,
        vx: 0, vy: 0, vz: 0, hop: 0, spin: 0, bumps: [], still: false,
      });
    }
    batches.push(
      createBatch({
        name: `${kind}-wreck`, geometry, look: LOOK, members,
        attributes: { aCrush: 4, aShear: 2 },
        shows: (p) => p.phase === 'broken',
        write,
      }),
    );
  }

  /** World offset of corner `i` of the footprint, `share` of the way out from its middle. */
  const corner = { x: 0, z: 0 };
  function cornerOf({ p, shape }: Wreck, i: number, share: number): typeof corner {
    const x = (shape.middle.x + (i & 1 ? 1 : -1) * shape.half.x * share) * p.scale;
    const z = (shape.middle.y + (i & 2 ? 1 : -1) * shape.half.y * share) * p.scale;
    const cos = Math.cos(p.yaw);
    const sin = Math.sin(p.yaw);
    corner.x = p.x + x * cos + z * sin;
    corner.z = p.z + z * cos - x * sin;
    return corner;
  }

  /** Bumps follow the wreck: one for each half along its longer side. */
  function setBumps(w: Wreck): void {
    const { p, shape, bumps, crush } = w;
    const longX = shape.half.x >= shape.half.y;
    const [long, short] = longX ? [shape.half.x, shape.half.y] : [shape.half.y, shape.half.x];
    for (let b = 0; b < bumps.length; b++) {
      const side = b === 0 ? -1 : 1;
      const x = (shape.middle.x + (longX ? side * long * 0.42 : 0)) * p.scale;
      const z = (shape.middle.y + (longX ? 0 : side * long * 0.42)) * p.scale;
      const cos = Math.cos(p.yaw);
      const sin = Math.sin(p.yaw);
      const bump = bumps[b];
      bump.x = p.x + x * cos + z * sin;
      bump.z = p.z + z * cos - x * sin;
      bump.radius = Math.max(short, long * 0.62) * p.scale;
      const [i, j] = longX ? [b, b + 2] : [b * 2, b * 2 + 1];
      const pressed = Math.max(0, (crush[i] + crush[j]) / 2);
      bump.height = Math.max(LEAST_BUMP, Math.min(MOST_BUMP, shape.height * p.scale * FIRM) * (1 - FLATTEN * pressed));
    }
  }

  function wreck(p: LiveProp, dx: number, dz: number, speed: number, lift: number): void {
    const w = byProp.get(p);
    if (!w) return;
    p.phase = 'broken';
    p.tiltX = p.tiltZ = 0;
    const { crush, goal, shape } = w;
    // As tall as it stood, so that it visibly folds.
    const before = (1 - (p.spec.height / shape.height)) / FLATTEN;
    const cos = Math.cos(p.yaw);
    const sin = Math.sin(p.yaw);
    const localX = dx * cos - dz * sin;
    const localZ = dz * cos + dx * sin;
    for (let i = 0; i < 4; i++) {
      crush[i] = Math.min(0, before);
      // The side that was hit is dented.
      const facing = (i & 1 ? 1 : -1) * localX + (i & 2 ? 1 : -1) * localZ;
      goal[i] = facing < 0 ? 0.2 : 0;
    }
    w.goalShearX = localX * 0.3;
    w.goalShearZ = localZ * 0.3;
    w.vx = dx * speed;
    w.vz = dz * speed;
    w.vy = lift;
    // Off-centre hits turn it; which way does not matter for a wreck.
    w.spin = (localX * localZ > 0 ? 1 : -1) * Math.min(1, speed * 0.3);
    w.still = false;
    w.bumps = [0, 1].map(() => ({ x: p.x, z: p.z, radius: 0.5, height: LEAST_BUMP }));
    ctx.bumps.push(...w.bumps);
    lying.push(w);
    p.dirty = true;
  }

  function slide(w: Wreck, dt: number): boolean {
    const { p } = w;
    const moving = Math.abs(w.vx) + Math.abs(w.vz) + Math.abs(w.spin) > 0.02 || w.hop > 0 || w.vy > 0;
    if (!moving) return false;
    p.x += w.vx * dt;
    p.z += w.vz * dt;
    p.yaw += w.spin * dt;
    if (w.hop > 0 || w.vy > 0) {
      w.vy -= GRAVITY * dt;
      w.hop += w.vy * dt;
      if (w.hop <= 0) {
        w.hop = 0;
        w.vy = w.vy < -1.5 ? -w.vy * 0.25 : 0;
      }
    } else {
      const ease = Math.exp(-DRAG * dt);
      w.vx *= ease;
      w.vz *= ease;
      w.spin *= ease;
    }
    p.y = ctx.sampleGround(p.x, p.z).height + w.hop;
    onSlope(ctx, p.x, p.z, p.yaw, p.spec.room * p.scale * SLOPE_REACH, p.base);
    return true;
  }

  function press(w: Wreck, dt: number, foot: Footprint): void {
    for (let i = 0; i < 4; i++) {
      const { x, z } = cornerOf(w, i, 0.6);
      const load = foot.load(x, z);
      if (load > 0) w.goal[i] += (1 - w.goal[i]) * (1 - Math.exp(-PRESS * load * dt));
    }
  }

  return {
    batches,
    wreck,
    update(dt, foot) {
      const follow = 1 - Math.exp(-FOLLOW * dt);
      for (const w of lying) {
        const { p, crush, goal } = w;
        const under = foot.near(p.x, p.z, 2.5);
        if (w.still && !under) continue;
        let moved = slide(w, dt);
        if (under) press(w, dt, foot);
        for (let i = 0; i < 4; i++) {
          const gap = goal[i] - crush[i];
          if (Math.abs(gap) < 1e-3) continue;
          crush[i] += gap * follow;
          moved = true;
        }
        const gapX = w.goalShearX - w.shearX;
        const gapZ = w.goalShearZ - w.shearZ;
        if (Math.abs(gapX) + Math.abs(gapZ) > 1e-3) {
          w.shearX += gapX * follow;
          w.shearZ += gapZ * follow;
          moved = true;
        }
        w.still = !moved;
        if (!moved) continue;
        setBumps(w);
        p.dirty = true;
      }
    },
  };
}
