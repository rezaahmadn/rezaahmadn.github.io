/**
 * tank/gear.ts — the measures of the running gear, and what follows from them.
 *
 * Everything under src/tank that says "metres" means the frame of the tank model:
 * X forward, Y up, Z right, y = 0 at the bottom of the tracks at rest. The ground
 * under a track is a `Profile`: its height in that frame at evenly spaced x, from a
 * little behind the sprocket to a little before the idler.
 */

/** Written into the tank GLB by scripts/build-tank.mjs. */
export interface GearSpec {
  /** Links per track. */
  links: number;
  /** Distance from the tank's centreline to the middle of a track. */
  half: number;
  /** Width of a link. */
  width: number;
  frontX: number;
  rearX: number;
  /** Height and pitch radius of the idler and sprocket. */
  endY: number;
  endR: number;
  /** Road wheels, front to rear. */
  roadX: number[];
  roadY: number;
  roadR: number;
  /** From the wheel's rim to the middle of the belt, and from there to the tip of a cleat. */
  belt: number;
  tread: number;
  rollerX: number[];
  /** How far the top run hangs between two supports. */
  sag: number;
  /** Swing arm: its length, the height of its pivot, and how far the wheel drops and rises. */
  arm: number;
  armY: number;
  droop: number;
  bump: number;
  body: {
    /** Length, width, height. */
    size: [number, number, number];
    /** Height of the centre of mass. */
    comY: number;
    /** Bottom line of the hull as [x, y] from rear to front, and half its width. */
    belly: [number, number][];
    bellyHalf: number;
  };
}

export type Profile = Float64Array;

/** Distance between two points of a profile. */
const SPACING = 0.08;
/** How far a profile reaches past the end wheels. */
const MARGIN = 0.2;
/** Where on an end wheel the belt's lower run starts, as a share of its radius. */
export const END_REACH = 0.98;

export interface Gear extends GearSpec {
  /** Points of a profile, the x of the first, and the distance between two. */
  points: number;
  firstX: number;
  step: number;
  /** The part of a profile between the outermost points of the belt. */
  from: number;
  to: number;
  /** Where a road wheel's axle is with the wheel `lift` above rest. */
  wheelX(wheel: number, lift: number): number;
}

export function createGear(spec: GearSpec): Gear {
  const start = spec.rearX - END_REACH * spec.endR;
  const length = spec.frontX + END_REACH * spec.endR - start;
  const spans = Math.ceil(length / SPACING);
  const step = length / spans;
  const from = Math.ceil(MARGIN / step);
  const armX = Math.sqrt(spec.arm ** 2 - (spec.armY - spec.roadY) ** 2);
  return {
    ...spec,
    points: spans + 1 + 2 * from,
    firstX: start - from * step,
    step,
    from,
    to: from + spans,
    wheelX(wheel, lift) {
      const drop = spec.armY - spec.roadY - lift;
      return spec.roadX[wheel] + armX - Math.sqrt(spec.arm * spec.arm - drop * drop);
    },
  };
}
