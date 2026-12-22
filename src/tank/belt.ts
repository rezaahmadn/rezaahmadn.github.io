/**
 * tank/belt.ts — the closed loop one track runs along, and where its links sit.
 *
 * Works in the side plane of the tank model: x forward, y up, metres. The loop
 * goes up round the rear sprocket, forward along the top over the return
 * rollers, down round the front idler and back under the road wheels. Each road
 * wheel can sit higher or lower than at rest, and so can both ends (the hull
 * rocks on its suspension); the loop is rebuilt from those every frame.
 */

/** Running-gear dimensions, written into the tank GLB by scripts/build-tank.mjs. */
export interface GearSpec {
  /** Links per track. */
  links: number;
  /** Distance from the tank's centreline to the middle of a track. */
  half: number;
  frontX: number;
  rearX: number;
  /** Height and pitch radius of the idler and sprocket. */
  endY: number;
  endR: number;
  /** Road wheels, front to rear. */
  roadX: number[];
  roadY: number;
  roadR: number;
  /** From the wheel's rim to the middle of the belt. */
  belt: number;
  rollerX: number[];
  /** How far the top run hangs between two supports. */
  sag: number;
}

export interface Belt {
  /** Rest length of the loop. */
  readonly length: number;
  /**
   * Place every link after the belt has moved `distance` (forward travel > 0).
   * `wheels` holds each road wheel's height above rest, front to rear. Writes x,
   * y and angle per link into `out`; at angle 0 a link moves along +x.
   */
  place(wheels: ArrayLike<number>, front: number, rear: number, distance: number, out: Float32Array): void;
}

const ARC_STEPS = 8;
const WHEEL_ARC_STEPS = 3;
const SAG_STEPS = 4;
const TOP = Math.PI / 2;

export function createBelt(gear: GearSpec): Belt {
  const road = gear.roadX.length;
  const wheelR = gear.roadR + gear.belt;
  const supports = [gear.rearX, ...[...gear.rollerX].sort((a, b) => a - b), gear.frontX];
  const capacity = 2 * (ARC_STEPS + 1) + 2 * (WHEEL_ARC_STEPS + 1) + road + (supports.length - 1) * SAG_STEPS + 1;
  const px = new Float64Array(capacity);
  const py = new Float64Array(capacity);
  const along = new Float64Array(capacity);
  let count = 0;

  function point(x: number, y: number): void {
    px[count] = x;
    py[count] = y;
    along[count] = count === 0 ? 0 : along[count - 1] + Math.hypot(x - px[count - 1], y - py[count - 1]);
    count++;
  }

  function arc(cx: number, cy: number, r: number, from: number, to: number, steps: number): void {
    for (let i = 0; i <= steps; i++) {
      const a = from + ((to - from) * i) / steps;
      point(cx + r * Math.cos(a), cy + r * Math.sin(a));
    }
  }

  /** Angle at which the taut belt leaves an end wheel for the road wheel at (x, y). */
  function tangent(endX: number, endY: number, x: number, y: number, side: 1 | -1): number {
    const dx = endX - x;
    const dy = endY - y;
    return Math.atan2(dy, dx) - side * Math.acos((wheelR - gear.endR) / Math.hypot(dx, dy));
  }

  function build(wheels: ArrayLike<number>, front: number, rear: number): void {
    count = 0;
    const frontY = gear.endY + front;
    const rearY = gear.endY + rear;
    const firstX = gear.roadX[0];
    const firstY = gear.roadY + wheels[0];
    const lastX = gear.roadX[road - 1];
    const lastY = gear.roadY + wheels[road - 1];
    const down = tangent(gear.frontX, frontY, firstX, firstY, 1);
    const up = tangent(gear.rearX, rearY, lastX, lastY, -1) - 2 * Math.PI;

    arc(gear.rearX, rearY, gear.endR, up, TOP - 2 * Math.PI, ARC_STEPS);
    const span = gear.frontX - gear.rearX;
    for (let s = 1; s < supports.length; s++) {
      for (let i = 1; i <= SAG_STEPS; i++) {
        const t = i / SAG_STEPS;
        const x = supports[s - 1] + (supports[s] - supports[s - 1]) * t;
        const line = rearY + ((frontY - rearY) * (x - gear.rearX)) / span + gear.endR;
        point(x, line - 4 * gear.sag * t * (1 - t));
      }
    }
    arc(gear.frontX, frontY, gear.endR, TOP, down, ARC_STEPS);
    arc(firstX, firstY, wheelR, down, -TOP, WHEEL_ARC_STEPS);
    for (let i = 1; i < road - 1; i++) point(gear.roadX[i], gear.roadY + wheels[i] - wheelR);
    arc(lastX, lastY, wheelR, -TOP, up, WHEEL_ARC_STEPS);
    point(px[0], py[0]);
  }

  build(new Float32Array(road), 0, 0);
  const length = along[count - 1];

  function place(wheels: ArrayLike<number>, front: number, rear: number, distance: number, out: Float32Array): void {
    build(wheels, front, rear);
    const n = gear.links;
    const pitch = along[count - 1] / n;
    const moved = (((distance / length) * n) % n + n) % n;
    const whole = Math.floor(moved);
    const frac = moved - whole;

    // Hinge i sits at arc length (i + frac) * pitch; link i spans hinges i and i + 1.
    let k = 1;
    let ax = 0;
    let ay = 0;
    let firstX = 0;
    let firstY = 0;
    for (let i = 0; i <= n; i++) {
      let bx = firstX;
      let by = firstY;
      if (i < n) {
        const s = (i + frac) * pitch;
        while (k < count - 1 && along[k] < s) k++;
        const step = along[k] - along[k - 1];
        const t = step > 0 ? (s - along[k - 1]) / step : 0;
        bx = px[k - 1] + (px[k] - px[k - 1]) * t;
        by = py[k - 1] + (py[k] - py[k - 1]) * t;
      }
      if (i === 0) {
        firstX = bx;
        firstY = by;
      } else {
        // A link keeps its index as the belt carries it round.
        const id = ((i - 1 - whole + n) % n) * 3;
        out[id] = (ax + bx) / 2;
        out[id + 1] = (ay + by) / 2;
        out[id + 2] = Math.atan2(by - ay, bx - ax);
      }
      ax = bx;
      ay = by;
    }
  }

  return { length, place };
}
