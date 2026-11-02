/**
 * signs.ts — painted text signs for buildings (shop boards, signpost arrows).
 *
 * Every sign in the world is drawn into ONE shared canvas atlas (shelf-packed),
 * so all signs share one texture and one material; a building's signs merge
 * into a single mesh. Without a DOM (unit tests) signs are simply skipped.
 */

import * as THREE from 'three';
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
  };
}

const ATLAS_W = 1024;
const ATLAS_H = 1024;
const ROW_H = 64; // px per shelf; a sign uses ROW_H × (ROW_H · aspect)
const FONT_STACK =
  '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", "Noto Sans CJK JP", Meiryo, system-ui, sans-serif';

interface Atlas {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  /** Shelf packing: the current row, and how far along it is filled (px). */
  row: number;
  rowX: number;
}

let atlas: Atlas | null | undefined;

function getAtlas(): Atlas | null {
  if (atlas !== undefined) return atlas;
  if (typeof document === 'undefined') return (atlas = null);
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const g = canvas.getContext('2d');
  if (!g) return (atlas = null);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 });
  material.name = 'sign-atlas';
  return (atlas = { canvas, g, texture, material, row: 0, rowX: 0 });
}

/** Paint `req` into the next free shelf slot; returns its UV rect, or null if full. */
function paint(a: Atlas, req: SignRequest): { u0: number; u1: number; v0: number; v1: number } | null {
  const w = Math.min(ATLAS_W, Math.round(ROW_H * (req.w / req.h)));
  if (a.rowX + w > ATLAS_W) {
    a.row++;
    a.rowX = 0;
  }
  if ((a.row + 1) * ROW_H > ATLAS_H) {
    console.warn(`[signs] atlas full; skipping sign "${req.text}"`);
    return null;
  }
  const x = a.rowX;
  const y = a.row * ROW_H;
  a.rowX += w;
  const { g } = a;

  g.fillStyle = req.style?.board ?? '#2a2118';
  g.fillRect(x, y, w, ROW_H);
  // Thin inset border reads as a painted frame.
  g.strokeStyle = 'rgba(255, 240, 210, 0.35)';
  g.lineWidth = 3;
  g.strokeRect(x + 3, y + 3, w - 6, ROW_H - 6);

  g.fillStyle = req.style?.ink ?? '#f3e6c8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 40;
  do {
    g.font = `700 ${size}px ${FONT_STACK}`;
    if (g.measureText(req.text).width <= w - 16 || size <= 12) break;
    size -= 2;
  } while (size > 12);
  g.fillText(req.text, x + w / 2, y + ROW_H / 2 + 2);
  a.texture.needsUpdate = true;

  // Canvas y grows down; texture v grows up (flipY).
  return { u0: x / ATLAS_W, u1: (x + w) / ATLAS_W, v0: 1 - (y + ROW_H) / ATLAS_H, v1: 1 - y / ATLAS_H };
}

function quad(
  req: SignRequest,
  uv: { u0: number; u1: number; v0: number; v1: number },
  back: boolean,
): THREE.BufferGeometry {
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

/** One mesh holding every requested sign (null without a DOM or with no signs). */
export function createSignMesh(requests: readonly SignRequest[]): THREE.Mesh | null {
  if (requests.length === 0) return null;
  const a = getAtlas();
  if (!a) return null;

  const geos: THREE.BufferGeometry[] = [];
  for (const req of requests) {
    const uv = paint(a, req);
    if (!uv) continue;
    geos.push(quad(req, uv, false));
    if (req.style?.doubleSided) geos.push(quad(req, uv, true));
  }
  if (geos.length === 0) return null;

  // PlaneGeometry is indexed; merge them as such.
  let indexOffset = 0;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvsOut: number[] = [];
  const indices: number[] = [];
  for (const g of geos) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const t = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      uvsOut.push(t.getX(i), t.getY(i));
    }
    const idx = g.getIndex();
    if (idx) for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + indexOffset);
    indexOffset += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvsOut, 2));
  merged.setIndex(indices);
  merged.computeBoundingSphere();

  const mesh = new THREE.Mesh(merged, a.material);
  mesh.receiveShadow = true;
  mesh.name = 'signs';
  return mesh;
}
