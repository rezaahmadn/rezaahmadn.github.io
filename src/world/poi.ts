/**
 * poi.ts — §7 points of interest.
 *
 * createPOIs(ctx, spots) instantiates one building per PoiSpot (see
 * world/buildings), seats it on the ground, registers its core collider, runs
 * its idle animation, and floats a label above it.
 *
 * At most one site is active: the nearest one while the tank is close. The
 * active site's label grows, brightens and stays inside the view, brackets appear on
 * the ground around its lot, and Commander Reza's radio line about it plays the
 * first time.
 *
 * A site never breaks. When the tank rams one it holds, shivers and sheds dust.
 */

import * as THREE from 'three';
import type {
  Collider,
  GameContext,
  PlacedPOI,
  PoiSpot,
  POISystem,
  RadioCall,
  RadioSystem,
} from '../types';
import { CAMERA_FOV, CAMERA_OFFSET, POI_RADIUS } from '../config';
import { createBuilding } from './buildings';
import { createLabel, placeInView, TITLE_HEIGHT, type Label, type Obstacles, type ViewLimits, type ViewRect } from './label';
import { createLotMarker } from './lotMarker';

// --- Local tunables (not named by config) ---------------------------------
/** Ground probes at this fraction of the lot radius pick the seat height. */
const SEAT_PROBE = 0.55;
/** Vertical gap between building top and label. */
const LABEL_GAP = 1.2;
const LABEL_BOB_AMP = 0.3;
const LABEL_BOB_PERIOD = 2; // seconds
const LABEL_BOB_OMEGA = (Math.PI * 2) / LABEL_BOB_PERIOD;
const LABEL_SWAY_AMP = 0.08;
/** The nearest site within this xz distance of the tank is the active one (§7.1). */
const ACTIVE_DIST = 15;
/** Another site must be this much closer to take over, so the cue never flickers. */
const ACTIVE_HYSTERESIS = 1;
/** Labels away from the tank are smaller and calmer than the active one. */
const LABEL_BASE_SIZE = 0.86;
const LABEL_ACTIVE_BOOST = 0.3; // extra scale fraction when active
const LABEL_BASE_OPACITY = 0.88;
const CUE_RATE = 9; // 1/s, how fast the cue eases in and out

/** Free space at the view's edges for the active label, CSS px. */
const VIEW_INSET = 10;
/** Up to this view width labels are drawn smaller. */
const NARROW_VIEW = 520;
const NARROW_LABEL_SIZE = 0.78;
/** The active label's title is never smaller than this, CSS px. */
const MIN_TITLE_PX = 13;
/** A label that has to move further than this in one frame glides there instead. */
const LABEL_JUMP = 0.35;

/** Half the tank's size on the screen, world units, however it is turned. */
const TANK_HALF_WIDTH = 2.5;
const TANK_HALF_HEIGHT = 1.8;
/** Painted signs at least this fraction of the building's biggest are kept clear. */
const SIGN_MIN_AREA = 0.4;

/** Scale-pulse on POI hit: 1 → PULSE_PEAK → 1 over PULSE_MS (§5.5). */
const PULSE_MS = 200;
const PULSE_S = PULSE_MS / 1000;
const PULSE_PEAK = 0.06;

/** A rammed building shivers along the push, up to SHAKE_REACH, for SHAKE_S. */
const SHAKE_S = 0.5;
const SHAKE_REACH = 0.09;
const SHAKE_RATE = 55;
/** Slower contact than this is only leaning on it. */
const SHAKE_FROM = 1;
/** Ram speed that shakes it as much as it can. */
const SHAKE_FULL = 5;

interface Entry {
  poi: PlacedPOI;
  label: Label;
  call: RadioCall;
  mesh: THREE.Object3D;
  update?: (time: number) => void; // the building's idle animation
  signs: SignQuad[];
  baseX: number;
  baseZ: number;
  baseY: number;
  phase: number;
  boost: number; // smoothed 0..1, 1 = active
  /** Shift along the camera's right and up that keeps the active label in view. */
  shift: THREE.Vector2;
  /** What is left of the glide after the shift jumped. */
  glide: THREE.Vector2;
  float: number; // smoothed 0..1, how much the label bobs
  pulseAge: number; // ≥ PULSE_S when idle (no pulse running)
  shakeAge: number; // ≥ SHAKE_S when it stands still
  shakeX: number;
  shakeZ: number;
}

/** One painted sign: its corners in the space of the mesh that carries it. */
interface SignQuad {
  mesh: THREE.Mesh;
  corners: THREE.Vector3[];
}

/** The building's large signs, which its own label must not cover. */
function findSigns(building: THREE.Object3D): SignQuad[] {
  const found: Array<SignQuad & { area: number }> = [];
  building.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name !== 'signs') return;
    const pos = o.geometry.getAttribute('position');
    // Every sign is one plane of four vertices: top left, top right, bottom left, bottom right.
    for (let i = 0; i + 3 < pos.count; i += 4) {
      const corners = [0, 1, 2, 3].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k));
      const area = corners[0].distanceTo(corners[1]) * corners[0].distanceTo(corners[2]);
      found.push({ mesh: o, corners, area });
    }
  });
  const biggest = Math.max(0, ...found.map((f) => f.area));
  return found.filter((f) => f.area >= biggest * SIGN_MIN_AREA);
}

/** World units the view is high where the tank is. */
function viewHeight(): number {
  const distance = Math.hypot(CAMERA_OFFSET.x, CAMERA_OFFSET.y, CAMERA_OFFSET.z);
  return 2 * distance * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
}

/** Device pixels per world unit where the tank is, for painting labels sharp. */
function labelDensity(renderer: THREE.WebGLRenderer): number {
  const pixels = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
  return THREE.MathUtils.clamp((pixels / viewHeight()) * (1 + LABEL_ACTIVE_BOOST), 48, 160);
}

function labelSize(): number {
  const size = LABEL_BASE_SIZE * (window.innerWidth <= NARROW_VIEW ? NARROW_LABEL_SIZE : 1);
  const titlePx = (TITLE_HEIGHT * (1 + LABEL_ACTIVE_BOOST) * window.innerHeight) / viewHeight();
  return Math.max(size, MIN_TITLE_PX / titlePx);
}

export function createPOIs(
  ctx: GameContext,
  spots: PoiSpot[],
  radio?: RadioSystem,
  canTalk: () => boolean = () => true,
  hudRects: () => readonly DOMRect[] = () => [],
  dust: (x: number, y: number, z: number, spread: number) => void = () => {},
): POISystem {
  const pois: PlacedPOI[] = [];
  const entries: Entry[] = [];
  let time = 0;
  const size = labelSize();
  const density = labelDensity(ctx.renderer);
  const marker = createLotMarker(ctx.scene, ctx.sampleGround);
  let active: Entry | null = null; // the active site, if any
  let marked: Entry | null = null; // the lot the marker is on, until it has faded out
  let markerStrength = 0;

  spots.forEach((spot, index) => {
    // --- Building ---------------------------------------------------------
    const building = createBuilding(spot.site.building, ctx.assets);
    const mesh = building.object;
    // Seat on the lowest of the centre + four probes so no side floats on a
    // slope (pads have skirts below y = 0 to hide the buried edge).
    const probe = building.radius * SEAT_PROBE;
    let seatY = spot.position.y;
    for (const [dx, dz] of [[probe, 0], [-probe, 0], [0, probe], [0, -probe]]) {
      seatY = Math.min(seatY, ctx.sampleGround(spot.position.x + dx, spot.position.z + dz).height);
    }
    mesh.rotation.y = spot.yaw;
    mesh.position.set(spot.position.x, seatY, spot.position.z);
    ctx.scene.add(mesh);

    // Core collider (the solid building, not the generous hit radius).
    const collider: Collider = {
      x: spot.position.x,
      z: spot.position.z,
      radius: building.collider,
      ram(speed, dx, dz) {
        if (speed >= SHAKE_FROM && entry.shakeAge >= SHAKE_S) shake(entry, building.collider, Math.min(1, speed / SHAKE_FULL), dx, dz);
        return null;
      },
    };
    ctx.colliders.push(collider);

    // --- Hovering label ---------------------------------------------------
    const label = createLabel(spot.site.title, spot.site.place?.name, density, size);
    const topY = seatY + building.height;
    const baseY = topY + LABEL_GAP + label.height / 2;
    ctx.scene.add(label.sprite);

    const poi: PlacedPOI = {
      site: spot.site,
      position: spot.position.clone(),
      radius: POI_RADIUS,
      top: topY,
      mesh,
      clues: building.clues,
    };
    pois.push(poi);
    const entry: Entry = {
      poi,
      label,
      call: {
        siteId: spot.site.id,
        about: spot.site.place?.name ?? spot.site.title,
        text: spot.site.radioLine,
      },
      mesh,
      update: building.update,
      signs: findSigns(mesh),
      baseX: spot.position.x,
      baseZ: spot.position.z,
      baseY,
      phase: index * 1.3,
      boost: 0,
      shift: new THREE.Vector2(),
      glide: new THREE.Vector2(),
      float: 1,
      pulseAge: PULSE_S, // idle (no pulse)
      shakeAge: SHAKE_S,
      shakeX: 0,
      shakeZ: 0,
    };
    entries.push(entry);
  });

  function shake(e: Entry, radius: number, strength: number, dx: number, dz: number): void {
    e.shakeAge = 0;
    e.shakeX = dx * strength * SHAKE_REACH;
    e.shakeZ = dz * strength * SHAKE_REACH;
    const { y } = e.mesh.position;
    // Off the wall that was hit, and down from the eaves.
    dust(e.baseX - dx * radius, y + 0.6, e.baseZ - dz * radius, 0.7);
    dust(e.baseX, y + (e.poi.top - y) * 0.45, e.baseZ, radius * 0.8);
  }

  function hitTest(p: THREE.Vector3): PlacedPOI | null {
    let best: PlacedPOI | null = null;
    let bestD2 = Infinity;
    for (const poi of pois) {
      // Gate on altitude: a shell arcing high over the building (within the xz
      // radius but well above its roof) must not trigger a mid-air POI hit (§5.5).
      if (p.y > poi.top) continue;
      const dx = p.x - poi.position.x;
      const dz = p.z - poi.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= poi.radius * poi.radius && d2 < bestD2) {
        bestD2 = d2;
        best = poi;
      }
    }
    return best;
  }

  function pulse(target: PlacedPOI): void {
    for (const e of entries) {
      if (e.poi === target) {
        e.pulseAge = 0;
        break;
      }
    }
  }

  function setVisited(id: string): void {
    const e = entries.find((entry) => entry.poi.site.id === id);
    if (!e) return;
    e.label.setVisited();
    e.call.text = undefined; // the report has said it all
  }

  function nearest(tankPos: THREE.Vector3): Entry | null {
    let best: Entry | null = null;
    let bestDist = ACTIVE_DIST;
    for (const e of entries) {
      const dist =
        Math.hypot(tankPos.x - e.baseX, tankPos.z - e.baseZ) - (e === active ? ACTIVE_HYSTERESIS : 0);
      if (dist < bestDist) {
        bestDist = dist;
        best = e;
      }
    }
    return best;
  }

  const target: ViewRect = { x: 0, y: 0, halfW: 0, halfH: 0 };
  const limits: ViewLimits = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  /** The tank and the active building's signs. */
  const keepClear: Obstacles = { rects: [], count: 0 };
  const hud: Obstacles = { rects: [], count: 0 };
  const add = (to: Obstacles): ViewRect => (to.rects[to.count++] ??= { x: 0, y: 0, halfW: 0, halfH: 0 });
  const v = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const before = new THREE.Vector2();

  /** Writes to e.shift what brings the label from `at` to a free place in the view. */
  function shiftIntoView(e: Entry, at: THREE.Vector3, tankPos: THREE.Vector3): void {
    const { camera } = ctx;
    v.copy(at).applyMatrix4(camera.matrixWorldInverse);
    const depth = -v.z;
    const { x, y } = v;
    target.x = x;
    target.y = y;
    target.halfW = e.label.sprite.scale.x / 2;
    target.halfH = e.label.sprite.scale.y / 2;

    const halfH = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = halfH * camera.aspect;
    const unitsPerPx = (2 * halfH) / window.innerHeight;
    limits.minX = -halfW + VIEW_INSET * unitsPerPx;
    limits.maxX = halfW - VIEW_INSET * unitsPerPx;
    limits.minY = -halfH + VIEW_INSET * unitsPerPx;
    limits.maxY = halfH - VIEW_INSET * unitsPerPx;

    hud.count = 0;
    for (const r of hudRects()) {
      const rect = add(hud);
      rect.x = (r.x + r.width / 2) * unitsPerPx - halfW;
      rect.y = halfH - (r.y + r.height / 2) * unitsPerPx;
      rect.halfW = (r.width / 2) * unitsPerPx;
      rect.halfH = (r.height / 2) * unitsPerPx;
    }

    keepClear.count = 0;
    const tank = add(keepClear);
    v.copy(tankPos).applyMatrix4(camera.matrixWorldInverse);
    tank.x = v.x * (depth / -v.z);
    tank.y = v.y * (depth / -v.z);
    tank.halfW = TANK_HALF_WIDTH;
    tank.halfH = TANK_HALF_HEIGHT;
    for (const sign of e.signs) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const corner of sign.corners) {
        v.copy(corner).applyMatrix4(sign.mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        const toLabelDepth = depth / -v.z;
        minX = Math.min(minX, v.x * toLabelDepth);
        maxX = Math.max(maxX, v.x * toLabelDepth);
        minY = Math.min(minY, v.y * toLabelDepth);
        maxY = Math.max(maxY, v.y * toLabelDepth);
      }
      const rect = add(keepClear);
      rect.x = (minX + maxX) / 2;
      rect.y = (minY + maxY) / 2;
      rect.halfW = (maxX - minX) / 2;
      rect.halfH = (maxY - minY) / 2;
    }
    placeInView(target, limits, hud, keepClear);
    e.shift.set(target.x - x, target.y - y);
  }

  function update(dt: number, tankPos: THREE.Vector3): void {
    time += dt;
    const ease = 1 - Math.exp(-CUE_RATE * dt);
    active = nearest(tankPos);

    // The radio talks about the active site, the one the cue points at.
    radio?.update(dt, active?.call ?? null, canTalk());

    // The marker fades out where it is before it moves to another lot.
    if (active && marked !== active && markerStrength < 0.05) {
      marked = active;
      marker.moveTo(active.baseX, active.baseZ, active.mesh.rotation.y);
    }
    markerStrength += ((active && marked === active ? 1 : 0) - markerStrength) * ease;
    marker.setStrength(markerStrength);

    ctx.camera.updateMatrixWorld();
    right.setFromMatrixColumn(ctx.camera.matrixWorld, 0);
    up.setFromMatrixColumn(ctx.camera.matrixWorld, 1);

    for (const e of entries) {
      // Scale-pulse: half-sine 1 → 1+PULSE_PEAK → 1 across PULSE_S (§5.5).
      if (e.pulseAge < PULSE_S) {
        e.pulseAge = Math.min(PULSE_S, e.pulseAge + dt);
        const factor = 1 + PULSE_PEAK * Math.sin(Math.PI * (e.pulseAge / PULSE_S));
        e.mesh.scale.setScalar(factor);
      }
      if (e.shakeAge < SHAKE_S) {
        e.shakeAge = Math.min(SHAKE_S, e.shakeAge + dt);
        const left = 1 - e.shakeAge / SHAKE_S;
        const sway = Math.sin(e.shakeAge * SHAKE_RATE) * left * left;
        e.mesh.position.x = e.baseX + e.shakeX * sway;
        e.mesh.position.z = e.baseZ + e.shakeZ * sway;
      }
      e.update?.(time);

      e.boost += ((e === active ? 1 : 0) - e.boost) * ease;
      const { sprite, width, height } = e.label;
      const scale = 1 + LABEL_ACTIVE_BOOST * e.boost;
      sprite.scale.set(width * scale, height * scale, 1);
      sprite.material.opacity = LABEL_BASE_OPACITY + (1 - LABEL_BASE_OPACITY) * e.boost;

      sprite.position.set(e.baseX, e.baseY, e.baseZ);
      before.copy(e.shift);
      if (e === active) shiftIntoView(e, sprite.position, tankPos);
      else e.shift.set(0, 0);
      // The shift follows the camera exactly, so a label at the view's edge
      // stays there while driving; only jumps are smoothed.
      if (before.distanceTo(e.shift) > LABEL_JUMP) e.glide.add(before).sub(e.shift);
      e.glide.multiplyScalar(1 - ease);
      sprite.position
        .addScaledVector(right, e.shift.x + e.glide.x)
        .addScaledVector(up, e.shift.y + e.glide.y);
      // A label held at the edge stands still.
      e.float += ((e.shift.lengthSq() === 0 ? 1 : 0) - e.float) * ease;
      sprite.position.x += Math.sin(time * 0.6 + e.phase) * LABEL_SWAY_AMP * e.float;
      sprite.position.y += Math.sin(time * LABEL_BOB_OMEGA + e.phase) * LABEL_BOB_AMP * e.float;
    }
  }

  return { pois, hitTest, pulse, setVisited, update };
}
