/**
 * tank/suspension.ts — how the hull sits on its springs.
 *
 * Purely visual: the drive code decides where the tank is, this decides how the
 * hull leans there. Three light damped springs (heave, pitch, roll) pull the hull
 * onto the plane of its road wheels, offset by acceleration, and a shot shoves
 * them. Lengths are in the model's metres, angles are slopes in radians.
 */

import type { GearSpec } from './belt';
import { SIDES, type TrackPose } from './rig';

/** Spring frequency (rad/s) and damping ratio: settles in about half a second. */
const FREQUENCY = 10;
const DAMPING = 0.42;
/** Lean per unit of acceleration (u/s²) and per unit of sideways pull, and their cap. */
const PITCH_PER_ACCEL = 0.0016;
const ROLL_PER_PULL = 0.0022;
const MAX_LEAN = 0.045;
/** Pitch speed (rad/s) a shot gives the hull along the line of fire. */
const SHOT_KICK = 0.5;
const SHOT_SINK = 0.12;

const clamp = (v: number, limit: number): number => Math.max(-limit, Math.min(limit, v));

export interface Suspension {
  /** Height above rest. */
  heave: number;
  /** Nose-up slope and right-side-up slope. */
  pitch: number;
  roll: number;
  /** `accel` is forward acceleration, `pull` the sideways one toward the right. */
  step(dt: number, tracks: readonly [TrackPose, TrackPose], accel: number, pull: number): void;
  /** Recoil of a shot fired toward (forward, right), a unit vector. */
  kick(forward: number, right: number): void;
}

export function createSuspension(gear: GearSpec): Suspension {
  const road = gear.roadX.length;
  const spread = 2 * gear.roadX.reduce((sum, x) => sum + x * x, 0);
  let heaveSpeed = 0;
  let pitchSpeed = 0;
  let rollSpeed = 0;

  const s: Suspension = {
    heave: 0,
    pitch: 0,
    roll: 0,
    step(dt, tracks, accel, pull) {
      let height = 0;
      let slope = 0;
      let bank = 0;
      for (let side = 0; side < 2; side++) {
        for (let i = 0; i < road; i++) {
          const lift = tracks[side].wheels[i];
          height += lift;
          slope += lift * gear.roadX[i];
          bank += lift * SIDES[side];
        }
      }
      height /= 2 * road;
      slope = slope / spread + clamp(accel * PITCH_PER_ACCEL, MAX_LEAN);
      bank = bank / (2 * road * gear.half) + clamp(pull * ROLL_PER_PULL, MAX_LEAN);

      const stiffness = FREQUENCY * FREQUENCY;
      const drag = 2 * DAMPING * FREQUENCY;
      heaveSpeed += ((height - s.heave) * stiffness - heaveSpeed * drag) * dt;
      pitchSpeed += ((slope - s.pitch) * stiffness - pitchSpeed * drag) * dt;
      rollSpeed += ((bank - s.roll) * stiffness - rollSpeed * drag) * dt;
      s.heave += heaveSpeed * dt;
      s.pitch += pitchSpeed * dt;
      s.roll += rollSpeed * dt;
    },
    kick(forward, right) {
      pitchSpeed += SHOT_KICK * forward;
      rollSpeed += SHOT_KICK * right;
      heaveSpeed -= SHOT_SINK;
    },
  };
  return s;
}
