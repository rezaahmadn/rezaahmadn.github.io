/**
 * types.ts — the cross-module contract (PRD §9).
 * These interfaces are the exact API each module produces/consumes. Do not
 * change a shape here without updating every module that depends on it.
 */

import * as THREE from 'three';
import type { Site } from './data/sites';
import type { Layout } from './world/scenery/layout';
import type { Rocks } from './world/rocks';

// ---------------------------------------------------------------------------
// Core value shapes
// ---------------------------------------------------------------------------

/** Result of a downward ground raycast at some (x, z). */
export interface GroundSample {
  height: number;
  normal: THREE.Vector3;
}

/** An upright cylinder that stands in the tank's way. */
export interface Collider {
  x: number;
  z: number;
  radius: number;
  /**
   * The tank runs into it at `speed` (world units/s) along the unit direction (dx, dz).
   * Returns the share of that speed the tank loses (0..1) if the thing gives way, or
   * null if it holds. Without it the thing always holds. What gave way takes itself
   * out of `GameContext.colliders`.
   */
  ram?(speed: number, dx: number, dz: number): number | null;
}

/** Something low the tracks climb over: a round heap on the ground, highest in the middle. */
export interface Bump {
  x: number;
  z: number;
  radius: number;
  height: number;
}

/** Normalized drive intent; throttle & steer each in [-1, 1]. */
export interface DriveInput {
  throttle: number;
  steer: number;
}

/** A site (project or landmark) placed into the world as a building POI. */
export interface PlacedPOI {
  site: Site;
  position: THREE.Vector3;
  radius: number;
  /** World Y of the building's top — used to gate mid-air hit tests (§5.5). */
  top: number;
  mesh: THREE.Object3D;
  /** Where each of the site's clues stands, in the mesh's local space (same order). */
  clues: readonly THREE.Vector3[];
}

/** A chosen POI location before the building mesh is instantiated. */
export interface PoiSpot {
  site: Site;
  position: THREE.Vector3;
  yaw: number;
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

export type AssetKey =
  | 'tank'
  | 'wrecked-building'
  | 'low-poly-house'
  | 'scenery';

/** Loaded GLB registry. `scene` returns the shared loaded group; `clone` a deep copy. */
export interface AssetLibrary {
  scene(key: AssetKey): THREE.Group;
  clone(key: AssetKey): THREE.Object3D;
}

// ---------------------------------------------------------------------------
// Shared game context (passed into world/tank/poi factories)
// ---------------------------------------------------------------------------

export interface GameContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  assets: AssetLibrary;
  rng: () => number;
  seed: number;
  sampleGround(x: number, z: number): GroundSample;
  colliders: Collider[];
  /** Wrecks and rubble. Added and removed while the game runs. */
  bumps: Bump[];
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

/** Unified keyboard + touch input (PRD §5.6). */
export interface InputSystem {
  /** Hull drive intent (throttle/steer). */
  drive(): DriveInput;
  /** Turret yaw delta for this frame, in radians. */
  turret(): number;
  /** Edge-triggered fire: true once per press, then consumed. */
  consumeFire(): boolean;
  /** When true, gameplay input is paused (popup/dialog open). */
  paused: boolean;
  /** True on coarse-pointer / touch devices. */
  isTouch: boolean;
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

export interface FXSystem {
  muzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3): void;
  groundExplosion(pos: THREE.Vector3): void;
  splash(pos: THREE.Vector3): void;
  update(dt: number): void;
}

// ---------------------------------------------------------------------------
// World / gameplay systems (factory return shapes)
// ---------------------------------------------------------------------------

export interface TerrainSystem {
  sampleGround(x: number, z: number): GroundSample;
  mesh: THREE.Object3D;
  /** Level the lots, lay the roads between them and paint both onto the ground. */
  prepare(spots: readonly PoiSpot[]): RoadNet;
}

export interface WaterSystem {
  update(dt: number): void;
  addRipple(x: number, z: number, amp: number): void;
}

/** The roads between sites, as seen by anything that must stay off them. */
export interface RoadNet {
  /** Distance from (x, z) to the nearest road edge; negative on the road. */
  distance(x: number, z: number): number;
}

/** Trees, bushes, houses and vehicles that react to the tank and its shells. */
export interface ScenerySystem {
  update(dt: number, tank: Pick<THREE.Object3D, 'position' | 'quaternion'>): void;
  /**
   * The first thing a shell flies into between `from` and `to`, which then reacts:
   * how far along that is (0..1), or null. What `from` is already inside does not count.
   */
  hitTest(from: THREE.Vector3, to: THREE.Vector3): number | null;
  /** A puff of dust within `spread` of a point. */
  dust(x: number, y: number, z: number, spread: number): void;
}

export interface GrassSystem {
  update(dt: number, tankPos: THREE.Vector3): void;
}

export interface ScatterResult {
  colliders: Collider[];
  poiSpots: PoiSpot[];
  decoration: THREE.Object3D[];
  layout: Layout;
  scenery: ScenerySystem;
  rocks: Rocks;
}

export interface POISystem {
  pois: PlacedPOI[];
  hitTest(p: THREE.Vector3): PlacedPOI | null;
  /** Kick off the building scale-pulse (1 → 1.06 → 1, 200 ms) on a POI hit (§5.5). */
  pulse(target: PlacedPOI): void;
  /** Put the "visited" check on a site's label. */
  setVisited(id: string): void;
  update(dt: number, tankPos: THREE.Vector3): void;
}

export interface TankSystem {
  object: THREE.Object3D;
  position: THREE.Vector3;
  /** Where the bore is and points, without firing. */
  aim(): { position: THREE.Vector3; direction: THREE.Vector3 };
  getMuzzle(): { position: THREE.Vector3; direction: THREE.Vector3 };
  update(dt: number): void;
}

export interface ProjectileSystem {
  fire(origin: THREE.Vector3, dir: THREE.Vector3): void;
  /** The site a shell fired now would reach over open ground. Scenery in the way is not looked at. */
  aimedAt(origin: THREE.Vector3, dir: THREE.Vector3): PlacedPOI | null;
  update(dt: number): void;
}

export interface CameraRig {
  update(dt: number, target: THREE.Vector3): void;
}

// ---------------------------------------------------------------------------
// UI systems (factory return shapes)
// ---------------------------------------------------------------------------

export interface LoadingUI {
  setProgress(p: number, label?: string): void;
  waitForEnter(): Promise<void>;
  /** Close the Battle City curtains over the briefing; resolves once the screen
   *  is fully covered (build the world underneath, then call reveal()). */
  hide(): Promise<void>;
  /** Open the curtains onto the world (enforces a minimum STAGE-card hold). */
  reveal(): void;
}

export interface IntroDialog {
  start(anchor: () => { x: number; y: number } | null): void;
  /** Types on by `dt` seconds and keeps the bubble at its anchor. */
  update(dt: number): void;
  done: boolean;
}

/** A point in a picture: fractions of its width and height from the top left. */
export interface PicturePoint {
  x: number;
  y: number;
}

/** The window on the page a picture is for, in CSS pixels. */
export interface PictureFrame {
  width: number;
  height: number;
  /** Edge of the number blocks that will stand on the picture. */
  number: number;
}

/** Takes the pictures of buildings that the field report shows. */
export interface PortraitStudio {
  /**
   * Where the number of each of the POI's clues goes, and the picture itself: the
   * building on a transparent ground, in the shape of `frame` and sharp enough for it.
   */
  shoot(poi: PlacedPOI, frame: PictureFrame): { pins: PicturePoint[]; image: Promise<ImageData> };
  /** Compile every shader the pictures need, so the first card opens without a hitch. */
  warmUp(pois: readonly PlacedPOI[]): void;
}

export interface Popup {
  open(poi: PlacedPOI): void;
  close(): void;
  readonly isOpen: boolean;
}

export interface HUD {
  fadeAfterFirstShot(): void;
  /** Update the "sites visited" counter (e.g. 4/6). */
  setSites(visited: number, total: number): void;
  element: HTMLElement;
}

/** The round map in the corner (§8.2): heading up, every site a mark, yellow once visited. */
export interface MinimapSystem {
  /** Redraw the dynamic layer. `forward` is the tank's world-space heading. */
  update(tankPos: THREE.Vector3, forward: THREE.Vector3): void;
  /** Flip a POI to its "visited" style. */
  setVisited(id: string): void;
  element: HTMLElement;
}

/** The site the tank is at, as the radio talks about it. */
export interface RadioCall {
  siteId: string;
  /** Names the building in the toast's header. */
  about: string;
  /** What to say; left out when there is nothing (more) to say about the site. */
  text?: string;
}

/**
 * Commander Reza's radio: a non-blocking toast about the site the tank is at,
 * plus the one input-pausing finale card shown when every site is visited.
 */
export interface RadioSystem {
  /** Once per frame. The radio is silent and hidden while `open` is false. */
  update(dt: number, call: RadioCall | null, open: boolean): void;
  /** Warn that a real company's building is in the line of fire; null ends it. */
  warn(company: string | null): void;
  finale(): void;
}

export type { Site };
