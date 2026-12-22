/**
 * tank/tank.ts — the player tank (PRD §5.1, §5.2, §5.5-context).
 *
 * Responsibilities:
 *  - Scale the tank rig (rig.ts) so its hull length is TANK_LENGTH.
 *  - Drive from InputSystem.drive() (throttle/steer) — forward/reverse + hull yaw, all × dt.
 *  - Terrain follow: y from sampleGround under hull center; pitch/roll from the ground
 *    normal, eased.
 *  - Cylinder collision against ctx.colliders with slide-along resolution; clamp to WORLD_BOUND.
 *  - Water rule: while wading, speed × TANK_WATER_SPEED_MULT and spawn wake ripples.
 *    Over water deeper than FLOAT_DRAFT the tank floats instead of vanishing under it.
 *  - Turret yaw from InputSystem.turret().
 *  - getMuzzle(): world position + direction of the bore; kicks the recoil (§6.1).
 *  - Everything that only shows: belts and wheels at each track's own speed, road
 *    wheels on the ground, the hull on its springs, dust, track marks, wake (§6.3).
 *
 * `object` carries the smooth drive pose the camera and minimap follow; the hull's
 * rocking stays inside it, on the rig's body.
 */

import * as THREE from 'three';
import type { GameContext, InputSystem, RoadNet, WaterSystem, TankSystem } from '../types';
import type { FX } from '../fx/explosion';
import {
  TANK_LENGTH,
  TANK_FORWARD_SPEED,
  TANK_REVERSE_SPEED,
  TANK_YAW_SPEED,
  TANK_WATER_SPEED_MULT,
  WATER_LEVEL,
  WORLD_BOUND,
  RIPPLE_TANK_INTERVAL,
  RIPPLE_TANK_AMP,
} from '../config';
import { createRig, SIDES, type TrackPose } from './rig';
import { createSuspension } from './suspension';
import { createTrackMarks } from './trackMarks';

// --- Local (non-config) tuning: aesthetic / spec-described, not named in config.ts ---
const NORMAL_LERP = 0.1; // slope alignment per 60 Hz frame (PRD §5.1)
const COLLISION_ITERATIONS = 3; // slide-resolution passes per frame
/** Collision radius: narrower than the tank, so it squeezes past things rather than sticks. */
const TANK_RADIUS = 1.026;

// The rig faces +X; the game drives toward −Z at heading 0.
const BASE_YAW = Math.PI / 2;

/** Barrel recoil (§6.1): metres back, then seconds out and home again. */
const RECOIL_DIST = 0.42;
const RECOIL_OUT_S = 0.05;
const RECOIL_HOME_S = 0.42;

/** Road wheel travel (metres) and how fast it follows the ground (1/s). */
const WHEEL_TRAVEL = 0.12;
const WHEEL_FOLLOW = 18;
/** How fast the tracks and the felt acceleration catch up with the controls (1/s). */
const SPEED_FOLLOW = 7;

/** How deep the tank sits in the water before it floats (world units). */
const FLOAT_DRAFT = 0.85;
const WAKE_INTERVAL = 0.3;
/** World units of belt travel per puff of dust, on each side. */
const DUST_EVERY = 1.1;
/** How thick the dust is over each kind of ground, and how wide the bare verge of a road is. */
const DUST_ON = { sand: 0.8, grass: 0.32, asphalt: 0.1 } as const;
const VERGE = 0.45;

const UP = new THREE.Vector3(0, 1, 0);
const LINE_OF_FIRE = new THREE.Vector3(1, 0, 0);

const approach = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** What the tank drives on, for its dust. Without it everything counts as grass. */
export interface Ground {
  isSand?: (x: number, z: number) => boolean;
  roads?: RoadNet;
}

export function createTank(
  ctx: GameContext,
  input: InputSystem,
  water: WaterSystem,
  fx: FX,
  ground: Ground = {},
): TankSystem {
  const object = new THREE.Group();
  object.name = 'tank-rig';
  const rig = createRig(ctx.assets.clone('tank'));
  const { body, turret, barrel, muzzle, gear } = rig;
  const scale = TANK_LENGTH / rig.hullLength;
  rig.model.scale.setScalar(scale);
  rig.model.rotation.y = BASE_YAW;
  object.add(rig.model);
  ctx.scene.add(object);

  const suspension = createSuspension(gear);
  const barrelRest = barrel.position.x;
  const marks = createTrackMarks(ctx.scene, ctx.sampleGround);

  // ----- State -----
  let heading = 0; // hull yaw about Y (radians)
  const smoothNormal = new THREE.Vector3(0, 1, 0);
  let rippleTimer = 0;
  let wakeTimer = 0;
  let sinceShot = Infinity;
  let feltSpeed = 0; // drive speed as the springs feel it (world units/s)
  const newTrack = (): TrackPose => ({ distance: 0, wheels: new Float32Array(gear.roadX.length), front: 0, rear: 0 });
  const tracks: [TrackPose, TrackPose] = [newTrack(), newTrack()];
  const trackSpeed = [0, 0]; // world units/s
  const dustDue = [0, 0];

  // Place at origin on the ground.
  {
    const g = ctx.sampleGround(0, 0);
    object.position.set(0, g.height, 0);
    smoothNormal.copy(g.normal);
  }

  // Scratch objects (avoid per-frame allocation).
  const qTilt = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const point = new THREE.Vector3();
  const tankUp = new THREE.Vector3();
  const next = { x: 0, z: 0 };

  /** World position of a ground-level point of the model, given in its metres. */
  function contact(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(z * scale, 0, -x * scale).applyQuaternion(object.quaternion).add(object.position);
  }

  /** Slide `next` out of every collider it overlaps. */
  function resolveCollisions(): void {
    for (let iter = 0; iter < COLLISION_ITERATIONS; iter++) {
      let moved = false;
      for (const c of ctx.colliders) {
        const dx = next.x - c.x;
        const dz = next.z - c.z;
        const minDist = c.radius + TANK_RADIUS;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          if (d > 1e-4) {
            // Push out along the surface normal → cancels the into-collider component (slide).
            next.x = c.x + (dx / d) * minDist;
            next.z = c.z + (dz / d) * minDist;
          } else {
            // Degenerate: dead-center. Nudge out along +X.
            next.x = c.x + minDist;
            next.z = c.z;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  function update(dt: number): void {
    const active = !input.paused;

    // --- Drive intent ---
    const drive = active ? input.drive() : { throttle: 0, steer: 0 };
    const throttle = THREE.MathUtils.clamp(drive.throttle, -1, 1);
    const steer = THREE.MathUtils.clamp(drive.steer, -1, 1);

    // --- Water: sample under the current hull centre to decide wading ---
    const hereGround = ctx.sampleGround(object.position.x, object.position.z);
    const depth = WATER_LEVEL - hereGround.height;
    const wading = depth > 0;
    const speedMult = wading ? TANK_WATER_SPEED_MULT : 1;

    // --- Hull yaw ---
    heading -= steer * TANK_YAW_SPEED * dt;

    // --- Forward / reverse translation ---
    const baseSpeed = throttle >= 0 ? TANK_FORWARD_SPEED : TANK_REVERSE_SPEED;
    const speed = throttle * baseSpeed * speedMult;
    const travel = speed * dt; // signed world units this frame

    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    next.x = object.position.x + fwdX * travel;
    next.z = object.position.z + fwdZ * travel;

    // --- Collision slide ---
    resolveCollisions();

    // --- World bounds clamp ---
    const nx = THREE.MathUtils.clamp(next.x, -WORLD_BOUND, WORLD_BOUND);
    const nz = THREE.MathUtils.clamp(next.z, -WORLD_BOUND, WORLD_BOUND);

    object.position.x = nx;
    object.position.z = nz;

    // --- Terrain follow: height + pitch/roll ---
    const g = ctx.sampleGround(nx, nz);
    const afloat = g.height < WATER_LEVEL - FLOAT_DRAFT;
    object.position.y = afloat ? WATER_LEVEL - FLOAT_DRAFT : g.height;
    smoothNormal.lerp(afloat ? UP : g.normal, 1 - Math.pow(1 - NORMAL_LERP, dt * 60));
    if (smoothNormal.lengthSq() < 1e-6) smoothNormal.copy(UP);
    smoothNormal.normalize();

    qTilt.setFromUnitVectors(UP, smoothNormal);
    qYaw.setFromAxisAngle(UP, heading);
    object.quaternion.copy(qTilt).multiply(qYaw);

    // --- Wake ripples (sim displacement) + wake rings (visible surface, §6.3) ---
    if (wading && Math.abs(travel) > 1e-5) {
      rippleTimer += dt;
      while (rippleTimer >= RIPPLE_TANK_INTERVAL) {
        rippleTimer -= RIPPLE_TANK_INTERVAL;
        water.addRipple(object.position.x, object.position.z, RIPPLE_TANK_AMP);
      }
      wakeTimer += dt;
      while (wakeTimer >= WAKE_INTERVAL) {
        wakeTimer -= WAKE_INTERVAL;
        fx.spawnWakeRing(object.position);
      }
    } else {
      rippleTimer = 0;
      wakeTimer = 0;
    }

    // --- Turret yaw (input.turret() is a per-frame radian delta, per types.ts) ---
    // Negate so ArrowRight/right-drag swings the turret to the viewer's right
    // (inverts keyboard AND touch consistently at the single application point).
    if (active) turret.rotation.y -= input.turret();

    updateRunningGear(dt, speed, steer * TANK_YAW_SPEED, wading);
    updateHull(dt, speed, steer * TANK_YAW_SPEED);
    rig.poseTracks(tracks);
    marks.update(dt);

    object.updateMatrixWorld(true);
  }

  /** Belts, road wheels, dust and marks. `turn` is the yaw rate, right positive. */
  function updateRunningGear(dt: number, speed: number, turn: number, wading: boolean): void {
    tankUp.copy(UP).applyQuaternion(object.quaternion);
    const across = gear.half * scale;
    for (let side = 0; side < 2; side++) {
      const z = SIDES[side] * gear.half;
      const track = tracks[side];
      // Turning right drives the left track forward and the right one back.
      const target = speed - SIDES[side] * turn * across;
      trackSpeed[side] += (target - trackSpeed[side]) * approach(SPEED_FOLLOW * 2, dt);
      const run = trackSpeed[side] * dt;
      track.distance += run / scale;

      for (let i = 0; i < gear.roadX.length; i++) {
        contact(gear.roadX[i], z, point);
        const gap = (ctx.sampleGround(point.x, point.z).height - point.y) / (tankUp.y * scale);
        const lift = THREE.MathUtils.clamp(gap, -WHEEL_TRAVEL, WHEEL_TRAVEL);
        track.wheels[i] += (lift - track.wheels[i]) * approach(WHEEL_FOLLOW, dt);
      }

      if (wading) {
        marks.lift(side);
        continue;
      }
      contact(0, z, point);
      const half = 0.27 * scale;
      marks.lay(side, point.x, point.z, Math.cos(heading) * half, -Math.sin(heading) * half);

      dustDue[side] += Math.abs(run);
      if (dustDue[side] > DUST_EVERY) {
        dustDue[side] = 0;
        // Thrown up where the belt leaves the ground, the way the belt is moving there.
        const forward = trackSpeed[side] > 0;
        contact(forward ? gear.rearX - 0.2 : gear.frontX + 0.2, z, point);
        const drift = -trackSpeed[side] * 0.12;
        const pace = Math.min(1, Math.abs(trackSpeed[side]) / TANK_FORWARD_SPEED);
        fx.dust(
          point.x,
          ctx.sampleGround(point.x, point.z).height,
          point.z,
          -Math.sin(heading) * drift,
          -Math.cos(heading) * drift,
          0.7 + 0.6 * pace,
          dustiness(point.x, point.z) * (0.4 + 0.6 * pace),
        );
      }
    }
  }

  function dustiness(x: number, z: number): number {
    const road = ground.roads?.distance(x, z) ?? Infinity;
    if (road < 0) return DUST_ON.asphalt;
    return road < VERGE || ground.isSand?.(x, z) ? DUST_ON.sand : DUST_ON.grass;
  }

  /** Hull on its springs, barrel in its cradle. */
  function updateHull(dt: number, speed: number, turn: number): void {
    const before = feltSpeed;
    feltSpeed += (speed - feltSpeed) * approach(SPEED_FOLLOW, dt);
    const accel = dt > 0 ? (feltSpeed - before) / dt : 0;
    // The hull leans out of a turn: to the left, right side up, when turning right.
    suspension.step(dt, tracks, accel, feltSpeed * turn);
    const { heave, pitch, roll } = suspension;
    body.position.y = heave;
    body.rotation.set(-roll, 0, pitch);
    for (let side = 0; side < 2; side++) {
      const lift = heave + roll * SIDES[side] * gear.half;
      tracks[side].front = lift + pitch * gear.frontX;
      tracks[side].rear = lift + pitch * gear.rearX;
    }

    // The gun is stabilised: it stays level while the hull rocks, so aim does not wander.
    const yaw = turret.rotation.y;
    barrel.rotation.z = roll * Math.sin(yaw) - pitch * Math.cos(yaw);

    sinceShot += dt;
    const back =
      sinceShot < RECOIL_OUT_S
        ? sinceShot / RECOIL_OUT_S
        : Math.max(0, 1 - (sinceShot - RECOIL_OUT_S) / RECOIL_HOME_S) ** 2;
    barrel.position.x = barrelRest - RECOIL_DIST * back;
  }

  function aim(): { position: THREE.Vector3; direction: THREE.Vector3 } {
    object.updateMatrixWorld(true);
    const position = muzzle.getWorldPosition(new THREE.Vector3());
    const direction = LINE_OF_FIRE.clone().transformDirection(muzzle.matrixWorld);
    return { position, direction };
  }

  function getMuzzle(): { position: THREE.Vector3; direction: THREE.Vector3 } {
    // Called exactly once per shot (from main's fire block), so trigger recoil here.
    sinceShot = 0;
    suspension.kick(Math.cos(turret.rotation.y), -Math.sin(turret.rotation.y));
    return aim();
  }

  return {
    object,
    position: object.position,
    aim,
    getMuzzle,
    update,
  };
}
