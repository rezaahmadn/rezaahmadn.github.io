/**
 * main.ts — bootstrap, system wiring, and the render loop (PRD §2, §9).
 *
 * Cold-load flow:
 *   1. Build renderer + scene + lights + fog + isometric camera on #app.
 *   2. Show the loading screen; load every GLB, streaming progress into it.
 *   3. Wait for the player to press/click "enter", then fade the loader out.
 *   4. Build the shared GameContext (seeded rng + terrain height authority).
 *   5. Instantiate world, water, decoration/POIs, tank, camera, FX, projectiles,
 *      and all UI, then start the intro speech bubble anchored above the tank.
 *   6. Run the loop: fire on demand, advance every system by dt, render.
 *
 * Systems communicate only through the small interfaces in types.ts — no globals.
 */

import * as THREE from 'three';
import {
  SKY_COLOR,
  FOG_COLOR,
  CAMERA_FOV,
  CAMERA_OFFSET,
  FIRE_COOLDOWN,
} from './config';
import type { GameContext, Collider } from './types';
import { createAssetLibrary } from './util/assets';
import { initRng } from './util/rng';
import { createTerrain } from './world/terrain';
import type { RoadLayout } from './world/roads';
import { createWater } from './world/water';
import { generateWorld } from './world/scatter';
import { createGrass } from './world/grass';
import { createPOIs } from './world/poi';
import { createPortraitStudio } from './world/portrait';
import { createInput } from './input';
import { createRadio } from './ui/radio';
import { createTank } from './tank/tank';
import { createProjectiles } from './tank/projectile';
import { createFX } from './fx/explosion';
import { createCameraRig, viewHeight, widening } from './camera';
import { createAudio } from './audio';
import { createLoading } from './ui/loading';
import { createIntroDialog } from './ui/dialog';
import { createPopup } from './ui/popup';
import { createHUD } from './ui/hud';
import { createHudRects } from './ui/hudRects';
import { createMinimap } from './ui/minimap';
import { createPauseMenu } from './ui/pause';
import { createSun, SHADOW_HALF_EXTENT } from './world/sun';
import { measureFrames, readShowcase, readSpawn } from './devflags';
import { SITE_LOT_RADIUS } from './config';

// --- Canvas -----------------------------------------------------------------
const canvas = document.getElementById('app') as HTMLCanvasElement;

// Phones (coarse pointer): cap pixel ratio at 1.5 and halve the shadow map (§3, §5.6).
const isCoarsePointer =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches;
const MAX_PIXEL_RATIO = isCoarsePointer ? 1.5 : 2;
const SHADOW_MAP_SIZE = isCoarsePointer ? 1024 : 2048;

// Prefer the visual viewport (URL-bar show/hide, pinch-zoom) over the layout
// viewport so the canvas and projected screen anchors stay aligned on mobile (§5.6).
const viewportWidth = (): number => window.visualViewport?.width ?? window.innerWidth;
const viewportHeight = (): number => window.visualViewport?.height ?? window.innerHeight;

// --- Renderer ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
renderer.setSize(viewportWidth(), viewportHeight());
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Dev/screenshot flags (inert unless present in the URL — see devflags.ts).
const showcase = readShowcase(location.search);
const viewZoom = showcase?.zoom ?? 1;

// --- Scene + fog ------------------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY_COLOR);
scene.fog = new THREE.Fog(FOG_COLOR, 62 * viewZoom, 190 * viewZoom);

// --- Camera (isometric-ish follow, fov 20) ----------------------------------
const camera = new THREE.PerspectiveCamera(
  CAMERA_FOV,
  viewportWidth() / viewportHeight(),
  0.1,
  500,
);
camera.position.set(CAMERA_OFFSET.x, CAMERA_OFFSET.y, CAMERA_OFFSET.z).multiplyScalar(viewZoom);
camera.lookAt(0, 0, 0);

// --- Lighting: 1 directional (shadows, box follows the view) + hemisphere ---
// A tall screen shows more ground up and down than the box usually covers.
const shadowHalfExtent = Math.max(SHADOW_HALF_EXTENT, 0.8 * viewHeight(camera.aspect));
const sun = createSun(scene, SHADOW_MAP_SIZE, shadowHalfExtent * viewZoom);

const hemi = new THREE.HemisphereLight(0xc6d8f6, 0x94825f, 1.6);
scene.add(hemi);

// --- Resize -----------------------------------------------------------------
function onResize(): void {
  const w = viewportWidth();
  const h = viewportHeight();
  camera.aspect = w / h;
  camera.zoom = 1 / widening(camera.aspect);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
}
onResize();
window.addEventListener('resize', onResize);
// The visual viewport changes independently of the layout viewport on mobile.
window.visualViewport?.addEventListener('resize', onResize);
window.visualViewport?.addEventListener('scroll', onResize);

/** Project a world point to viewport pixels, or null if it's behind the camera. */
const _proj = new THREE.Vector3();
function projectToScreen(world: THREE.Vector3): { x: number; y: number } | null {
  _proj.copy(world).project(camera);
  if (_proj.z > 1) return null; // behind camera / beyond the far plane
  return {
    x: (_proj.x * 0.5 + 0.5) * viewportWidth(),
    y: (-_proj.y * 0.5 + 0.5) * viewportHeight(),
  };
}

/** Seconds between looks at what the gun points at. */
const AIM_CHECK_S = 0.1;

// --- Boot -------------------------------------------------------------------
async function boot(): Promise<void> {
  // 1) Loading screen + asset load.
  const loading = createLoading();
  const assets = await createAssetLibrary().load((f) => loading.setProgress(f));
  await loading.waitForEnter();
  // Battle City stage wipe: wait until the curtains fully cover the screen,
  // build the whole world underneath the STAGE card, then reveal() at the end
  // of boot — the authentic NES loading structure (and it keeps the heavy
  // world-build from ever blocking the wipe animation).
  await loading.hide();

  // waitForEnter() resolved on a real click/keypress, so the browser autoplay
  // policy is satisfied — start the looping background music now (post-gesture).
  const audio = createAudio();
  audio.start();

  // 2) Seeded rng + terrain (the single height authority).
  const { seed, rng } = initRng();
  const terrain = createTerrain(scene, seed);

  // 3) Shared game context. colliders start empty; scatter + POIs fill it.
  const colliders: Collider[] = [];
  const ctx: GameContext = {
    scene,
    camera,
    renderer,
    assets,
    rng,
    seed,
    sampleGround: (x, z) => terrain.sampleGround(x, z),
    colliders,
    bumps: [],
  };

  // 4) The procedural world layout, then the lake over the finished ground.
  let roads: RoadLayout | undefined;
  const { poiSpots, scenery, rocks } = generateWorld(
    ctx,
    { prepare: (spots) => (roads = terrain.prepare(spots)), finish: terrain.finish },
    terrain.landform.isField,
  );
  const water = createWater(scene, (x, z) => terrain.sampleGround(x, z).height);
  const grass = createGrass(ctx, poiSpots, roads, {
    isSand: terrain.isSand,
    paddy: terrain.landform.paddy,
    density: isCoarsePointer ? 0.55 : 1,
  });

  // 5) Input, radio, and POIs. The radio needs input (its finale pauses the
  //    game); POIs need the radio for proximity quips. The radio stays silent
  //    during the intro and while a card pauses the game; `dialog` exists by the
  //    time the loop asks.
  const input = createInput(canvas);
  const radio = createRadio(input);
  const poi = createPOIs(ctx, poiSpots, radio, () => dialog.done && !input.paused, createHudRects(), scenery.dust);

  // FX is built before the tank so the tank can spawn its wading wake rings
  // (§6.3) through the shared FX system.
  const fx = createFX(scene);
  const tank = createTank(ctx, input, water, fx, { isSand: terrain.isSand, roads, rocks: rocks.list });
  const cameraRig = createCameraRig(camera, viewZoom);
  // What the camera follows: the tank, unless ?showcase=<site> frames a site.
  let viewTarget: THREE.Vector3 = tank.position;

  // Dev-only: ?spawn=x,z drops the tank at a world position (terrain-follow sets y).
  const spawn = readSpawn(location.search);
  if (spawn) {
    tank.position.x = spawn.x;
    tank.position.z = spawn.z;
  }
  // Dev-only ?showcase: expose site positions; park the tank in front of a site.
  if (showcase) {
    (window as unknown as Record<string, unknown>).__sites = poi.pois.map((p) => ({
      id: p.site.id,
      x: Math.round(p.position.x * 10) / 10,
      z: Math.round(p.position.z * 10) / 10,
    }));
    const focus = poi.pois.find((p) => p.site.id === showcase.focus);
    if (focus) {
      // Park on the camera's side (+x/+z) of the lot and frame the site itself.
      const d = (SITE_LOT_RADIUS + 2.5) * Math.SQRT1_2;
      tank.position.x = focus.position.x + d;
      tank.position.z = focus.position.z + d;
      viewTarget = focus.position;
    }
  }
  // Dev-only: mark sites visited from the console (tour/finale testing).
  (window as unknown as Record<string, unknown>).__visit = (id: string) =>
    markVisited(id);

  // Dev-only: open a site's field report from the console.
  (window as unknown as Record<string, unknown>).__open = (id: string) => {
    const target = poi.pois.find((p) => p.site.id === id);
    if (target) popup.open(target);
  };

  // 6) UI. The popup must exist before projectiles so the POI-hit callback can
  //    open it. A POI hit opens the FIELD REPORT and advances the tour; when
  //    every site has been visited, Commander Reza sends the finale.
  const studio = createPortraitStudio(renderer);
  studio.warmUp(poi.pois);
  const popup = createPopup(input, studio);
  const hud = createHUD(seed, input.isTouch);
  const minimap = createMinimap(ctx, poi.pois, roads);
  const visited = new Set<string>();
  const totalSites = poi.pois.length;
  hud.setSites(0, totalSites);

  // Advance the tour; when every site is visited, send the finale — but let the
  // player read/close the current field report first.
  function markVisited(id: string): void {
    if (visited.has(id)) return;
    visited.add(id);
    hud.setSites(visited.size, totalSites);
    minimap.setVisited(id);
    poi.setVisited(id);
    if (visited.size === totalSites && totalSites > 0) {
      const check = window.setInterval(() => {
        if (!input.paused) {
          window.clearInterval(check);
          radio.finale();
        }
      }, 300);
    }
  }

  const projectiles = createProjectiles(ctx, fx, poi, water, scenery, (p) => {
    popup.open(p);
    markVisited(p.site.id);
  }, rocks);

  // 7) Intro speech bubble, anchored just above the tank each frame.
  const _anchorWorld = new THREE.Vector3();
  // Tank forward (world −Z at heading 0), reused each frame for the minimap.
  const _mapForward = new THREE.Vector3();
  const dialog = createIntroDialog(input.isTouch);
  // ?showcase keeps the view clean: no intro bubble (and so no radio toasts).
  if (!showcase) dialog.start(() => {
    _anchorWorld.copy(tank.position);
    _anchorWorld.y += 3.5; // float the bubble over the turret
    return projectToScreen(_anchorWorld);
  });

  const pause = createPauseMenu(input, audio);

  // World's built — render one frame beneath the curtains, then open them.
  renderer.render(scene, camera);
  loading.reveal();

  // --- Render loop ----------------------------------------------------------
  const clock = new THREE.Clock();
  // Ground-plane direction the camera looks along (from its +x/+z offset).
  const _viewDir = new THREE.Vector3(-CAMERA_OFFSET.x, 0, -CAMERA_OFFSET.z).normalize();
  const _shadowCenter = new THREE.Vector3();
  const SHADOW_FAR_BIAS = 3;
  let fireTimer = FIRE_COOLDOWN; // ready to fire on the very first press
  let firstShotFired = false;
  let aimTimer = 0;

  /** The real company the gun points at, until its report has been opened. */
  function companyInSights(): string | null {
    if (!dialog.done || input.paused) return null;
    const { position, direction } = tank.aim();
    const site = projectiles.aimedAt(position, direction)?.site;
    return site?.company && !visited.has(site.id) ? site.company : null;
  }

  function tick(): void {
    const dt = Math.min(clock.getDelta(), 0.05); // clamp post-tab-switch spikes

    if (pause.isOpen) {
      // No time passes. Drop a shot or a turret drag that was still waiting.
      input.consumeFire();
      input.turret();
      renderer.render(scene, camera);
      requestAnimationFrame(tick);
      return;
    }

    // Fire: edge-triggered by input, gated by the shared cooldown. input.paused
    // (popup/dialog) makes consumeFire() report false, so combat stays paused
    // while time — and the water sim — keep advancing.
    fireTimer += dt;
    // Check the cooldown BEFORE consuming: consumeFire() has side effects (clears
    // the queued press, starts the FIRE sweep), so a press during cooldown must not
    // be swallowed — it stays queued until the weapon is actually ready.
    if (fireTimer >= FIRE_COOLDOWN && input.consumeFire()) {
      const muzzle = tank.getMuzzle();
      projectiles.fire(muzzle.position, muzzle.direction);
      fireTimer = 0;
      if (!firstShotFired) {
        firstShotFired = true;
        hud.fadeAfterFirstShot();
      }
    }

    // Advance systems. Tank/POI read input.paused internally, so gameplay
    // freezes on pause while water/FX/projectiles keep animating.
    tank.update(dt);
    cameraRig.update(dt, viewTarget);
    // Shadow box on what the camera looks at (nudged toward the far side, which
    // shows more ground than the near side at this camera tilt).
    _shadowCenter.copy(viewTarget).addScaledVector(_viewDir, SHADOW_FAR_BIAS * viewZoom);
    sun.update(_shadowCenter);
    water.update(dt);
    grass.update(dt, tank.position);
    scenery.update(dt, tank.object);
    rocks.update(dt);
    projectiles.update(dt);
    poi.update(dt, tank.position);
    aimTimer += dt;
    if (aimTimer >= AIM_CHECK_S) {
      aimTimer = 0;
      radio.warn(companyInSights());
    }
    fx.update(dt);
    dialog.update(dt);

    // Minimap: tank forward = object local −Z rotated by the hull quaternion
    // (updated in tank.update above); flattened to xz inside the minimap.
    _mapForward.set(0, 0, -1).applyQuaternion(tank.object.quaternion);
    minimap.update(tank.position, _mapForward);

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  // Dev-only: cost of drawing the current view, for before/after comparisons.
  if (showcase) (window as unknown as Record<string, unknown>).__perf = () => measureFrames(renderer, scene, camera);

  tick();
}

boot().catch((err) => console.error('[boot] failed:', err));
