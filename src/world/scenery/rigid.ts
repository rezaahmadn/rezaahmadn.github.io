/**
 * rigid.ts — loose boxes that tumble, bounce and come to rest on a height field.
 *
 * Each body is a box of even density. Only its eight corners touch the ground and
 * bodies do not touch each other, which is enough for rubble. Nothing is allocated
 * per step.
 */

import * as THREE from 'three';

export interface Body {
  pos: THREE.Vector3;
  turn: THREE.Quaternion;
  speed: THREE.Vector3;
  spin: THREE.Vector3;
  /** Half its size along its own axes. */
  half: THREE.Vector3;
  asleep: boolean;
  /** Seconds it has barely moved. */
  still: number;
}

/** Height of what a corner that is now at height `y` rests on. */
export type Floor = (x: number, z: number, y: number) => number;

const GRAVITY = 9.5;
const BOUNCE = 0.28;
const FRICTION = 0.55;
const STEP = 1 / 60;
/** Slower than this for SETTLE seconds and it sleeps. */
const STILL = 0.25;
const SETTLE = 0.2;
/** A slab that rests on its edge is pushed over at this rate, and gets this long for it. */
const TIP = 6;
const TIP_FOR = 0.8;

const _arm = new THREE.Vector3();
const _v = new THREE.Vector3();
const _slide = new THREE.Vector3();
const _dq = new THREE.Quaternion();

export function newBody(): Body {
  return {
    pos: new THREE.Vector3(),
    turn: new THREE.Quaternion(),
    speed: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    half: new THREE.Vector3(),
    asleep: true,
    still: 0,
  };
}

/** Change its speed by `impulse` at `arm` from its middle. */
function push(b: Body, impulse: THREE.Vector3, arm: THREE.Vector3, invInertia: number): void {
  b.speed.add(impulse);
  b.spin.x += (arm.y * impulse.z - arm.z * impulse.y) * invInertia;
  b.spin.y += (arm.z * impulse.x - arm.x * impulse.z) * invInertia;
  b.spin.z += (arm.x * impulse.y - arm.y * impulse.x) * invInertia;
}

function substep(b: Body, dt: number, floor: Floor): boolean {
  b.speed.y -= GRAVITY * dt;
  b.pos.addScaledVector(b.speed, dt);
  const rate = b.spin.length();
  if (rate > 1e-5) {
    _dq.setFromAxisAngle(_v.copy(b.spin).divideScalar(rate), rate * dt);
    b.turn.premultiply(_dq).normalize();
  }

  const { x: hx, y: hy, z: hz } = b.half;
  const invInertia = 3 / (hx * hx + hy * hy + hz * hz);
  let deepest = 0;
  let touches = 0;
  for (let i = 0; i < 8; i++) {
    _arm.set(i & 1 ? hx : -hx, i & 2 ? hy : -hy, i & 4 ? hz : -hz).applyQuaternion(b.turn);
    const y = b.pos.y + _arm.y;
    const depth = floor(b.pos.x + _arm.x, b.pos.z + _arm.z, y) - y;
    if (depth <= 0) continue;
    touches++;
    if (depth > deepest) deepest = depth;
    // Speed of the corner; its fall is stopped, and what slides is rubbed off.
    _v.crossVectors(b.spin, _arm).add(b.speed);
    if (_v.y >= 0) continue;
    const across = _arm.x * _arm.x + _arm.z * _arm.z;
    const stop = (-_v.y * (_v.y < -0.8 ? 1 + BOUNCE : 1)) / (1 + across * invInertia);
    _slide.set(_v.x, 0, _v.z);
    const slip = _slide.length();
    const grip = slip > 1e-4 ? Math.min(FRICTION * stop, slip * 0.4) / slip : 0;
    push(b, _slide.multiplyScalar(-grip).setY(stop), _arm, invInertia);
  }
  if (touches === 0) return false;
  b.pos.y += deepest * 0.6;
  b.speed.multiplyScalar(1 - 1.5 * dt);
  b.spin.multiplyScalar(1 - 4 * dt);
  return true;
}

/** Tip a slab that stands on its edge towards its flat side. True while it stands. */
function tip(b: Body, dt: number): boolean {
  const { x, y, z } = b.half;
  const least = Math.min(x, y, z);
  if (least > 0.35 * (x + y + z - least - Math.max(x, y, z))) return false;
  _v.set(x === least ? 1 : 0, y === least && x !== least ? 1 : 0, z === least && x !== least && y !== least ? 1 : 0).applyQuaternion(b.turn);
  if (_v.y < 0) _v.negate();
  if (_v.y > 0.75) return false;
  b.spin.x -= _v.z * TIP * dt;
  b.spin.z += _v.x * TIP * dt;
  return true;
}

export function moveBody(b: Body, dt: number, floor: Floor): void {
  if (b.asleep) return;
  let touches = false;
  for (let left = dt; left > 1e-6; left -= STEP) touches = substep(b, Math.min(left, STEP), floor);
  b.still = touches && b.speed.lengthSq() + b.spin.lengthSq() * 0.2 < STILL ? b.still + dt : 0;
  const stands = touches && tip(b, dt);
  if (b.still > (stands ? TIP_FOR : SETTLE)) b.asleep = true;
}
