/**
 * portrait.ts — a picture of one site's building for its card (PRD §7.2).
 *
 * shoot(poi) copies the building (sharing its geometry and materials) onto a
 * small round base in a scene of its own, and draws it with the game's renderer
 * into an off-screen target, so the canvas on screen never changes. The view is
 * three-quarter from the front with the light of a warm afternoon and no fog.
 * It returns at once with where each clue lands in the picture; the pixels
 * follow a few milliseconds later, because waiting for the GPU would drop a
 * frame.
 */

import * as THREE from 'three';
import type { PicturePoint, PlacedPOI, PortraitStudio } from '../types';
import { BAKED_MATERIAL } from '../util/bake';

/** Twice the widest the card shows it, for high-density screens. */
const WIDTH = 960;
const HEIGHT = 640;
const SAMPLES = 4;
const SHADOW_MAP_SIZE = 1024;

/** The camera turns this far from the front toward the side with more clues. */
const VIEW_TURN = THREE.MathUtils.degToRad(27);
const VIEW_PITCH = THREE.MathUtils.degToRad(24);
/** Any distance works for an orthographic camera, as long as nothing is behind it. */
const VIEW_DISTANCE = 60;
/** Free space around the building, as fractions of the picture. */
const MARGIN = { side: 0.05, top: 0.13, bottom: 0.04 };

const BASE_DEPTH = 1;
const BASE_LIP = 0.3;
/** Pins closer than this (fraction of the picture width) are pushed apart. */
const PIN_GAP = 0.085;
/** A pin's number hangs above its point; keep both inside the picture. */
const PIN_BOUNDS = { minX: 0.05, maxX: 0.95, minY: 0.13, maxY: 0.97 };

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

/** Keeps pins inside the picture and their numbers from covering each other. */
export function spreadPins(points: readonly PicturePoint[], aspect: number): PicturePoint[] {
  const out = points.map((p) => ({ ...p }));
  for (let pass = 0; pass < 12; pass++) {
    for (const p of out) {
      p.x = THREE.MathUtils.clamp(p.x, PIN_BOUNDS.minX, PIN_BOUNDS.maxX);
      p.y = THREE.MathUtils.clamp(p.y, PIN_BOUNDS.minY, PIN_BOUNDS.maxY);
    }
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const b = out[j];
        const dx = b.x - a.x;
        const dy = (b.y - a.y) / aspect;
        const d = Math.hypot(dx, dy);
        if (d >= PIN_GAP - 1e-6) continue;
        const push = (PIN_GAP - d) / 2;
        // Two clues on one spot part sideways.
        const ux = d > 1e-6 ? dx / d : 1;
        const uy = d > 1e-6 ? dy / d : 0;
        a.x -= ux * push;
        b.x += ux * push;
        a.y -= uy * push * aspect;
        b.y += uy * push * aspect;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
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

/** Evening haze: cool above, warm where the ground would be. */
function createBackdrop(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    const fade = g.createLinearGradient(0, 0, 0, canvas.height);
    fade.addColorStop(0, '#3d5170');
    fade.addColorStop(0.55, '#7d8796');
    fade.addColorStop(1, '#b99a7c');
    g.fillStyle = fade;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A round slab of ground, unit radius, top at y = 0. */
function createBase(): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(1, 0.97, BASE_DEPTH, 32).toNonIndexed();
  geo.translate(0, -BASE_DEPTH / 2, 0);
  geo.computeVertexNormals();
  const grass = new THREE.Color(0x8b9a62);
  const earth = new THREE.Color(0x7a5f45);
  const normal = geo.getAttribute('normal');
  const colors = new Float32Array(normal.count * 3);
  for (let i = 0; i < normal.count; i++) (normal.getY(i) > 0.9 ? grass : earth).toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, BAKED_MATERIAL);
  mesh.receiveShadow = true;
  return mesh;
}

/** Row order of GL pixels is bottom-up, of an ImageData top-down. */
function toImage(pixels: Uint8Array): ImageData {
  const image = new ImageData(WIDTH, HEIGHT);
  const row = WIDTH * 4;
  for (let y = 0; y < HEIGHT; y++) {
    image.data.set(pixels.subarray((HEIGHT - 1 - y) * row, (HEIGHT - y) * row), y * row);
  }
  return image;
}

export function createPortraitStudio(renderer: THREE.WebGLRenderer): PortraitStudio {
  const scene = new THREE.Scene();
  scene.background = createBackdrop();
  scene.add(new THREE.HemisphereLight(0xb9cbee, 0x8a7358, 1.5));
  const key = new THREE.DirectionalLight(0xffdfb4, 2.6);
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
  function pose(poi: PlacedPOI): THREE.Object3D {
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
    const view = fitWindow(e, WIDTH / HEIGHT);
    camera.left = view.minX;
    camera.right = view.maxX;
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
    renderer.shadowMap.autoUpdate = true;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(previous);
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.shadowMap.needsUpdate = needsUpdate;
  }

  function shoot(poi: PlacedPOI): { pins: PicturePoint[]; image: Promise<ImageData> } {
    const building = pose(poi);
    const target = createTarget(WIDTH, HEIGHT);
    draw(target);
    scene.remove(building);

    const ndc = new THREE.Vector3();
    const pins = poi.clues.map((c) => {
      ndc.copy(c).project(camera);
      return { x: ndc.x / 2 + 0.5, y: 0.5 - ndc.y / 2 };
    });
    const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
    const image = renderer
      .readRenderTargetPixelsAsync(target, 0, 0, WIDTH, HEIGHT, pixels)
      .then(() => toImage(pixels))
      .finally(() => target.dispose());
    return { pins: spreadPins(pins, WIDTH / HEIGHT), image };
  }

  function warmUp(pois: readonly PlacedPOI[]): void {
    const target = createTarget(8, 8);
    for (const poi of pois) {
      const building = pose(poi);
      draw(target);
      scene.remove(building);
    }
    target.dispose();
  }

  return { width: WIDTH, height: HEIGHT, shoot, warmUp };
}
