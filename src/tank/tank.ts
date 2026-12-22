/**
 * tank/tank.ts — the player's tank (PRD §5.1, §5.2, §6.3).
 *
 * Every frame it runs as many fixed steps as fit the time gone by, each one
 * driver.ts → physics.ts → obstacles.ts over surface.ts, and draws the state between
 * the last two steps. So the tank drives the same at any frame rate, and the wheels,
 * belts and hull on screen are the ones that carry it.
 *
 * `object` is what the camera and the map follow: the tank's place, with its height
 * smoothed, and its heading. The tilting hull hangs inside it. Moving `position` from
 * outside puts the tank there.
 *
 * Also here: the stabilised gun and its recoil, dust, track marks, wake and ripples.
 */

import * as THREE from 'three';
import type { GameContext, InputSystem, RoadNet, WaterSystem, TankSystem } from '../types';
import type { FX } from '../fx/explosion';
import type { Rock } from '../world/rocks';
import { RIPPLE_TANK_AMP, RIPPLE_TANK_INTERVAL, TANK_FORWARD_SPEED, TANK_LENGTH, WATER_LEVEL } from '../config';
import { createDriver } from './driver';
import type { Profile } from './gear';
import { createObstacles } from './obstacles';
import { axesOf, createPhysics, LIFT, RUN, STEP_S, TURN } from './physics';
import { createRig, SIDES } from './rig';
import { createSurface } from './surface';
import { createTrackMarks } from './trackMarks';

// The rig faces +X; the game drives toward −Z at heading 0.
const BASE_YAW = Math.PI / 2;

/** Barrel recoil (§6.1): metres back, then seconds out and home again. */
const RECOIL_DIST = 0.42;
const RECOIL_OUT_S = 0.05;
const RECOIL_HOME_S = 0.42;
/** Speed a shot gives the hull (m/s, times its mass of 1). */
const KICK = 0.75;

/** The gun holds the slope of the open ground under the tank; this is how fast it takes on a new one (1/s). */
const LEVEL_RATE = 5;
/** How far the gun can turn down and up from the hull (rad). */
const GUN_DOWN = -0.21;
const GUN_UP = 0.38;

/** How fast the height of `object` follows the hull (1/s). */
const RIDE_RATE = 7;

/** Tilt at which the tank counts as fallen over (cosine), for how long, and how it gets up. */
const FALLEN = 0.4;
const FALLEN_S = 1;
const RIGHT_S = 0.9;
const RIGHT_LIFT = 1.1;

/** Water this deep on the hull (Physics.wet) makes a wake. */
const WADING = 0.05;
const WAKE_INTERVAL = 0.3;
/** World units a belt runs, or slides, per puff of dust. */
const DUST_EVERY = 1.1;
/** A sliding belt throws up this much more than a rolling one. */
const DUST_SLIDE = 2;
/** Least share of the tank's weight on a track that marks the ground. */
const PRESSES = 0.05;
/** How thick the dust is over each kind of ground, and how wide the bare verge of a road is. */
const DUST_ON = { sand: 0.8, grass: 0.32, asphalt: 0.1 } as const;
const VERGE = 0.45;

const LINE_OF_FIRE = new THREE.Vector3(1, 0, 0);

/** What the tank drives on. Without it everything counts as open grass. */
export interface Ground {
  isSand?: (x: number, z: number) => boolean;
  roads?: RoadNet;
  rocks?: readonly Rock[];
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
  const { model, turret, barrel, muzzle, gear } = rig;
  const { comY } = gear.body;
  const scale = TANK_LENGTH / rig.hullLength;
  model.scale.setScalar(scale);
  object.add(model);
  ctx.scene.add(object);

  const surface = createSurface(ctx, ground.rocks ?? []);
  const body = createPhysics(gear, (x, z) => surface.height(x * scale, z * scale) / scale, WATER_LEVEL / scale);
  const obstacles = createObstacles(body, gear, ctx.colliders, scale);
  const driver = createDriver(body, gear, obstacles, scale);
  const marks = createTrackMarks(ctx.scene, ctx.sampleGround);

  // ----- State -----
  const { pose, axes } = body;
  /** Pose one step ago, the one drawn between the two, and what follows from it. */
  const before = new Float64Array(pose.length);
  const view = new Float64Array(pose.length);
  const viewAxes = new Float64Array(9);
  const profiles: [Profile, Profile] = [new Float64Array(gear.points), new Float64Array(gear.points)];
  /** Smoothed height of the tank's foot and its speed (metres), now and one step ago. */
  const ride = new Float64Array(2);
  let rideBefore = 0;
  let owed = 0;
  /** Parked, and drawn since, so the running gear need not be posed again. */
  let drawn = false;
  let heading = 0;
  let fallen = 0;
  /** Seconds into getting up; negative while it stands on its own. */
  let righting = -1;
  const fell = new THREE.Quaternion();
  let fellY = 0;

  let aimYaw = 0;
  const level = new THREE.Vector3(0, 1, 0);
  const barrelRest = barrel.position.x;
  let sinceShot = Infinity;
  const dustDue = [0, 0];
  let rippleTimer = 0;
  let wakeTimer = 0;
  const placed = new THREE.Vector3(0, NaN, 0);

  // Scratch objects (avoid per-frame allocation).
  const point = new THREE.Vector3();
  const slope = new THREE.Vector3();
  const upright = new THREE.Quaternion();
  const turned = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);

  function put(x: number, z: number): void {
    surface.near(x, z, 1);
    surface.near(x, z, 1);
    body.place(x / scale, z / scale, heading + BASE_YAW);
    before.set(pose);
    ride[0] = rideBefore = pose[1] - comY;
    ride[1] = 0;
    owed = 0;
    righting = -1;
    fallen = 0;
    readGround(level);
  }

  // ----- Steps -----

  function step(throttle: number, steer: number): void {
    before.set(pose);
    rideBefore = ride[0];
    if (righting >= 0) getUp();
    else {
      driver.drive(throttle, steer);
      body.accelerate();
      obstacles.resolve(throttle);
      body.move();
      fallen = axes[4] < FALLEN ? fallen + STEP_S : 0;
      if (fallen > FALLEN_S) {
        righting = 0;
        fell.fromArray(pose, TURN);
        fellY = pose[1];
      }
    }
    // A critically damped spring: quick on hills, blind to the hull's bouncing.
    ride[1] += ((pose[1] - comY - ride[0]) * RIDE_RATE * RIDE_RATE - 2 * RIDE_RATE * ride[1]) * STEP_S;
    ride[0] += ride[1] * STEP_S;
  }

  /** Lift the fallen tank, turn it the right way up and let it drop. */
  function getUp(): void {
    righting += STEP_S;
    const t = Math.min(1, righting / RIGHT_S);
    const ease = t * t * (3 - 2 * t);
    const foot = surface.height(pose[0] * scale, pose[2] * scale) / scale;
    turned.copy(fell).slerp(upright.setFromAxisAngle(UP, heading + BASE_YAW), ease);
    turned.toArray(pose, TURN);
    pose[1] = fellY + (foot + comY + RIGHT_LIFT - fellY) * ease;
    axesOf(pose, axes);
    body.speed.fill(0);
    body.spin.fill(0);
    body.belts.fill(0);
    if (t === 1) {
      righting = -1;
      fallen = 0;
      body.wake();
    }
  }

  // ----- A frame -----

  function update(dt: number): void {
    if (object.position.x !== placed.x || object.position.z !== placed.z || Number.isNaN(placed.y)) {
      put(object.position.x, object.position.z);
    }
    const active = !input.paused;
    let throttle = 0;
    let steer = 0;
    if (active) {
      const drive = input.drive();
      throttle = THREE.MathUtils.clamp(drive.throttle, -1, 1);
      steer = THREE.MathUtils.clamp(drive.steer, -1, 1);
      // Negative, so ArrowRight and a drag to the right swing the turret to the viewer's right.
      aimYaw -= input.turret();
    }

    if (surface.near(pose[0] * scale, pose[2] * scale, dt)) body.wake();
    const parked = body.parked;
    owed += dt;
    // The sliver keeps a frame of exactly two steps from running one or three.
    while (owed >= STEP_S - 1e-9) {
      owed -= STEP_S;
      step(throttle, steer);
    }

    lookBetween(Math.max(0, owed / STEP_S));
    if (!parked || !body.parked) drawn = false;
    if (!drawn) draw();
    drawn = parked && body.parked;
    stabilise(dt);
    trail(dt);
    marks.update(dt);
    object.updateMatrixWorld(true);
  }

  /** The state `t` of the way from the last step but one to the last. */
  function lookBetween(t: number): void {
    const flip = before[TURN] * pose[TURN] + before[TURN + 1] * pose[TURN + 1] + before[TURN + 2] * pose[TURN + 2] + before[TURN + 3] * pose[TURN + 3] < 0;
    for (let i = 0; i < pose.length; i++) {
      const from = flip && i >= TURN && i < TURN + 4 ? -before[i] : before[i];
      view[i] = from + (pose[i] - from) * t;
    }
    const long = Math.hypot(view[TURN], view[TURN + 1], view[TURN + 2], view[TURN + 3]);
    for (let i = TURN; i < TURN + 4; i++) view[i] /= long;
    axesOf(view, viewAxes);
    // Nose straight up or down it has no heading; keep the last one.
    if (Math.hypot(viewAxes[0], viewAxes[6]) > 0.3) heading = Math.atan2(-viewAxes[6], viewAxes[0]) - BASE_YAW;
    object.position.set(view[0] * scale, (rideBefore + (ride[0] - rideBefore) * t) * scale, view[2] * scale);
    placed.copy(object.position);
    object.quaternion.setFromAxisAngle(UP, heading);
  }

  /** World position of the hull's point (x, y, z), given in metres. */
  function onHull(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const h = y - comY;
    return out
      .set(
        view[0] + viewAxes[0] * x + viewAxes[1] * h + viewAxes[2] * z,
        view[1] + viewAxes[3] * x + viewAxes[4] * h + viewAxes[5] * z,
        view[2] + viewAxes[6] * x + viewAxes[7] * h + viewAxes[8] * z,
      )
      .multiplyScalar(scale);
  }

  function draw(): void {
    upright.copy(object.quaternion).invert();
    onHull(0, 0, 0, model.position).sub(object.position).applyQuaternion(upright);
    model.quaternion.fromArray(view, TURN).premultiply(upright);
    body.trace(view, viewAxes, profiles);
    const road = gear.roadX.length;
    for (let side = 0; side < 2; side++) {
      rig.poseTrack(side, view[RUN + side], view, LIFT + side * road, profiles[side]);
    }
  }

  // ----- Gun -----

  /** Height of the open ground `along` ahead of the tank and `across` to its right. */
  function openGround(along: number, across: number): number {
    const c = -Math.sin(heading);
    const s = -Math.cos(heading);
    return ctx.sampleGround(pose[0] * scale + c * along - s * across, pose[2] * scale + s * along + c * across).height;
  }

  /** Normal of the open ground under the tank, without rocks and heaps; straight up when afloat. */
  function readGround(out: THREE.Vector3): THREE.Vector3 {
    if (body.wet > 0.6) return out.set(0, 1, 0);
    const c = -Math.sin(heading);
    const s = -Math.cos(heading);
    const long = 1.7;
    const wide = 1.2;
    const climb = (openGround(long, 0) - openGround(-long, 0)) / (2 * long);
    const bank = (openGround(0, wide) - openGround(0, -wide)) / (2 * wide);
    return out.set(-climb * c + bank * s, 1, -climb * s - bank * c).normalize();
  }

  /** Hold the gun on its line while the hull moves under it. */
  function stabilise(dt: number): void {
    level.lerp(readGround(slope), 1 - Math.exp(-LEVEL_RATE * dt)).normalize();
    const yaw = heading + BASE_YAW + aimYaw;
    const dx = Math.cos(yaw);
    const dz = -Math.sin(yaw);
    const dy = -(level.x * dx + level.z * dz) / level.y;
    const long = Math.hypot(dx, dy, dz);
    const x = (viewAxes[0] * dx + viewAxes[3] * dy + viewAxes[6] * dz) / long;
    const y = (viewAxes[1] * dx + viewAxes[4] * dy + viewAxes[7] * dz) / long;
    const z = (viewAxes[2] * dx + viewAxes[5] * dy + viewAxes[8] * dz) / long;
    turret.rotation.y = Math.atan2(-z, x);
    barrel.rotation.z = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(y, -1, 1)), GUN_DOWN, GUN_UP);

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
    // Called exactly once per shot (from main's fire block), so the recoil starts here.
    const shot = aim();
    sinceShot = 0;
    barrel.getWorldPosition(point).multiplyScalar(1 / scale);
    const { x, y, z } = shot.direction;
    body.push(point.x - pose[0], point.y - pose[1], point.z - pose[2], -KICK * x, -KICK * y, -KICK * z);
    return shot;
  }

  // ----- What the tracks leave behind -----

  function trail(dt: number): void {
    const wading = body.wet > WADING;
    const speed = Math.hypot(body.speed[0], body.speed[2]) * scale;
    if (wading && speed > 0.3) {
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

    for (let side = 0; side < 2; side++) {
      if (wading || body.load[side] < PRESSES) {
        marks.lift(side);
        continue;
      }
      const middle = Math.round(-gear.firstX / gear.step);
      onHull(0, profiles[side][middle], SIDES[side] * gear.half, point);
      const half = 0.45 * gear.width * scale;
      // No marks on stone, nor in the air.
      if (Math.abs(point.y - ctx.sampleGround(point.x, point.z).height) > 0.06) marks.lift(side);
      else marks.lay(side, point.x, point.z, Math.cos(heading) * half, -Math.sin(heading) * half);
      dust(side, dt);
    }
  }

  function dust(side: number, dt: number): void {
    const belt = body.belts[side] * scale;
    const slide = body.slide[side] * scale;
    const stir = Math.abs(belt) + DUST_SLIDE * slide;
    dustDue[side] += stir * dt;
    if (dustDue[side] < DUST_EVERY) return;
    dustDue[side] = 0;
    // Thrown up where the belt leaves the ground, the way the belt is moving there.
    onHull(belt >= 0 ? gear.rearX - 0.2 : gear.frontX + 0.2, 0, SIDES[side] * gear.half, point);
    const drift = -belt * 0.12;
    const pace = Math.min(1, stir / TANK_FORWARD_SPEED);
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

  function dustiness(x: number, z: number): number {
    const road = ground.roads?.distance(x, z) ?? Infinity;
    if (road < 0) return DUST_ON.asphalt;
    return road < VERGE || ground.isSand?.(x, z) ? DUST_ON.sand : DUST_ON.grass;
  }

  return {
    object,
    position: object.position,
    aim,
    getMuzzle,
    update,
  };
}
