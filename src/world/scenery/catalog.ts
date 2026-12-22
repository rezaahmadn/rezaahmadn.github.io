/**
 * catalog.ts — what each kind of scenery is: how big, how solid, and how it reacts.
 * Sizes are world units at instance scale 1 and match the models (tests/scenery.test.ts).
 */

/** Spring that every prop swings on. Tilts are radians from upright. */
export interface Swing {
  stiffness: number;
  damping: number;
  /** Angular speed a shell gives it. */
  kick: number;
  /** Lean that stays after each hit, up to `lean` times MAX_GIVES. */
  lean?: number;
}

export interface Kind {
  height: number;
  /** Ground it needs for itself when things are placed next to each other. */
  room: number;
  /** Circles that stop the tank, as [local x, local z, radius]. None: it drives over. */
  solid: ReadonlyArray<readonly [number, number, number]>;
  /** Radius of the upright cylinder a shell has to enter. */
  hit: number;
  /** Cylinders to enter instead of that one, as [local x, local z, radius, underside]. */
  parts?: ReadonlyArray<readonly [number, number, number, number]>;
  swing: Swing;
  /** Open enough to stand between the camera and a project. */
  airy?: boolean;
  /** Share of the full wind sway. */
  sway?: number;
  /** A shell fells it: height of the break and the angle at which it lies. */
  snap?: { cut: number; rest: number };
  /** The tank pushes it over: it springs back, or stays down. */
  soft?: 'springs' | 'stays';
  /** Colour of what flies off when it is hit. */
  puff: 'leaf' | 'dust';
}

const BUSH: Swing = { stiffness: 55, damping: 4, kick: 3 };
const TREE: Swing = { stiffness: 50, damping: 4, kick: 1 };
const BUILDING: Swing = { stiffness: 260, damping: 8, kick: 0.3 };
const STALL: Swing = { stiffness: 110, damping: 4.5, kick: 0.9 };
const CAR: Swing = { stiffness: 70, damping: 3.4, kick: 1.5 };
const POST: Swing = { stiffness: 60, damping: 2.4, kick: 1.3, lean: 0.09 };
const BIKE: Swing = { stiffness: 34, damping: 6, kick: 3, lean: 1.35 };

/** Two posts and the beam across them. */
const GATE: Kind['parts'] = [
  [-1.87, 0, 0.35, 0],
  [1.87, 0, 0.35, 0],
  ...[-1.2, -0.4, 0.4, 1.2].map((x) => [x, 0, 0.45, 2.5] as const),
];

export const KINDS = {
  'shade-tree': { height: 4.9, room: 1.5, solid: [[0, 0, 0.45]], hit: 1.1, swing: TREE, sway: 0.7, snap: { cut: 0.75, rest: 1.2 }, puff: 'leaf' },
  coconut: { height: 5.7, room: 1.2, solid: [[0, 0, 0.32]], hit: 0.8, swing: TREE, sway: 1, snap: { cut: 0.8, rest: 1.4 }, puff: 'leaf' },
  bamboo: { height: 5.1, room: 1.4, solid: [[0, 0, 0.55]], hit: 0.95, swing: TREE, sway: 1.2, snap: { cut: 0, rest: 1.35 }, puff: 'leaf' },
  frangipani: { height: 3.3, room: 1.4, solid: [[0, 0, 0.3]], hit: 1.1, swing: TREE, sway: 0.7, snap: { cut: 0.5, rest: 1.1 }, puff: 'leaf' },
  banana: { height: 2.5, room: 0.9, solid: [], hit: 0.8, swing: TREE, sway: 1.6, snap: { cut: 0, rest: 1.4 }, soft: 'stays', puff: 'leaf' },
  boxwood: { height: 1.2, room: 0.45, solid: [], hit: 0.75, swing: BUSH, sway: 1.5, soft: 'springs', puff: 'leaf' },
  croton: { height: 1.4, room: 0.4, solid: [], hit: 0.6, swing: BUSH, sway: 2, soft: 'springs', puff: 'leaf' },
  fern: { height: 1.1, room: 0.45, solid: [], hit: 0.7, swing: BUSH, sway: 2, soft: 'springs', puff: 'leaf' },
  /** Only the place: rocks.ts gives them shape, and the tank climbs that. */
  rocks: { height: 1.2, room: 1.2, solid: [], hit: 0, swing: BUILDING, puff: 'dust' },

  'house-gable': { height: 3.3, room: 3, solid: [[-1.1, 0, 1.75], [1.1, -0.2, 1.75]], hit: 2.4, swing: BUILDING, puff: 'dust' },
  'house-hip': { height: 3.3, room: 3, solid: [[-1.1, 0, 1.8], [1.1, 0, 1.8]], hit: 2.4, swing: BUILDING, puff: 'dust' },
  'house-carport': { height: 3.5, room: 3, solid: [[-0.9, 0.9, 1.6], [-0.9, -0.9, 1.6], [1.5, 0.2, 1.4]], hit: 2.4, swing: BUILDING, puff: 'dust' },
  warung: { height: 2, room: 2.1, solid: [[-0.8, 0, 1.1], [0.8, 0, 1.1]], hit: 1.6, swing: STALL, puff: 'dust' },
  'cigarette-stall': { height: 1.9, room: 1.2, solid: [[0, 0, 0.75]], hit: 0.9, swing: STALL, puff: 'dust' },
  'guard-post': { height: 2.8, room: 1.8, solid: [[0, 0, 1.2]], hit: 1.3, swing: STALL, puff: 'dust' },
  gapura: { height: 3.7, room: 2.4, solid: [[-1.95, 0, 0.35], [1.95, 0, 0.35]], hit: 2.1, parts: GATE, airy: true, swing: { ...STALL, kick: 0.6 }, puff: 'dust' },

  angkot: { height: 1.8, room: 1.7, solid: [[-0.7, 0, 0.8], [0.7, 0, 0.8]], hit: 1.2, swing: CAR, puff: 'dust' },
  bajaj: { height: 1.5, room: 1.4, solid: [[-0.45, 0, 0.6], [0.45, 0, 0.6]], hit: 0.95, swing: { ...CAR, kick: 2 }, puff: 'dust' },
  becak: { height: 1.5, room: 1.2, solid: [[0, 0, 0.65]], hit: 0.8, swing: { ...CAR, kick: 2.4 }, puff: 'dust' },
  gerobak: { height: 1.7, room: 1.1, solid: [[0, 0, 0.7]], hit: 0.8, swing: { ...CAR, kick: 1.8 }, puff: 'dust' },
  motorbike: { height: 0.95, room: 0.8, solid: [], hit: 0.6, swing: BIKE, soft: 'stays', puff: 'dust' },
  bicycle: { height: 0.95, room: 0.8, solid: [], hit: 0.6, swing: BIKE, soft: 'stays', puff: 'dust' },

  'power-pole': { height: 5.4, room: 0.8, solid: [[0, 0, 0.22]], hit: 0.5, swing: POST, puff: 'dust' },
  'street-lamp': { height: 3.6, room: 0.8, solid: [[0, 0, 0.2]], hit: 0.45, swing: POST, puff: 'dust' },
} as const satisfies Record<string, Kind>;

export type KindName = keyof typeof KINDS;

export const kindOf = (name: KindName): Kind => KINDS[name];
