/**
 * tank/belt.ts — the closed loop one track runs along, and where its links sit.
 *
 * Works in the side plane of the hull (gear.ts). The loop goes up round the rear
 * sprocket, forward along the top over the return rollers, down round the front
 * idler and back under the road wheels. Down there it is a taut string: it passes
 * below every wheel and above the ground, so it hangs straight between two wheels
 * and drapes over a rock. What is left of its length sags along the top.
 */

import { END_REACH, type Gear, type Profile } from './gear';

export interface Belt {
  /** Rest length of the loop. */
  readonly length: number;
  /**
   * Place every link after the belt has moved `distance` (forward travel > 0).
   * `lifts` holds each road wheel's height above rest from slot `first` on, front to
   * rear. Writes x, y and angle per link into `out`; at angle 0 a link moves along +x.
   */
  place(ground: Profile, lifts: ArrayLike<number>, first: number, distance: number, out: Float32Array): void;
}

const ARC_STEPS = 10;
const SAG_STEPS = 5;
/** The top run never hangs lower than this many times its rest sag. */
const SAG_MAX = 1.6;
const TOP = Math.PI / 2;
/** Angle below the horizontal at which the lower run leaves an end wheel. */
const LEAVE = Math.acos(END_REACH);

export function createBelt(gear: Gear): Belt {
  const road = gear.roadX.length;
  const wheelR = gear.roadR + gear.belt;
  const supports = [gear.rearX, ...[...gear.rollerX].sort((a, b) => a - b), gear.frontX];
  const spans = supports.length - 1;
  const reach = gear.frontX - gear.rearX;
  const topY = gear.endY + gear.endR;

  // The corridor of the lower run, and the points where the string bends.
  const n = gear.to - gear.from + 1;
  const xs = Float64Array.from({ length: n }, (_, i) => gear.firstX + (gear.from + i) * gear.step);
  const low = new Float64Array(n);
  const high = new Float64Array(n);
  const bend = new Int32Array(n);
  const bendY = new Float64Array(n);
  let bends = 0;

  const capacity = 2 * (ARC_STEPS + 1) + spans * SAG_STEPS + n + 1;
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

  function arc(cx: number, from: number, to: number): void {
    for (let i = 0; i <= ARC_STEPS; i++) {
      const a = from + ((to - from) * i) / ARC_STEPS;
      point(cx + gear.endR * Math.cos(a), gear.endY + gear.endR * Math.sin(a));
    }
  }

  function under(cx: number, cy: number, r: number): void {
    const first = Math.max(0, Math.ceil((cx - r - xs[0]) / gear.step));
    for (let i = first; i < n && xs[i] <= cx + r; i++) {
      const d = xs[i] - cx;
      high[i] = Math.min(high[i], cy - Math.sqrt(Math.max(0, r * r - d * d)));
    }
  }

  /** Shortest way from the first to the last point between `low` and `high` (funnel algorithm). */
  function pullTaut(): void {
    bends = 0;
    let at = 0;
    let y = low[0];
    bend[bends] = 0;
    bendY[bends++] = y;
    while (at < n - 1) {
      let least = -Infinity;
      let most = Infinity;
      let floor = -1;
      let roof = -1;
      let next = n - 1;
      let nextY = low[n - 1];
      for (let j = at + 1; j < n; j++) {
        const run = xs[j] - xs[at];
        const lo = (low[j] - y) / run;
        const hi = (high[j] - y) / run;
        if (lo > most) {
          next = roof;
          nextY = high[roof];
          break;
        }
        if (hi < least) {
          next = floor;
          nextY = low[floor];
          break;
        }
        if (lo >= least) {
          least = lo;
          floor = j;
        }
        if (hi <= most) {
          most = hi;
          roof = j;
        }
      }
      at = next;
      y = nextY;
      bend[bends] = at;
      bendY[bends++] = y;
    }
  }

  /** Height of the top run at x if it hangs `sag` deep, kept off the road wheels below it. */
  function topRun(x: number, t: number, sag: number, lifts: ArrayLike<number>, first: number): number {
    let y = topY - 4 * sag * t * (1 - t);
    for (let i = 0; i < road; i++) {
      const lift = lifts[first + i];
      const d = x - gear.wheelX(i, lift);
      if (Math.abs(d) < wheelR) y = Math.max(y, gear.roadY + lift + Math.sqrt(wheelR * wheelR - d * d));
    }
    return y;
  }

  /** `slack` is the length left for the top run, or null at rest, where the sag is given. */
  function build(ground: Profile, lifts: ArrayLike<number>, first: number, whole: number | null): void {
    for (let i = 0; i < n; i++) {
      low[i] = ground[gear.from + i] + gear.tread;
      high[i] = topY - gear.endR / 2;
    }
    under(gear.rearX, gear.endY, gear.endR);
    under(gear.frontX, gear.endY, gear.endR);
    for (let i = 0; i < road; i++) under(gear.wheelX(i, lifts[first + i]), gear.roadY + lifts[first + i], wheelR);
    low[0] = high[0];
    low[n - 1] = high[n - 1];
    for (let i = 0; i < n; i++) low[i] = Math.min(low[i], high[i]);
    pullTaut();

    let sag = gear.sag;
    if (whole !== null) {
      let bottom = 0;
      for (let i = 1; i < bends; i++) bottom += Math.hypot(xs[bend[i]] - xs[bend[i - 1]], bendY[i] - bendY[i - 1]);
      const arcs = 2 * gear.endR * (Math.PI / 2 + LEAVE);
      const slack = whole - bottom - arcs - reach;
      sag = Math.min(gear.sag * SAG_MAX, Math.sqrt((Math.max(0, slack) * 3 * reach) / 8) / spans);
    }

    count = 0;
    arc(gear.rearX, Math.PI + LEAVE, TOP);
    for (let s = 1; s <= spans; s++) {
      for (let i = 1; i < SAG_STEPS + (s < spans ? 1 : 0); i++) {
        const t = i / SAG_STEPS;
        const x = supports[s - 1] + (supports[s] - supports[s - 1]) * t;
        point(x, topRun(x, t, sag, lifts, first));
      }
    }
    arc(gear.frontX, TOP, -LEAVE);
    for (let i = bends - 1; i >= 0; i--) point(xs[bend[i]], bendY[i]);
    point(px[0], py[0]);
  }

  build(new Float64Array(gear.points), new Float32Array(road), 0, null);
  const length = along[count - 1];

  function place(ground: Profile, lifts: ArrayLike<number>, first: number, distance: number, out: Float32Array): void {
    build(ground, lifts, first, length);
    const links = gear.links;
    const pitch = along[count - 1] / links;
    const moved = (((distance / length) * links) % links + links) % links;
    const whole = Math.floor(moved);
    const frac = moved - whole;

    // Hinge i sits at arc length (i + frac) * pitch; link i spans hinges i and i + 1.
    let k = 1;
    let ax = 0;
    let ay = 0;
    let startX = 0;
    let startY = 0;
    for (let i = 0; i <= links; i++) {
      let bx = startX;
      let by = startY;
      if (i < links) {
        const s = (i + frac) * pitch;
        while (k < count - 1 && along[k] < s) k++;
        const step = along[k] - along[k - 1];
        const t = step > 0 ? (s - along[k - 1]) / step : 0;
        bx = px[k - 1] + (px[k] - px[k - 1]) * t;
        by = py[k - 1] + (py[k] - py[k - 1]) * t;
      }
      if (i === 0) {
        startX = bx;
        startY = by;
      } else {
        // A link keeps its index as the belt carries it round.
        const id = ((i - 1 - whole + links) % links) * 3;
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
