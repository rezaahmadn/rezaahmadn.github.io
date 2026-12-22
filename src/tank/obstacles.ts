/**
 * tank/obstacles.ts — what stops the hull: the cylinders of ctx.colliders and the
 * border of the map.
 *
 * Seen from above the hull is a box with round corners. Where a cylinder touches it,
 * a push at bumper height takes away the speed into the obstacle and nothing else, so
 * the tank slides along walls, turns off corners and nods when it runs into one.
 * Anything that can give way is asked first (Collider.ram): when the hull hits it, and
 * when the driver has pushed against it for a moment.
 *
 * Works on a Physics between accelerate() and move(). Metres; the world's units are
 * `scale` per metre.
 */

import { WORLD_BOUND } from '../config';
import type { Collider } from '../types';
import type { Gear } from './gear';
import { STEP_S, type Physics } from './physics';

/** The box: the hull with its mudguards, rounded this much. */
const CORNER = 0.5;
const OVERHANG = 0.05;
/** Height of a push. Below the centre of mass, so the nose dips. */
const BUMPER_Y = 0.6;
/** Share of the speed that bounces back, and how much a wall rubs. */
const BOUNCE = 0.12;
const RUB = 0.12;
/** Closing speed from which a hit swings the hull with its full lever (m/s). */
const SWING_SPEED = 3;
/** How fast an overlap is pushed out: share per second, and at most (m/s). */
const PUSH_OUT = 6;
const PUSH_OUT_MAX = 1.5;
/** Contacts are looked for this far ahead of the hull. */
const AHEAD = 0.1;
/** Slowest ram that can break something (world units/s). */
const RAM_MIN = 1;
/** Seconds of full throttle against something until the push counts as a ram at PUSH (world units/s). */
const PUSH_S = 0.5;
const PUSH = 2.5;
/** Less of the throttle than this toward an obstacle only slides along it. */
const GRAZES = 0.35;

/**
 * Turn away from what blocks the way (rad/s). A side is clear when the obstacle is this
 * share of its width off the middle, and met square when it is within SQUARE of that.
 */
const STEER_OFF = 1.2;
const OFF_MIDDLE = 0.12;
const SQUARE = 0.15;
const REMEMBER_S = 0.4;
const SAY = 0.05;

/** Near the border the tank may close the remaining distance at this rate (1/s). */
const BORDER_EASE = 2;

export interface Obstacles {
  /** Take the speed out of the body wherever it runs into something. `throttle` in [-1, 1] pushes against it. */
  resolve(throttle: number): void;
  /** Fastest the tank may drive along the horizontal unit direction (fx, fz) this near the border (m/s). */
  room(fx: number, fz: number): number;
  /**
   * Rate of turn (right positive) that leads round whatever blocks the way of a tank
   * driving `way` (1 ahead, -1 back). Zero when nothing does, or when it is met square on.
   */
  around(way: number): number;
  /** How squarely the way is blocked: 0 free, 1 a wall across it. */
  blocked(way: number): number;
}

/** Something breakable that the hull touches, or did less than REMEMBER_S ago. */
interface Touch {
  since: number;
  /** Full-throttle seconds the driver has pushed against it. */
  pushed: number;
  /** Hardest ram it has held against (world units/s). Leaning on it, or pushing less hard, is no new ram. */
  withstood: number;
}

export function createObstacles(body: Physics, gear: Gear, colliders: Collider[], scale: number): Obstacles {
  const { pose, speed, spin, axes, belts } = body;
  const [length, width] = gear.body.size;
  const { comY } = gear.body;
  const halfX = length / 2 + OVERHANG - CORNER;
  const halfZ = width / 2 - CORNER;
  const outer = Math.hypot(halfX, halfZ) + CORNER + AHEAD;
  const bound = WORLD_BOUND / scale;
  const armY = BUMPER_Y - comY;

  const speedAt = (rx: number, rz: number, nx: number, nz: number): number =>
    (speed[0] + spin[1] * rz - spin[2] * armY) * nx + (speed[2] + spin[0] * armY - spin[1] * rx) * nz;

  function push(rx: number, rz: number, nx: number, nz: number, strength: number): void {
    body.push(rx, armY, rz, nx * strength, 0, nz * strength);
  }

  /**
   * What the front and the back of the hull last met: how squarely, on which side, and
   * which turn leads round it. The side is kept while the contact lasts, because the hit
   * swings the nose towards the obstacle and would leave the tank facing it.
   */
  const held = [0, 0];
  const side = [0, 0];
  const round = [0, 0];
  const touches = new Map<Collider, Touch>();
  const end = (way: number): number => (way > 0 ? 0 : 1);

  function forget(touch: Touch, c: Collider): void {
    touch.since += STEP_S;
    if (touch.since > REMEMBER_S) touches.delete(c);
  }

  function touching(c: Collider): Touch {
    let touch = touches.get(c);
    if (!touch) touches.set(c, (touch = { since: 0, pushed: 0, withstood: 0 }));
    touch.since = 0;
    return touch;
  }

  /** Ram `c` at `hit` world units/s. The share of the speed that costs, or null if it holds. */
  function ram(c: Collider, touch: Touch, hit: number, nx: number, nz: number): number | null {
    const lost = c.ram!(hit, nx, nz);
    if (lost === null) {
      touch.withstood = hit;
      return null;
    }
    touches.delete(c);
    belts[0] *= 1 - lost;
    belts[1] *= 1 - lost;
    return lost;
  }

  function meet(c: Collider, throttle: number): void {
    const dx = c.x / scale - pose[0];
    const dz = c.z / scale - pose[2];
    const radius = c.radius / scale;
    const far = radius + outer;
    if (dx * dx + dz * dz > far * far) return;

    // The hull's heading on the ground, and the cylinder's centre in its box.
    const flat = Math.hypot(axes[0], axes[6]) || 1;
    const fx = axes[0] / flat;
    const fz = axes[6] / flat;
    const lx = dx * fx + dz * fz;
    const lz = dz * fx - dx * fz;
    const bx = Math.max(-halfX, Math.min(halfX, lx));
    const bz = Math.max(-halfZ, Math.min(halfZ, lz));
    let ox = lx - bx;
    let oz = lz - bz;
    let gap = Math.hypot(ox, oz);
    if (gap > 1e-6) {
      ox /= gap;
      oz /= gap;
    } else if (halfX - Math.abs(lx) < halfZ - Math.abs(lz)) {
      // Its centre is inside the box: out through the nearer side.
      gap = Math.abs(lx) - halfX;
      ox = Math.sign(lx) || 1;
      oz = 0;
    } else {
      gap = Math.abs(lz) - halfZ;
      ox = 0;
      oz = Math.sign(lz) || 1;
    }
    gap -= radius + CORNER;
    if (gap > AHEAD) return;

    // From the hull into the obstacle, and the touching point from the centre of mass.
    const nx = ox * fx - oz * fz;
    const nz = ox * fz + oz * fx;
    const px = bx + ox * CORNER;
    const pz = bz + oz * CORNER;
    let rx = px * fx - pz * fz;
    let rz = px * fz + pz * fx;

    const touch = c.ram ? touching(c) : null;
    if (touch) {
      const toward = throttle * ox;
      touch.pushed = toward > GRAZES ? touch.pushed + toward * STEP_S : 0;
      if (touch.pushed >= PUSH_S && touch.withstood < PUSH && ram(c, touch, PUSH, nx, nz) !== null) return;
    }

    const closing = speedAt(rx, rz, nx, nz);
    const allowed = gap > 0 ? gap / STEP_S : -Math.min(PUSH_OUT_MAX, -gap * PUSH_OUT);
    if (closing <= allowed) return;

    if (touch && touch.withstood === 0 && closing * scale > RAM_MIN) {
      const lost = ram(c, touch, closing * scale, nx, nz);
      if (lost !== null) {
        push(rx, rz, nx, nz, (-lost * closing) / body.give(rx, armY, rz, nx, 0, nz));
        return;
      }
    }

    // A hard hit swings the hull round. Leaning on something does not, or it would wedge
    // the tank there and the belts could not turn it off.
    const swing = Math.min(1, Math.max(0, closing) / SWING_SPEED);
    const straight = (rx * nx + rz * nz) * (1 - swing);
    rx = rx * swing + nx * straight;
    rz = rz * swing + nz * straight;
    const hit = (closing - allowed + BOUNCE * Math.max(0, closing - 1)) / body.give(rx, armY, rz, nx, 0, nz);
    push(rx, rz, nx, nz, -hit);
    const along = speedAt(rx, rz, -nz, nx) / body.give(rx, armY, rz, -nz, 0, nx);
    push(rx, rz, -nz, nx, -Math.max(-RUB * hit, Math.min(RUB * hit, along)));

    const off = lz / (OFF_MIDDLE * (radius + width / 2));
    const at = end(ox);
    if (Math.abs(off) > 1 || (held[at] === 0 && Math.abs(off) > SQUARE)) side[at] = Math.sign(off);
    held[at] = Math.max(held[at], Math.abs(ox));
    // Of several contacts, as along a wall, each has its say.
    round[at] += (-STEER_OFF * ox * side[at] - round[at]) * SAY;
  }

  const closest = (at: number, way: number): number => Math.max(0, bound - way * at) * BORDER_EASE;

  return {
    resolve(throttle: number): void {
      // The hull trembles against a wall, so a contact is remembered for a moment.
      for (let at = 0; at < 2; at++) {
        held[at] = Math.max(0, held[at] - STEP_S / REMEMBER_S);
        if (held[at] === 0) side[at] = 0;
      }
      touches.forEach(forget);
      // Backward, because whatever gives way leaves the list during the loop.
      for (let i = colliders.length - 1; i >= 0; i--) {
        if (i < colliders.length) meet(colliders[i], throttle);
      }
      for (let k = 0; k < 3; k += 2) {
        const way = Math.sign(speed[k]);
        const most = closest(pose[k], way);
        if (way * speed[k] > most) speed[k] = way * most;
      }
    },

    room(fx: number, fz: number): number {
      const x = Math.abs(fx) > 1e-3 ? closest(pose[0], Math.sign(fx)) / Math.abs(fx) : Infinity;
      const z = Math.abs(fz) > 1e-3 ? closest(pose[2], Math.sign(fz)) / Math.abs(fz) : Infinity;
      return Math.min(x, z);
    },

    around: (way) => (way !== 0 && held[end(way)] > 0 ? round[end(way)] : 0),
    blocked: (way) => (way === 0 ? 0 : held[end(way)]),
  };
}
