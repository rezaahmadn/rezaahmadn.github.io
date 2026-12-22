/**
 * devflags.ts — URL flags for development and screenshots. None of them do
 * anything unless their parameter is in the URL, so normal play is unaffected.
 *
 *   ?spawn=x,z          drop the tank at a world position
 *   ?showcase=1         pull the camera back (SHOWCASE_ZOOM) for a wide view,
 *                       skip the intro bubble and radio, and expose the site
 *                       positions on window.__sites
 *   ?showcase=<site-id> same, but at normal zoom with the tank parked in front
 *                       of that site (e.g. ?showcase=ai-workshop)
 *
 * index.html knows these names too: it sends such an address on to game.html.
 *
 * With ?showcase, window.__perf() reports what the current view costs to draw.
 */

import type * as THREE from 'three';

/** Camera distance multiplier for the wide showcase view. */
export const SHOWCASE_ZOOM = 1.9;

export interface ShowcaseFlag {
  zoom: number;
  /** Site id to park beside, if any. */
  focus?: string;
}

export function readShowcase(search: string): ShowcaseFlag | null {
  const raw = new URLSearchParams(search).get('showcase');
  if (raw === null || raw.trim() === '' || raw === '0') return null;
  if (raw === '1') return { zoom: SHOWCASE_ZOOM };
  return { zoom: 1, focus: raw.trim() };
}

export function readSpawn(search: string): { x: number; z: number } | null {
  const raw = new URLSearchParams(search).get('spawn');
  if (!raw) return null;
  const [x, z] = raw.split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
}

export interface FrameCost {
  /** Milliseconds per frame with the GPU queue drained, so a frame-rate cap does not hide it. */
  ms: number;
  calls: number;
  triangles: number;
}

export function measureFrames(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  frames = 60,
): FrameCost {
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  // gl.finish() is not reliable in browsers; reading a pixel back is.
  const drain = (): void => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  renderer.render(scene, camera);
  drain();
  const start = performance.now();
  for (let i = 0; i < frames; i++) renderer.render(scene, camera);
  drain();
  const { calls, triangles } = renderer.info.render;
  return { ms: (performance.now() - start) / frames, calls, triangles };
}
