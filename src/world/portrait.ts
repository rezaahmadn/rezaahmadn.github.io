/**
 * portrait.ts — a picture of one site's building for its card (PRD §7.2).
 *
 * shoot(poi) copies the building (sharing its geometry and materials) onto a
 * small round base in a scene of its own, and draws it with the game's renderer
 * into an off-screen target, so the canvas on screen never changes. The view is
 * three-quarter from the front in clear daylight, no fog, and everything around
 * the building is transparent: the card paints the sky behind it. It returns at
 * once with where each clue's number goes; the pixels follow a few milliseconds
 * later, because waiting for the GPU would drop a frame.
 */

import * as THREE from 'three';
import type { PictureFrame, PicturePoint, PlacedPOI, PortraitStudio } from '../types';
import { BAKED_MATERIAL } from '../util/bake';

/** Picture pixels per CSS pixel, for high-density screens, up to this many in all. */
const DENSITY = 2;
const MAX_PIXELS = 1_200_000;
const SAMPLES = 4;
const SHADOW_MAP_SIZE = 1024;

/** The camera turns this far from the front toward the side with more clues. */
const VIEW_TURN = THREE.MathUtils.degToRad(27);
const VIEW_PITCH = THREE.MathUtils.degToRad(24);
/** Any distance works for an orthographic camera, as long as nothing is behind it. */
const VIEW_DISTANCE = 60;
/** Free space around the building, as fractions of the picture. */
const MARGIN = { side: 0.04, top: 0.1, bottom: 0.07 };

/**
 * The card's name sign hangs at the lower left. A picture wider than this has
 * room beside the building: this share of the free width moves from right to left.
 */
const WIDE_ASPECT = 1.3;
const WIDE_SHIFT = 0.14;

const BASE_DEPTH = 1;
const BASE_LIP = 0.3;
/** Least distance between two numbers, and from a number to the picture's edge, in its own edges. */
const PIN_GAP = 1.25;
const PIN_INSET = 0.75;

export interface Extent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The smallest window of `aspect` that holds `e` and the margins, centred on it. */
export function fitWindow(e: Extent, aspect: number, margin = MARGIN): Extent {
  const w = (e.maxX - e.minX) / (1 - 2 * margin.side);
  const h = (e.maxY - e.minY) / (1 - margin.top - margin.bottom);
  const width = Math.max(w, h * aspect);
  const height = width / aspect;
  const cx = (e.minX + e.maxX) / 2;
  // Spare height is shared out in the same proportion as the margins.
  const spare = height - (e.maxY - e.minY);
  const minY = e.minY - spare * (margin.bottom / (margin.top + margin.bottom));
  return { minX: cx - width / 2, maxX: cx + width / 2, minY, maxY: minY + height };
}

/** Keeps the numbers inside the picture and off each other. */
export function spreadPins(points: readonly PicturePoint[], frame: PictureFrame): PicturePoint[] {
  const { width, height } = frame;
  const inset = frame.number * PIN_INSET;
  const gap = frame.number * PIN_GAP;
  const out = points.map((p) => ({ x: p.x * width, y: p.y * height }));
  for (let pass = 0; pass < 12; pass++) {
    for (const p of out) {
      p.x = THREE.MathUtils.clamp(p.x, inset, width - inset);
      p.y = THREE.MathUtils.clamp(p.y, inset, height - inset);
    }
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const b = out[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= gap - 1e-3) continue;
        const push = (gap - d) / 2;
        // Two clues on one spot part sideways.
        const ux = d > 1e-3 ? dx / d : 1;
        const uy = d > 1e-3 ? dy / d : 0;
        a.x -= ux * push;
        b.x += ux * push;
        a.y -= uy * push;
        b.y += uy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out.map((p) => ({ x: p.x / width, y: p.y / height }));
}

/** Bounds of every vertex under `root` on the view's axes, and its xz reach. */
function measure(root: THREE.Object3D, right: THREE.Vector3, up: THREE.Vector3): Extent & { reach: number } {
  const e = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, reach: 0 };
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const x = v.dot(right);
      const y = v.dot(up);
      if (x < e.minX) e.minX = x;
      if (x > e.maxX) e.maxX = x;
      if (y < e.minY) e.minY = y;
      if (y > e.maxY) e.maxY = y;
      e.reach = Math.max(e.reach, v.x * v.x + v.z * v.z);
    }
  });
  e.reach = Math.sqrt(e.reach);
  return e;
}

/** A round slab of ground, unit radius, top at y = 0. */
function createBase(): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(1, 0.97, BASE_DEPTH, 32).toNonIndexed();
  geo.translate(0, -BASE_DEPTH / 2, 0);
  geo.computeVertexNormals();
  const grass = new THREE.Color(0x7cbd4e);
  const earth = new THREE.Color(0x7a5f45);
  const normal = geo.getAttribute('normal');
  const colors = new Float32Array(normal.count * 3);
  for (let i = 0; i < normal.count; i++) (normal.getY(i) > 0.9 ? grass : earth).toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, BAKED_MATERIAL);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * GL pixels as an ImageData: rows top-down instead of bottom-up, and the colour
 * of half-covered edge pixels no longer multiplied by their alpha.
 */
function toImage(pixels: Uint8Array, width: number, height: number): ImageData {
  const image = new ImageData(width, height);
  const { data } = image;
  const row = width * 4;
  for (let y = 0; y < height; y++) data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  for (let i = 3; i < data.length; i += 4) {
    const alpha = data[i];
    if (alpha === 0 || alpha === 255) continue;
    // The blend happened in linear light, the values here are sRGB.
    const gain = (255 / alpha) ** (1 / 2.2);
    data[i - 3] *= gain;
    data[i - 2] *= gain;
    data[i - 1] *= gain;
  }
  return image;
}

export function createPortraitStudio(renderer: THREE.WebGLRenderer): PortraitStudio {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xd3e6ff, 0x9a9a6c, 1.7));
  const key = new THREE.DirectionalLight(0xfff0d2, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const base = createBase();
  scene.add(base);

  const camera = new THREE.OrthographicCamera();
  camera.near = 1;
  camera.far = VIEW_DISTANCE * 2;
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();

  // An sRGB target: the hardware encodes on write, so the pixels read back are
  // ready for a 2D canvas.
  const createTarget = (w: number, h: number): THREE.WebGLRenderTarget =>
    new THREE.WebGLRenderTarget(w, h, { samples: SAMPLES, colorSpace: THREE.SRGBColorSpace });

  /** Sets the scene up around `poi` and returns the copy of its building. */
  function pose(poi: PlacedPOI, aspect: number): THREE.Object3D {
    const building = poi.mesh.clone();
    building.position.set(0, 0, 0);
    building.rotation.set(0, 0, 0);
    building.scale.setScalar(1);
    building.updateMatrixWorld(true);
    scene.add(building);

    const side = poi.clues.reduce((sum, c) => sum + c.x, 0) < 0 ? -1 : 1;
    camera.position.setFromSphericalCoords(VIEW_DISTANCE, Math.PI / 2 - VIEW_PITCH, side * VIEW_TURN);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);

    const e = measure(building, right, up);
    const radius = e.reach + BASE_LIP;
    base.scale.set(radius, 1, radius);
    e.minX = Math.min(e.minX, -radius);
    e.maxX = Math.max(e.maxX, radius);
    e.minY = Math.min(e.minY, -radius * Math.sin(VIEW_PITCH) - BASE_DEPTH * Math.cos(VIEW_PITCH));
    e.maxY = Math.max(e.maxY, radius * Math.sin(VIEW_PITCH));
    const view = fitWindow(e, aspect);
    const free = view.maxX - view.minX - (e.maxX - e.minX);
    const shift = aspect > WIDE_ASPECT ? free * WIDE_SHIFT : 0;
    camera.left = view.minX - shift;
    camera.right = view.maxX - shift;
    camera.bottom = view.minY;
    camera.top = view.maxY;
    camera.updateProjectionMatrix();

    // From the other side of the front, so the front is lit and the side is not.
    key.position.setFromSphericalCoords(VIEW_DISTANCE, THREE.MathUtils.degToRad(48), -side * 0.6);
    const shadow = key.shadow.camera;
    const half = Math.max(radius, poi.top - poi.mesh.position.y);
    shadow.left = shadow.bottom = -half;
    shadow.right = shadow.top = half;
    shadow.near = 1;
    shadow.far = VIEW_DISTANCE * 2;
    shadow.updateProjectionMatrix();
    return building;
  }

  /** Draws the scene into `target` and leaves the renderer as it was. */
  function draw(target: THREE.WebGLRenderTarget): void {
    const previous = renderer.getRenderTarget();
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    const clearAlpha = renderer.getClearAlpha();
    renderer.shadowMap.autoUpdate = true;
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setClearAlpha(clearAlpha);
    renderer.setRenderTarget(previous);
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.shadowMap.needsUpdate = needsUpdate;
  }

  function shoot(poi: PlacedPOI, frame: PictureFrame): { pins: PicturePoint[]; image: Promise<ImageData> } {
    const density = Math.min(DENSITY, Math.sqrt(MAX_PIXELS / (frame.width * frame.height)));
    const width = Math.round(frame.width * density);
    const height = Math.round(frame.height * density);
    const building = pose(poi, frame.width / frame.height);
    const target = createTarget(width, height);
    draw(target);
    scene.remove(building);

    const ndc = new THREE.Vector3();
    const pins = poi.clues.map((c) => {
      ndc.copy(c).project(camera);
      return { x: ndc.x / 2 + 0.5, y: 0.5 - ndc.y / 2 };
    });
    const pixels = new Uint8Array(width * height * 4);
    const image = renderer
      .readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels)
      .then(() => toImage(pixels, width, height))
      .finally(() => target.dispose());
    return { pins: spreadPins(pins, frame), image };
  }

  function warmUp(pois: readonly PlacedPOI[]): void {
    const target = createTarget(8, 8);
    for (const poi of pois) {
      const building = pose(poi, 1);
      draw(target);
      scene.remove(building);
    }
    target.dispose();
  }

  return { shoot, warmUp };
}
