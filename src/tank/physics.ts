/**
 * tank/physics.ts — the tank as a rigid body on twelve sprung road wheels.
 *
 * The body has mass 1 and moves in metres and seconds, in fixed steps of STEP_S.
 * Each road wheel is a spring that follows the ground under its track; where it
 * carries weight, friction pulls the hull toward the speed of the belt there, so
 * driving, braking, turning and sliding all come from the two belt speeds. The end
 * wheels and the belly push back when they touch the ground, and water lifts and
 * drags. gear.ts explains the frame of the hull.
 *
 * A step is accelerate(), then whatever else changes the speeds (obstacles.ts), then
 * move(). Nothing is allocated in a step.
 */

import type { Gear, Profile } from './gear';

export const STEP_S = 1 / 120;
export const GRAVITY = 9.81;

/** Slots of a pose: place of the centre of mass, turn (x y z w), metres each belt has run, wheel lifts. */
export const TURN = 3;
export const RUN = 7;
export const LIFT = 9;

/** How far the springs give under the tank's own weight, and their damping ratio. */
const SETTLE = 0.09;
const DAMPING = 0.36;
/** Stiffness and damping of steel on ground: a wheel at its stop, an end wheel. */
const STOP_K = 170;
const STOP_C = 6;
const BELLY_K = 60;
const BELLY_C = 3;
/** Steel stops pushing once the hull leaves the ground this fast (m/s), so nothing throws the tank up. */
const LEAVING = 1.5;
/** Fastest a wheel drops into a hole (m/s). */
const DROP_SPEED = 2.5;
/** Time over which a wheel's speed is smoothed (s). */
const WHEEL_LAG = 0.0145;
/** Friction along and across the track, and of the bare hull. */
const GRIP = 0.95;
const GRIP_ACROSS = 0.7;
const GRIP_HULL = 0.4;
/** Below this speed friction fades out (m/s). It keeps a step from overshooting. */
const GRIP_FADE = 0.13;
/** Most one wheel can push (m/s²): a sudden step in the ground is a knock, not a launch. */
const WHEEL_MAX = 12;
/** Steepest side plane normal a wheel climbs with. */
const LEAN_MIN = 0.45;

/** Metres of water that begin to lift the hull, and that carry it. */
const LIFT_FROM = 0.35;
const AFLOAT = 0.97;
const LIFT_MAX = 1.6;
const BOB_DAMPING = 3;
/** How firmly belts and hull hold the water, forward and sideways (1/s). */
const PADDLE = 1.6;
const WATER_DRAG = 1.2;

/** Slower than this with still belts, for this long, the tank is parked (m/s, rad/s, s). */
const PARK_SPEED = 0.12;
const PARK_SPIN = 0.035;
const PARK_AFTER = 0.4;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export interface Physics {
  /** Slots above. Interpolate copies of it for drawing. */
  readonly pose: Float64Array;
  /** Speed of the centre of mass and rate of turn, in the world's frame. */
  readonly speed: Float64Array;
  readonly spin: Float64Array;
  /** Belt speeds, left and right. The driver sets them. */
  readonly belts: Float64Array;
  /** Per track: weight it carries (1 = the whole tank's), and how fast it slides over the ground. */
  readonly load: Float64Array;
  readonly slide: Float64Array;
  /** Turn of `pose` as a matrix, row by row. */
  readonly axes: Float64Array;
  /** How much of the hull is in the water: 0 dry, 1 afloat. */
  readonly wet: number;
  /** The hull itself rests on something. */
  readonly grounded: boolean;
  /** Stand still at (x, z), upright on the ground, heading `yaw`. */
  place(x: number, z: number, yaw: number): void;
  accelerate(): void;
  move(): void;
  /** Push at r from the centre of mass. */
  push(rx: number, ry: number, rz: number, jx: number, jy: number, jz: number): void;
  /** Change of speed at r along n for a unit push there along n. */
  give(rx: number, ry: number, rz: number, nx: number, ny: number, nz: number): number;
  wake(): void;
  /** Read the ground under both tracks as `pose` sees it. The profiles hold the last answer. */
  trace(pose: Float64Array, axes: Float64Array, profiles: readonly [Profile, Profile]): void;
}

/** Turn of a pose as a matrix, row by row. */
export function axesOf(pose: Float64Array, out: Float64Array): void {
  const x = pose[TURN];
  const y = pose[TURN + 1];
  const z = pose[TURN + 2];
  const w = pose[TURN + 3];
  out[0] = 1 - 2 * (y * y + z * z);
  out[1] = 2 * (x * y - z * w);
  out[2] = 2 * (x * z + y * w);
  out[3] = 2 * (x * y + z * w);
  out[4] = 1 - 2 * (x * x + z * z);
  out[5] = 2 * (y * z - x * w);
  out[6] = 2 * (x * z - y * w);
  out[7] = 2 * (y * z + x * w);
  out[8] = 1 - 2 * (x * x + y * y);
}

/** `height` is the ground in metres and `waterY` the level of the water. */
export function createPhysics(gear: Gear, height: (x: number, z: number) => number, waterY: number): Physics {
  const road = gear.roadX.length;
  const { comY } = gear.body;
  const [length, width, tall] = gear.body.size;
  const inv = [12 / (width * width + tall * tall), 12 / (length * length + width * width), 12 / (length * length + tall * tall)];
  const wheelK = GRAVITY / (2 * road) / SETTLE;
  const wheelC = (2 * DAMPING * Math.sqrt(GRAVITY / SETTLE)) / (2 * road);
  const wheelR = gear.roadR + gear.belt + gear.tread;
  const endR = gear.endR + gear.tread;
  const lag = 1 - Math.exp(-STEP_S / WHEEL_LAG);
  const ends = [gear.frontX, gear.rearX];
  const lanes = [-0.43 * gear.width, 0, 0.43 * gear.width];
  const belly = bellyPoints(gear);

  const pose = new Float64Array(LIFT + 2 * road);
  const speed = new Float64Array(3);
  const spin = new Float64Array(3);
  const belts = new Float64Array(2);
  const load = new Float64Array(2);
  const slide = new Float64Array(2);
  const axes = new Float64Array(9);
  const wheelSpeed = new Float64Array(2 * road);
  const profiles: [Profile, Profile] = [new Float64Array(gear.points), new Float64Array(gear.points)];
  const force = new Float64Array(3);
  const torque = new Float64Array(3);
  /** What touch() found: height of the disc's centre, normal x and y, contact x from the centre. */
  const met = new Float64Array(4);
  let still = 0;

  // --- Reading the ground ---------------------------------------------------------

  /** Height of the ground in the hull's frame at (x, z), searched along the hull's up axis from `guess`. */
  function groundAt(from: Float64Array, a: Float64Array, x: number, z: number, guess: number): number {
    const y = guess - comY;
    const wx = from[0] + a[0] * x + a[1] * y + a[2] * z;
    const wy = from[1] + a[3] * x + a[4] * y + a[5] * z;
    const wz = from[2] + a[6] * x + a[7] * y + a[8] * z;
    return guess + clamp((height(wx, wz) - wy) / Math.max(0.3, a[4]), -0.5, 0.5);
  }

  function trace(from: Float64Array, a: Float64Array, out: readonly [Profile, Profile]): void {
    for (let side = 0; side < 2; side++) {
      const line = out[side];
      const z = side ? gear.half : -gear.half;
      for (let i = 0; i < gear.points; i++) {
        const x = gear.firstX + i * gear.step;
        const guess = clamp(line[i], -0.7, 0.9);
        let top = -Infinity;
        for (let k = 0; k < 3; k++) top = Math.max(top, groundAt(from, a, x, z + lanes[k], guess));
        line[i] = top;
      }
    }
  }

  /** Lowest a disc of radius r can sit at x without cutting into the ground; into `met`. */
  function touch(line: Profile, x: number, r: number): void {
    const first = Math.max(0, Math.ceil((x - r - gear.firstX) / gear.step));
    const last = Math.min(gear.points - 1, Math.floor((x + r - gear.firstX) / gear.step));
    let best = -Infinity;
    let at = first;
    for (let i = first; i <= last; i++) {
      const y = rest(line, i, x, r);
      if (y > best) {
        best = y;
        at = i;
      }
    }
    let dx = gear.firstX + at * gear.step - x;
    if (at > first && at < last) {
      // The true peak lies between the points; without it the normal would jump.
      const before = rest(line, at - 1, x, r);
      const after = rest(line, at + 1, x, r);
      const bend = before - 2 * best + after;
      if (bend < -1e-12) {
        const shift = clamp((before - after) / (2 * bend), -0.5, 0.5);
        best -= ((before - after) * shift) / 4;
        dx += shift * gear.step;
      }
    }
    met[0] = best;
    met[1] = -dx / r;
    met[2] = Math.sqrt(Math.max(0, 1 - met[1] * met[1]));
    met[3] = dx;
  }

  function rest(line: Profile, i: number, x: number, r: number): number {
    const d = gear.firstX + i * gear.step - x;
    return line[i] + Math.sqrt(Math.max(0, r * r - d * d));
  }

  // --- Forces -----------------------------------------------------------------------

  function pull(rx: number, ry: number, rz: number, fx: number, fy: number, fz: number): void {
    force[0] += fx;
    force[1] += fy;
    force[2] += fz;
    torque[0] += ry * fz - rz * fy;
    torque[1] += rz * fx - rx * fz;
    torque[2] += rx * fy - ry * fx;
  }

  /** Speed of the hull's point (x, y, z) along the side-plane direction (nx, ny). */
  function pointSpeed(x: number, y: number, z: number, nx: number, ny: number): number {
    const h = y - comY;
    const rx = axes[0] * x + axes[1] * h + axes[2] * z;
    const ry = axes[3] * x + axes[4] * h + axes[5] * z;
    const rz = axes[6] * x + axes[7] * h + axes[8] * z;
    return (
      (axes[0] * nx + axes[1] * ny) * (speed[0] + spin[1] * rz - spin[2] * ry) +
      (axes[3] * nx + axes[4] * ny) * (speed[1] + spin[2] * rx - spin[0] * rz) +
      (axes[6] * nx + axes[7] * ny) * (speed[2] + spin[0] * ry - spin[1] * rx)
    );
  }

  /**
   * The ground presses with `n` at the hull's point (x, y, z) along (nx, ny) and rubs
   * against something moving backward there at `belt`. Returns how fast that slides.
   */
  function press(x: number, y: number, z: number, nx: number, ny: number, n: number, belt: number, along: number, across: number): number {
    const h = y - comY;
    const rx = axes[0] * x + axes[1] * h + axes[2] * z;
    const ry = axes[3] * x + axes[4] * h + axes[5] * z;
    const rz = axes[6] * x + axes[7] * h + axes[8] * z;
    const vx = speed[0] + spin[1] * rz - spin[2] * ry;
    const vy = speed[1] + spin[2] * rx - spin[0] * rz;
    const vz = speed[2] + spin[0] * ry - spin[1] * rx;
    const tx = axes[0] * ny - axes[1] * nx;
    const ty = axes[3] * ny - axes[4] * nx;
    const tz = axes[6] * ny - axes[7] * nx;
    const forward = vx * tx + vy * ty + vz * tz - belt;
    const sideways = vx * axes[2] + vy * axes[5] + vz * axes[8];
    const rub = -n / Math.max(Math.hypot(forward, sideways), GRIP_FADE);
    const ft = rub * forward * along;
    const fs = rub * sideways * across;
    pull(
      rx, ry, rz,
      (axes[0] * nx + axes[1] * ny) * n + tx * ft + axes[2] * fs,
      (axes[3] * nx + axes[4] * ny) * n + ty * ft + axes[5] * fs,
      (axes[6] * nx + axes[7] * ny) * n + tz * ft + axes[8] * fs,
    );
    return Math.abs(forward);
  }

  /** Push of steel on ground, given its spring force and the speed at which it leaves the ground. */
  function stop(spring: number, damping: number, leaving: number): number {
    return leaving < 0 ? spring - damping * leaving : spring * Math.max(0, 1 - leaving / LEAVING);
  }

  function runningGear(side: number): void {
    const z = side ? gear.half : -gear.half;
    const line = profiles[side];
    const belt = belts[side];
    let slid = 0;
    let weight = 0;
    for (let i = 0; i < road; i++) {
      const k = side * road + i;
      const old = pose[LIFT + k];
      const x = gear.wheelX(i, old);
      touch(line, x, wheelR);
      const want = met[0] - gear.roadY;
      const lift = clamp(Math.max(want, old - DROP_SPEED * STEP_S), -gear.droop, gear.bump);
      pose[LIFT + k] = lift;
      wheelSpeed[k] += ((lift - old) / STEP_S - wheelSpeed[k]) * lag;
      if (want <= lift - 0.004 || want <= -gear.droop) continue;
      let n = wheelK * (lift + SETTLE) + wheelC * clamp(wheelSpeed[k], -3, 3);
      const nx = met[1];
      const ny = met[2];
      const over = want - gear.bump;
      if (over > 0) n += stop(Math.min(over, 0.15) * STOP_K, STOP_C, pointSpeed(x, met[0] - wheelR, z, nx, ny));
      if (n <= 0) continue;
      const up = Math.max(ny, LEAN_MIN);
      const ahead = Math.sign(nx) * Math.sqrt(1 - up * up);
      n = Math.min(n / up, WHEEL_MAX);
      slid += n * press(x + met[3], gear.roadY + lift - wheelR * ny, z, ahead, up, n, belt, GRIP, GRIP_ACROSS);
      weight += n;
    }
    for (let e = 0; e < 2; e++) {
      const x = ends[e];
      touch(line, x, endR);
      const deep = met[0] - gear.endY;
      if (deep <= 0) continue;
      const nx = met[1];
      const ny = met[2];
      const px = x + met[3];
      const py = gear.endY - endR * ny;
      const n = Math.min(20, stop(Math.min(deep, 0.15) * STOP_K * ny, STOP_C, pointSpeed(px, py, z, nx, ny)));
      slid += n * press(px, py, z, nx, ny, n, belt, GRIP, GRIP_ACROSS);
      weight += n;
    }
    slide[side] = weight > 0 ? slid / weight : 0;
    load[side] = weight / GRAVITY;
  }

  function hullOnGround(): boolean {
    let touched = false;
    for (let i = 0; i < belly.length; i += 3) {
      const x = belly[i];
      const y = belly[i + 1];
      const z = belly[i + 2];
      const deep = groundAt(pose, axes, x, z, y) - y;
      if (deep <= 0) continue;
      const n = Math.min(15, stop(Math.min(deep, 0.2) * BELLY_K, BELLY_C, pointSpeed(x, y, z, 0, 1)));
      press(x, y, z, 0, 1, n, 0, GRIP_HULL, GRIP_HULL);
      touched ||= n > 0;
    }
    return touched;
  }

  /** Lift under the four corners, belts that paddle, and drag. Returns how deep it sits. */
  function water(): number {
    let sum = 0;
    for (let side = 0; side < 2; side++) {
      const z = side ? gear.half : -gear.half;
      let wet = 0;
      for (let e = 0; e < 2; e++) {
        const x = ends[e];
        const deep = waterY - (pose[1] + axes[3] * x - axes[4] * comY + axes[5] * z);
        if (deep <= 0) continue;
        wet += Math.min(1, deep / AFLOAT) / 2;
        const lift = (GRAVITY / 4) * clamp((deep - LIFT_FROM) / (AFLOAT - LIFT_FROM), 0, LIFT_MAX);
        if (lift <= 0) continue;
        const rx = axes[0] * x + axes[2] * z;
        const rz = axes[6] * x + axes[8] * z;
        const vy = speed[1] + spin[2] * rx - spin[0] * rz;
        pull(rx, 0, rz, 0, lift - (BOB_DAMPING / 4) * vy * Math.min(1, deep / AFLOAT), 0);
      }
      if (wet === 0) continue;
      sum += wet / 2;
      const paddle = PADDLE * wet * 0.5 * (belts[side] - pointSpeed(0, comY, z, 1, 0));
      pull(axes[2] * z, axes[5] * z, axes[8] * z, axes[0] * paddle, axes[3] * paddle, axes[6] * paddle);
    }
    if (sum > 0) {
      const across = speed[0] * axes[2] + speed[1] * axes[5] + speed[2] * axes[8];
      const drag = -WATER_DRAG * sum * across;
      pull(0, 0, 0, axes[2] * drag, axes[5] * drag, axes[8] * drag);
      for (let i = 0; i < 3; i++) torque[i] -= (spin[i] * WATER_DRAG * sum) / inv[1];
    }
    return sum;
  }

  /** Add a turning push to the spin; the hull resists it differently about each of its axes. */
  function twist(tx: number, ty: number, tz: number): void {
    const a = (axes[0] * tx + axes[3] * ty + axes[6] * tz) * inv[0];
    const b = (axes[1] * tx + axes[4] * ty + axes[7] * tz) * inv[1];
    const c = (axes[2] * tx + axes[5] * ty + axes[8] * tz) * inv[2];
    spin[0] += axes[0] * a + axes[1] * b + axes[2] * c;
    spin[1] += axes[3] * a + axes[4] * b + axes[5] * c;
    spin[2] += axes[6] * a + axes[7] * b + axes[8] * c;
  }

  // --- A step ------------------------------------------------------------------------

  const body = {
    pose, speed, spin, belts, load, slide, axes, trace,
    wet: 0,
    grounded: false,

    place(x: number, z: number, yaw: number): void {
      pose.fill(0);
      speed.fill(0);
      spin.fill(0);
      belts.fill(0);
      wheelSpeed.fill(0);
      still = 0;
      const e = 1;
      const slopeX = (height(x + e, z) - height(x - e, z)) / (2 * e);
      const slopeZ = (height(x, z + e) - height(x, z - e)) / (2 * e);
      // Shortest turn from straight up to the ground's normal, after the heading.
      const long = Math.hypot(slopeX, 1, slopeZ);
      const w = Math.sqrt((1 + 1 / long) / 2);
      const tx = -slopeZ / long / (2 * w);
      const tz = slopeX / long / (2 * w);
      const s = Math.sin(yaw / 2);
      const c = Math.cos(yaw / 2);
      pose[TURN] = tx * c - tz * s;
      pose[TURN + 1] = w * s;
      pose[TURN + 2] = tz * c + tx * s;
      pose[TURN + 3] = w * c;
      axesOf(pose, axes);
      pose[0] = x + axes[1] * comY;
      pose[1] = Math.max(height(x, z), waterY - AFLOAT) + axes[4] * comY;
      pose[2] = z + axes[7] * comY;
      profiles[0].fill(0);
      profiles[1].fill(0);
      trace(pose, axes, profiles);
      // On top of whatever lies there, not in it.
      let top = gear.bump;
      for (const line of profiles) for (const y of line) top = Math.max(top, y);
      pose[1] += top - gear.bump;
    },

    accelerate(): void {
      if (still > PARK_AFTER) return;
      trace(pose, axes, profiles);
      force[0] = 0;
      force[1] = -GRAVITY;
      force[2] = 0;
      torque.fill(0);
      runningGear(0);
      runningGear(1);
      body.grounded = hullOnGround();
      body.wet = water();
      for (let i = 0; i < 3; i++) speed[i] = (speed[i] + force[i] * STEP_S) * (1 - 0.02 * STEP_S);
      twist(torque[0] * STEP_S, torque[1] * STEP_S, torque[2] * STEP_S);
      for (let i = 0; i < 3; i++) spin[i] *= 1 - 0.3 * STEP_S;
    },

    move(): void {
      if (still > PARK_AFTER) return;
      const slow =
        belts[0] === 0 && belts[1] === 0 && body.wet < 0.5 &&
        Math.hypot(speed[0], speed[1], speed[2]) < PARK_SPEED && Math.hypot(spin[0], spin[1], spin[2]) < PARK_SPIN;
      still = slow ? still + STEP_S : 0;
      if (still > PARK_AFTER) {
        speed.fill(0);
        spin.fill(0);
        return;
      }
      for (let i = 0; i < 3; i++) pose[i] += speed[i] * STEP_S;
      const x = pose[TURN];
      const y = pose[TURN + 1];
      const z = pose[TURN + 2];
      const w = pose[TURN + 3];
      const a = (spin[0] * STEP_S) / 2;
      const b = (spin[1] * STEP_S) / 2;
      const c = (spin[2] * STEP_S) / 2;
      const nx = x + a * w + b * z - c * y;
      const ny = y + b * w + c * x - a * z;
      const nz = z + c * w + a * y - b * x;
      const nw = w - a * x - b * y - c * z;
      const len = Math.hypot(nx, ny, nz, nw);
      pose[TURN] = nx / len;
      pose[TURN + 1] = ny / len;
      pose[TURN + 2] = nz / len;
      pose[TURN + 3] = nw / len;
      axesOf(pose, axes);
      pose[RUN] += belts[0] * STEP_S;
      pose[RUN + 1] += belts[1] * STEP_S;
    },

    push(rx: number, ry: number, rz: number, jx: number, jy: number, jz: number): void {
      still = 0;
      speed[0] += jx;
      speed[1] += jy;
      speed[2] += jz;
      twist(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
    },

    give(rx: number, ry: number, rz: number, nx: number, ny: number, nz: number): number {
      const tx = ry * nz - rz * ny;
      const ty = rz * nx - rx * nz;
      const tz = rx * ny - ry * nx;
      const a = axes[0] * tx + axes[3] * ty + axes[6] * tz;
      const b = axes[1] * tx + axes[4] * ty + axes[7] * tz;
      const c = axes[2] * tx + axes[5] * ty + axes[8] * tz;
      return 1 + a * a * inv[0] + b * b * inv[1] + c * c * inv[2];
    },

    wake(): void {
      still = 0;
    },
  };
  return body;
}

/** Points along the bottom of the hull, x y z after each other. */
function bellyPoints(gear: Gear): Float64Array {
  const line = gear.body.belly;
  const back = line[0][0];
  const front = line[line.length - 1][0];
  const spans = Math.ceil((front - back) / 0.4);
  const out: number[] = [];
  for (let i = 0; i <= spans; i++) {
    const x = back + ((front - back) * i) / spans;
    let k = 1;
    while (k < line.length - 1 && line[k][0] < x) k++;
    const [ax, ay] = line[k - 1];
    const [bx, by] = line[k];
    const y = ay + ((by - ay) * (x - ax)) / (bx - ax);
    for (const share of [-1, -0.5, 0, 0.5, 1]) out.push(x, y, share * gear.body.bellyHalf);
  }
  return Float64Array.from(out);
}
