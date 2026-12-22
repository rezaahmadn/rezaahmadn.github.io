/**
 * signs.ts — painted text signs for buildings (shop boards, signpost arrows).
 *
 * Every sign in the world is drawn into ONE shared canvas atlas (shelf-packed),
 * so all signs share one texture; a building's signs merge into one mesh, plus
 * one more if some are self-lit. Without a DOM (unit tests) signs are simply skipped.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { matrixOf, type At } from './transform';

export interface SignRequest {
  text: string;
  /** Board size in world units; the board faces local +Z. */
  w: number;
  h: number;
  at: At;
  style?: {
    /** CSS colours. */
    board?: string;
    ink?: string;
    /** Also paint the back (text mirrored back to readable). */
    doubleSided?: boolean;
    /** Self-lit (neon, screens): ignores sun and shadow. */
    lit?: boolean;
    /** Leave out the painted inset frame. */
    frameless?: boolean;
  };
}

const ATLAS_SIZE = 2048;
/** Texels per world unit; a 1-unit-high sign is this many texels tall. */
const TEXELS_PER_UNIT = 110;
/** Sign heights snap to multiples of this so signs of similar size share a shelf. */
const SHELF_STEP = 32;
const MAX_SHELF = 224;
/** Texels kept free around a sign so mipmaps do not bleed into neighbours. */
const GUTTER = 4;
const FONT_STACK =
  '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", "Noto Sans CJK JP", Meiryo, system-ui, sans-serif';

interface Atlas {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  litMaterial: THREE.MeshBasicMaterial;
  shelves: Shelf[];
}

interface Shelf {
  y: number;
  height: number;
  /** Texels already used along the shelf. */
  used: number;
}

let atlas: Atlas | null | undefined;

function getAtlas(): Atlas | null {
  if (atlas !== undefined) return atlas;
  if (typeof document === 'undefined') return (atlas = null);
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const g = canvas.getContext('2d');
  if (!g) return (atlas = null);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 });
  material.name = 'sign-atlas';
  const litMaterial = new THREE.MeshBasicMaterial({ map: texture });
  litMaterial.name = 'sign-atlas-lit';
  return (atlas = { canvas, g, texture, material, litMaterial, shelves: [] });
}

/** Finds room for a w×h rectangle on a shelf of that height, opening one if needed. */
function allocate(a: Atlas, w: number, h: number): { x: number; y: number } | null {
  let shelf = a.shelves.find((s) => s.height === h && s.used + w <= ATLAS_SIZE);
  if (!shelf) {
    const last = a.shelves[a.shelves.length - 1];
    const y = last ? last.y + last.height + GUTTER : 0;
    if (y + h > ATLAS_SIZE) return null;
    shelf = { y, height: h, used: 0 };
    a.shelves.push(shelf);
  }
  const x = shelf.used;
  shelf.used += w + GUTTER;
  return { x, y: shelf.y };
}

interface UvRect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** Paint `req` into the atlas; returns its UV rect, or null if the atlas is full. */
function paint(a: Atlas, req: SignRequest): UvRect | null {
  const h = THREE.MathUtils.clamp(
    Math.round((req.h * TEXELS_PER_UNIT) / SHELF_STEP) * SHELF_STEP,
    SHELF_STEP,
    MAX_SHELF,
  );
  const w = Math.min(ATLAS_SIZE, Math.round(h * (req.w / req.h)));
  const slot = allocate(a, w, h);
  if (!slot) {
    console.warn(`[signs] atlas full; skipping sign "${req.text}"`);
    return null;
  }
  const { x, y } = slot;
  const { g } = a;
  const unit = h / 64;

  g.fillStyle = req.style?.board ?? '#2a2118';
  // Half the gutter too, so a sign's edges blend into its own colour.
  g.fillRect(x - GUTTER / 2, y - GUTTER / 2, w + GUTTER, h + GUTTER);
  if (!req.style?.frameless) {
    g.strokeStyle = 'rgba(255, 240, 210, 0.35)';
    g.lineWidth = 3 * unit;
    g.strokeRect(x + 3 * unit, y + 3 * unit, w - 6 * unit, h - 6 * unit);
  }

  g.fillStyle = req.style?.ink ?? '#f3e6c8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = Math.round(h * 0.66);
  const minSize = Math.round(h * 0.18);
  do {
    g.font = `800 ${size}px ${FONT_STACK}`;
    if (g.measureText(req.text).width <= w - 16 * unit) break;
    size -= 2;
  } while (size > minSize);
  g.fillText(req.text, x + w / 2, y + h / 2 + 2 * unit);
  a.texture.needsUpdate = true;

  // Canvas y grows down; texture v grows up (flipY).
  return {
    u0: x / ATLAS_SIZE,
    u1: (x + w) / ATLAS_SIZE,
    v0: 1 - (y + h) / ATLAS_SIZE,
    v1: 1 - y / ATLAS_SIZE,
  };
}

function quad(req: SignRequest, uv: UvRect, back: boolean): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(req.w, req.h);
  geo.translate(0, req.h / 2, 0);
  const uvs = geo.getAttribute('uv');
  for (let i = 0; i < uvs.count; i++) {
    const u = uvs.getX(i);
    const v = uvs.getY(i);
    const uu = back ? 1 - u : u;
    uvs.setXY(i, uv.u0 + uu * (uv.u1 - uv.u0), uv.v0 + v * (uv.v1 - uv.v0));
  }
  if (back) geo.rotateY(Math.PI);
  // Lift a hair off the board so it never z-fights the geometry behind it.
  geo.translate(0, 0, back ? -0.012 : 0.012);
  geo.applyMatrix4(matrixOf(req.at));
  return geo;
}

/** At most two meshes, painted and self-lit, holding every requested sign. */
export function createSignMeshes(requests: readonly SignRequest[]): THREE.Mesh[] {
  if (requests.length === 0) return [];
  const a = getAtlas();
  if (!a) return [];

  const painted: THREE.BufferGeometry[] = [];
  const lit: THREE.BufferGeometry[] = [];
  for (const req of requests) {
    const uv = paint(a, req);
    if (!uv) continue;
    const target = req.style?.lit ? lit : painted;
    target.push(quad(req, uv, false));
    if (req.style?.doubleSided) target.push(quad(req, uv, true));
  }

  const meshes: THREE.Mesh[] = [];
  for (const [geos, material] of [[painted, a.material], [lit, a.litMaterial]] as const) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.receiveShadow = material === a.material;
    mesh.name = 'signs';
    meshes.push(mesh);
  }
  return meshes;
}
