/**
 * config.ts — every tunable named in the PRD.
 * All game modules import their constants from here (single source of truth).
 */

// --- World ---
export const WORLD_SIZE = 140;
/** The ground is a square lattice with this many cells along each side. */
export const WORLD_CELLS = 126;
/** The tank stops here, on the dashed line. */
export const WORLD_BOUND = 66;
export const SPAWN_FLAT_RADIUS = 6;
export const LAKE_CENTER = { x: -25, z: -20 } as const;
/** No water lies further than this from the lake's centre along x or z. */
export const LAKE_REACH = 24;
export const WATER_LEVEL = -1.2;

// --- Tank ---
export const TANK_LENGTH = 4.5;
/** From the turret's axis to the muzzle. */
export const GUN_REACH = 3.27;
export const TANK_FORWARD_SPEED = 5.3;
export const TANK_REVERSE_SPEED = 3.4;
/** Rate of turn on the spot, and at full speed. */
export const TANK_YAW_SPEED = 1.35;
export const TANK_YAW_SPEED_FAST = 0.85;
export const TANK_WATER_SPEED_MULT = 0.6;
export const TURRET_YAW_SPEED = 1.8;

// --- Projectiles ---
export const FIRE_COOLDOWN = 0.6;
export const SHELL_SPEED = 30;
export const SHELL_GRAVITY = -9;
export const SHELL_LIFETIME = 4;
export const SHELL_POOL = 6;

// --- POIs ---
/** Shell hit radius around a site's centre. */
export const POI_RADIUS = 7;
/** Every site building (dressing included) fits within this xz radius. */
export const SITE_LOT_RADIUS = 6;
/** Clear ground kept between neighbouring site lots. */
export const SITE_LOT_GAP = 2;
export const POI_MIN_FROM_SPAWN = 12;
/** Sites stay inside this circle; the land beyond it is for hills, woods and views. */
export const POI_MAX_FROM_ORIGIN = 48;

// --- Decoration ---
/** Upper limits; the layout stops earlier when it runs out of good ground. */
export const DECO_TREES = 270;
export const DECO_BUSHES = 300;
export const DECO_ROCKS = 40;
export const DECO_MIN_FROM_SPAWN = 8;
/** Decoration stays this far outside a site's lot (SITE_LOT_RADIUS). */
export const DECO_LOT_MARGIN = 1;
/** Clear ground between the edge of a road and anything that stands beside it. */
export const DECO_ROAD_MARGIN = 1;

// --- Camera ---
export const CAMERA_FOV = 20;
export const CAMERA_OFFSET = { x: 31, y: 39, z: 31 } as const;
/** World units a tall screen shows from side to side where the tank is, and how far
 *  the view may widen for that. */
export const CAMERA_MIN_WIDTH = 18;
export const CAMERA_MAX_WIDENING = 1.5;
export const CAMERA_LERP = 0.05;
/** Seconds the camera takes to follow the tank up or down. */
export const CAMERA_HEIGHT_TIME = 0.45;

// --- Water / ripples ---
export const RIPPLE_MAX = 12;
export const RIPPLE_TANK_INTERVAL = 0.25;
export const RIPPLE_TANK_AMP = 0.12;
export const RIPPLE_SPLASH_AMP = 0.5;

// --- Sky / fog (warm late-afternoon haze) ---
export const SKY_COLOR = 0xe9cfa6;
export const FOG_COLOR = 0xe9cfa6;

// --- FX timings ---
export const MUZZLE_FLASH_MS = 90;
export const EXPLOSION_LIFETIME = 0.7;
