/**
 * tank/driver.ts — turns throttle and steering into the speeds of the two belts.
 *
 * The belts take time to come up to speed and to brake; the hull only follows by
 * their grip on the ground (physics.ts). The driver also does what a good driver
 * would: he turns slower at speed, corrects when a rock or a slope pulls the tank off
 * its course, steers round what blocks the way, does not let the belts race while the tank is held, slows down in water
 * and eases off before the border.
 */

import { TANK_FORWARD_SPEED, TANK_REVERSE_SPEED, TANK_WATER_SPEED_MULT, TANK_YAW_SPEED, TANK_YAW_SPEED_FAST } from '../config';
import type { Gear } from './gear';
import type { Obstacles } from './obstacles';
import { STEP_S, type Physics } from './physics';

/** Belts speeding up and braking (m/s²). */
const PICK_UP = 4.2;
const BRAKE = 7;
/** How firmly the driver corrects the rate of turn, and by how much at most (rad/s). */
const CORRECT = 1.1;
const CORRECT_MAX = 0.9;
/** Most a belt runs faster or slower than the ground under it (m/s). */
const SLIP_MAX = 2.2;
/** Share of its speed the driver gives up to turn off something straight ahead. */
const EASE_OFF = 0.75;
/** The hull is this deep (Physics.wet) when the water slows the tank fully. */
const DEEP = 0.35;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export interface Driver {
  /** One step. Throttle and steer in [-1, 1], steer right positive. */
  drive(throttle: number, steer: number): void;
}

export function createDriver(body: Physics, gear: Gear, obstacles: Obstacles, scale: number): Driver {
  const { speed, spin, belts, axes } = body;
  const ahead = TANK_FORWARD_SPEED / scale;
  const back = TANK_REVERSE_SPEED / scale;

  function run(side: number, want: number): void {
    const now = belts[side];
    const faster = Math.abs(want) > Math.abs(now) && want * now >= 0;
    const most = (faster ? PICK_UP : BRAKE) * STEP_S;
    belts[side] = now + clamp(want - now, -most, most);
  }

  return {
    drive(throttle, steer) {
      if (throttle === 0 && steer === 0 && belts[0] === 0 && belts[1] === 0) return;
      body.wake();
      const forward = speed[0] * axes[0] + speed[1] * axes[3] + speed[2] * axes[6];
      const turning = -(spin[0] * axes[1] + spin[1] * axes[4] + spin[2] * axes[7]);

      const wade = 1 - (1 - TANK_WATER_SPEED_MULT) * Math.min(1, body.wet / DEEP);
      const flat = Math.hypot(axes[0], axes[6]) || 1;
      const way = Math.sign(throttle);
      const room = obstacles.room((way * axes[0]) / flat, (way * axes[6]) / flat);
      let go = way * Math.min(Math.abs(throttle) * (way > 0 ? ahead : back) * wade, room);

      const fast = Math.min(1, Math.abs(forward) / ahead);
      const turn = steer === 0 ? obstacles.around(way) : steer * (TANK_YAW_SPEED + (TANK_YAW_SPEED_FAST - TANK_YAW_SPEED) * fast) * wade;
      const moving = throttle !== 0 || steer !== 0;
      const correct = moving ? clamp((turn - turning) * CORRECT, -CORRECT_MAX, CORRECT_MAX) : 0;
      const apart = (turn + correct) * gear.half;
      // Full power into a wall would pin the hull there; with less it can turn off.
      if (turn !== 0) go *= 1 - EASE_OFF * obstacles.blocked(way);
      // The outer belt cannot go faster than flat out, so the tank slows in a turn.
      go -= Math.sign(go) * Math.max(0, Math.abs(go) + Math.abs(apart) - ahead);

      for (let side = 0; side < 2; side++) {
        const out = side ? -1 : 1;
        const ground = forward + out * turning * gear.half;
        run(side, clamp(go + out * apart, ground - SLIP_MAX, ground + SLIP_MAX));
      }
    },
  };
}
