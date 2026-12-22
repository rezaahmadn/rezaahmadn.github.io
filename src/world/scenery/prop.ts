/**
 * prop.ts — one piece of scenery as it stands in the world: its spring, what stops the
 * tank and shells, and how it goes over when it is felled.
 */

import * as THREE from 'three';
import type { Collider, GameContext } from '../../types';
import { kindOf, type Kind } from './catalog';
import type { Prop } from './layout';

/** Things on a slope take shells this far below their foot. */
const FOOTING = 1;
/** Lean of a plant right under the tank. */
export const FLAT = 1.25;
/** A flattened plant is this much shorter. */
const SQUASH = 0.45;
const REST_EPS = 1e-3;

const ROLL_DRAG = 3.5;
const FALL_START = 0.9;
const FALL_GRAVITY = 6;
const BOUNCE = 0.3;
const LIE_SECONDS = 0.8;
const SINK_SECONDS = 1.3;

/** Upright cylinder that stops shells, from `bottom` to the top of its prop. */
export interface Target {
  x: number;
  z: number;
  radius: number;
  bottom: number;
}

/** `broken` props are drawn by wrecks.ts or ruins.ts. */
export type Phase = 'stands' | 'falls' | 'lies' | 'gone' | 'broken';

export interface LiveProp extends Prop {
  spec: Kind;
  /** Heading, plus the slope of the ground for things that stand flat on it. */
  base: THREE.Quaternion;
  /** Lean as a vector: its direction on the ground, its length in radians. */
  tiltX: number;
  tiltZ: number;
  speedX: number;
  speedZ: number;
  /** Lean the spring returns to. */
  goalX: number;
  goalZ: number;
  phase: Phase;
  fallX: number;
  fallZ: number;
  angle: number;
  /** Angle at which it lies, on the slope it falls along. */
  rest: number;
  spin: number;
  age: number;
  bounced: boolean;
  opacity: number;
  /** Speed at which it rolls away from a light push. */
  rollX: number;
  rollZ: number;
  /** Seconds since the tank last nudged it without breaking it. */
  sinceNudge: number;
  colliders: Collider[];
  targets: Target[];
  /** Its matrix has to be written again. */
  dirty: boolean;
  matrix: THREE.Matrix4;
}

const UP = new THREE.Vector3(0, 1, 0);
const _axis = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _arm = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _lean = new THREE.Quaternion();
const _turn = new THREE.Quaternion();

export function leanTo(x: number, z: number, angle: number): THREE.Quaternion {
  return _lean.setFromAxisAngle(_axis.set(z, 0, -x), angle);
}

/** Vehicles and the tanks on display stand on the ground as it slopes; the rest stands upright. */
const hugsGround = (kind: Kind): boolean => !!kind.breaks?.rolls || kind.breaks?.bits === 'bike' || kind.puff === 'spark';

/** Share of its room over which something feels the slope it stands on. */
export const SLOPE_REACH = 0.6;

/** Heading `yaw` on the slope `reach` around (x, z). */
export function onSlope(ctx: GameContext, x: number, z: number, yaw: number, reach: number, out: THREE.Quaternion): THREE.Quaternion {
  const west = ctx.sampleGround(x - reach, z).height;
  const east = ctx.sampleGround(x + reach, z).height;
  const north = ctx.sampleGround(x, z - reach).height;
  const south = ctx.sampleGround(x, z + reach).height;
  _axis.set(west - east, 2 * reach, north - south).normalize();
  return out.setFromAxisAngle(UP, yaw).premultiply(_turn.setFromUnitVectors(UP, _axis));
}

export function bringToLife(ctx: GameContext, prop: Prop): LiveProp {
  const spec = kindOf(prop.kind);
  const base = new THREE.Quaternion().setFromAxisAngle(UP, prop.yaw);
  if (hugsGround(spec)) onSlope(ctx, prop.x, prop.z, prop.yaw, spec.room * prop.scale * SLOPE_REACH, base);
  const cos = Math.cos(prop.yaw);
  const sin = Math.sin(prop.yaw);
  const circle = (x: number, z: number, radius: number): Collider => ({
    x: prop.x + (x * cos + z * sin) * prop.scale,
    z: prop.z + (z * cos - x * sin) * prop.scale,
    radius: radius * prop.scale,
  });
  const live: LiveProp = {
    ...prop,
    spec,
    base,
    colliders: spec.solid.map(([x, z, radius]) => circle(x, z, radius)),
    targets: (spec.parts ?? [[0, 0, spec.hit, 0] as const]).map(([x, z, radius, underside]) => ({
      ...circle(x, z, radius),
      bottom: prop.y + (underside > 0 ? underside * prop.scale : -FOOTING),
    })),
    tiltX: 0, tiltZ: 0, speedX: 0, speedZ: 0, goalX: 0, goalZ: 0,
    phase: 'stands', fallX: 0, fallZ: 0, angle: 0, rest: 0, spin: 0, age: 0, bounced: false,
    opacity: 1, rollX: 0, rollZ: 0, sinceNudge: Infinity, dirty: false, matrix: new THREE.Matrix4(),
  };
  writeMatrix(live);
  return live;
}

export function writeMatrix(p: LiveProp): void {
  const { snap } = p.spec;
  if (snap && (p.phase === 'falls' || p.phase === 'lies')) {
    const cut = snap.cut * p.scale;
    // The butt slides off the stump and drops to the ground as it goes over.
    const off = Math.min(1, p.angle / p.rest) ** 2;
    const sunk = snap.stays ? 0 : Math.max(0, p.age - LIE_SECONDS) * 0.9;
    leanTo(p.fallX, p.fallZ, p.angle);
    _arm.set(0, -cut, 0).applyQuaternion(_lean);
    _pos.set(p.x + p.fallX * off * 0.5, p.y + cut * (1 - 0.7 * off) - sunk, p.z + p.fallZ * off * 0.5).add(_arm);
    p.matrix.compose(_pos, _lean.multiply(p.base), _scale.setScalar(p.scale));
    return;
  }
  const angle = Math.hypot(p.tiltX, p.tiltZ);
  if (angle > 1e-5) leanTo(p.tiltX / angle, p.tiltZ / angle, angle);
  else _lean.identity();
  const flat = p.spec.soft === 'springs' ? 1 - SQUASH * Math.min(1, angle / FLAT) : 1;
  p.matrix.compose(_pos.set(p.x, p.y, p.z), _lean.multiply(p.base), _scale.set(p.scale, p.scale * flat, p.scale));
}

export function swing(p: LiveProp, dt: number): void {
  const { stiffness, damping } = p.spec.swing;
  p.speedX += ((p.goalX - p.tiltX) * stiffness - p.speedX * damping) * dt;
  p.speedZ += ((p.goalZ - p.tiltZ) * stiffness - p.speedZ * damping) * dt;
  const still =
    Math.abs(p.speedX) + Math.abs(p.speedZ) < REST_EPS * 4 &&
    Math.abs(p.goalX - p.tiltX) + Math.abs(p.goalZ - p.tiltZ) < REST_EPS;
  if (still) return;
  p.tiltX += p.speedX * dt;
  p.tiltZ += p.speedZ * dt;
  p.dirty = true;
}

/** Roll on over the ground with everything that belongs to it. */
export function roll(ctx: GameContext, p: LiveProp, dt: number): void {
  if (p.rollX === 0 && p.rollZ === 0) return;
  const dx = p.rollX * dt;
  const dz = p.rollZ * dt;
  const { height } = ctx.sampleGround(p.x + dx, p.z + dz);
  const dy = height - p.y;
  p.x += dx;
  p.z += dz;
  p.y = height;
  onSlope(ctx, p.x, p.z, p.yaw, p.spec.room * p.scale * SLOPE_REACH, p.base);
  for (const c of p.colliders) {
    c.x += dx;
    c.z += dz;
  }
  for (const t of p.targets) {
    t.x += dx;
    t.z += dz;
    t.bottom += dy;
  }
  const ease = Math.exp(-ROLL_DRAG * dt);
  p.rollX = Math.abs(p.rollX) > 0.02 ? p.rollX * ease : 0;
  p.rollZ = Math.abs(p.rollZ) > 0.02 ? p.rollZ * ease : 0;
  p.dirty = true;
}

/** Start to go over toward (x, z), pushed at `spin` radians/s. */
export function fell(ctx: GameContext, p: LiveProp, x: number, z: number, spin = FALL_START): void {
  p.phase = 'falls';
  p.fallX = x;
  p.fallZ = z;
  p.angle = Math.hypot(p.tiltX, p.tiltZ);
  p.spin = spin;
  const long = p.spec.height * p.scale;
  const drop = p.y - ctx.sampleGround(p.x + x * long * 0.8, p.z + z * long * 0.8).height;
  p.rest = p.spec.snap!.rest + THREE.MathUtils.clamp(Math.atan2(drop, long * 0.8), -0.5, 0.4);
}

/** One step of a fall. Returns true at the moment it hits the ground. */
export function topple(p: LiveProp, dt: number): boolean {
  const { stays } = p.spec.snap!;
  if (p.phase === 'lies') {
    if (stays) return false;
    p.dirty = true;
    p.age += dt;
    const sinking = p.age - LIE_SECONDS;
    p.opacity = 1 - THREE.MathUtils.clamp(sinking / SINK_SECONDS, 0, 1);
    if (sinking >= SINK_SECONDS) p.phase = 'gone';
    return false;
  }
  p.dirty = true;
  p.spin += (1 + Math.sin(p.angle) * FALL_GRAVITY) * dt;
  p.angle += p.spin * dt;
  if (p.angle < p.rest || p.spin < 0) return false;
  p.angle = p.rest;
  if (p.bounced) {
    p.phase = 'lies';
    return false;
  }
  p.bounced = true;
  p.spin *= -BOUNCE;
  return true;
}
