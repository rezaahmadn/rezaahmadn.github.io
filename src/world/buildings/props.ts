/**
 * props.ts — small reusable pieces for building lots: pads, crates, barrels,
 * lamps, fences, benches, planters, flags, antennas. Each one just adds
 * primitives to a kit, so props merge into their building's single mesh.
 */

import * as THREE from 'three';
import type { At, Kit, Shapes } from './kit';
import { GLOW, P } from './palette';

const TAU = Math.PI * 2;

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

/** A square beam of thickness `t` from point a to point b (braces, legs, struts). */
export function beam(
  k: Shapes,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
  color: THREE.Color,
): void {
  _dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _dir.length();
  if (len < 1e-6) return;
  _q.setFromUnitVectors(_up, _dir.divideScalar(len));
  _e.setFromQuaternion(_q, 'YXZ');
  k.box(t, len, t, color, { x: a[0], y: a[1], z: a[2], rx: _e.x, ry: _e.y, rz: _e.z });
}

/** Rotate a local (x, z) offset by `ry` and add the origin — for prop groups. */
export function place(at: At, dx: number, dz: number, dy = 0): At {
  const ry = at.ry ?? 0;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return {
    ...at,
    x: (at.x ?? 0) + dx * c + dz * s,
    y: (at.y ?? 0) + dy,
    z: (at.z ?? 0) - dx * s + dz * c,
  };
}

/**
 * Octagonal lot pad whose skirt reaches below ground (hides gaps on slopes),
 * with a darker rim band. Top surface at y = `top`.
 */
export function octPad(k: Kit, r: number, color: THREE.Color, top = 0.18, rim = P.concreteDark): void {
  const skirt = 1.2;
  k.cyl(r, r * 1.03, skirt + top - 0.06, 8, rim, { y: -skirt, ry: TAU / 16 });
  k.cyl(r - 0.18, r - 0.1, 0.08, 8, color, { y: top - 0.08, ry: TAU / 16 });
}

/** Rectangular lot pad (bevelled), top at y = `top`, skirt below ground. */
export function rectPad(k: Kit, w: number, d: number, color: THREE.Color, top = 0.18, rim = P.concreteDark): void {
  const skirt = 1.2;
  k.bevelBox(w, skirt + top - 0.06, d, 0.12, rim, { y: -skirt });
  k.box(w - 0.3, 0.08, d - 0.3, color, { y: top - 0.08 });
}

export function crate(k: Kit, at: At, size = 0.8, color: THREE.Color = P.wood): void {
  k.bevelBox(size, size, size, size * 0.08, k.vary(color, 0.1), at);
  // Plank bands on two faces.
  k.box(size * 1.02, size * 0.12, size * 1.02, P.woodDark, { ...at, y: (at.y ?? 0) + size * 0.44 });
}

export function crateStack(k: Kit, at: At, size = 0.8): void {
  crate(k, place(at, -size * 0.55, 0), size);
  crate(k, place({ ...at, ry: (at.ry ?? 0) + 0.3 }, size * 0.55, 0.05), size);
  crate(k, place({ ...at, ry: (at.ry ?? 0) - 0.2 }, 0, 0, size), size);
}

export function barrel(k: Kit, at: At, color: THREE.Color = P.steel): void {
  k.cyl(0.32, 0.32, 0.9, 8, k.vary(color, 0.1), at);
  k.cyl(0.34, 0.34, 0.07, 8, P.darkMetal, { ...at, y: (at.y ?? 0) + 0.2 });
  k.cyl(0.34, 0.34, 0.07, 8, P.darkMetal, { ...at, y: (at.y ?? 0) + 0.65 });
}

/** Street lamp: pole + arm + glowing head. */
export function lampPost(k: Kit, at: At, h = 2.6): void {
  k.cyl(0.07, 0.09, h, 6, P.gunmetal, at);
  k.cyl(0.16, 0.2, 0.12, 6, P.gunmetal, at);
  const head = place(at, 0.3, 0, h - 0.05);
  k.box(0.62, 0.06, 0.08, P.gunmetal, place(at, 0.15, 0, h - 0.05));
  k.cyl(0.08, 0.2, 0.16, 6, P.darkMetal, head);
  k.lit.cyl(0.18, 0.18, 0.05, 6, GLOW.lamp, { ...head, y: (head.y ?? 0) - 0.04 });
}

/** A run of fence from (x0,z0) to (x1,z1) in the kit's frame. */
export function fence(
  k: Kit,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  color: THREE.Color = P.wood,
  h = 0.75,
): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ry = Math.atan2(-(z1 - z0), x1 - x0);
  const posts = Math.max(2, Math.round(len / 1.1) + 1);
  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1);
    k.box(0.12, h, 0.12, P.woodDark, { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, ry });
  }
  const mid = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, ry };
  k.box(len, 0.08, 0.05, color, { ...mid, y: h * 0.45 });
  k.box(len, 0.08, 0.05, color, { ...mid, y: h * 0.85 });
}

export function bench(k: Kit, at: At, color: THREE.Color = P.wood): void {
  k.box(1.3, 0.08, 0.4, color, place(at, 0, 0, 0.4));
  k.box(1.3, 0.3, 0.06, color, place(at, 0, -0.2, 0.48));
  k.box(0.08, 0.4, 0.36, P.gunmetal, place(at, -0.55, 0));
  k.box(0.08, 0.4, 0.36, P.gunmetal, place(at, 0.55, 0));
}

/** Square planter with a low bush. */
export function planter(k: Kit, at: At, size = 0.9): void {
  k.bevelBox(size, 0.45, size, 0.05, P.concreteMid, at);
  k.box(size * 0.86, 0.04, size * 0.86, P.dirt, place(at, 0, 0, 0.42));
  k.ball(size * 0.42, k.vary(P.leafBright, 0.12), place(at, 0, 0, 0.72));
  k.ball(size * 0.3, k.vary(P.leaf, 0.12), place(at, size * 0.18, -size * 0.12, 0.86));
}

/** Low-poly round tree (canopy of two balls) — shrubbery for lots. */
export function smallTree(k: Kit, at: At, canopy: THREE.Color = P.leafBright, h = 1.4): void {
  k.cyl(0.08, 0.12, h, 5, P.woodDark, at);
  k.ball(0.7, k.vary(canopy, 0.1), place(at, 0, 0, h + 0.3), 0);
  k.ball(0.5, k.vary(canopy, 0.15), place(at, 0.35, 0.2, h + 0.05), 0);
}

/**
 * Flag pole with a flag on its own pivot (returned) so it can sway. Plain
 * colour fields only — no emblems.
 */
export function flagPole(k: Kit, at: At, h: number, flag: THREE.Color, stripe?: THREE.Color): Kit {
  k.cyl(0.05, 0.07, h, 6, P.steelLight, at);
  k.ball(0.09, P.gold, place(at, 0, 0, h + 0.05));
  const pivot = k.part(place(at, 0, 0, h - 0.75));
  pivot.box(1.1, 0.65, 0.03, flag, { x: 0.58 });
  if (stripe) pivot.box(1.1, 0.14, 0.04, stripe, { x: 0.58, y: 0.25 });
  return pivot;
}

/** Thin lattice-ish antenna mast with crossbars and a beacon on top. */
export function antenna(k: Kit, at: At, h: number, beacon = true): void {
  k.cyl(0.04, 0.07, h, 5, P.steelLight, at);
  for (let y = h * 0.35; y < h - 0.2; y += h * 0.22) {
    k.box(0.5, 0.04, 0.04, P.steelLight, place(at, 0, 0, y));
  }
  if (beacon) k.lit.ball(0.09, GLOW.beacon, place(at, 0, 0, h + 0.05));
}

/** Window strip: `n` glowing panes along local X on a facade facing +Z. */
export function windows(
  k: Kit,
  at: At,
  n: number,
  pane: { w: number; h: number; gap: number },
  glow: THREE.Color = GLOW.window,
  frame: THREE.Color = P.woodDark,
): void {
  const total = n * pane.w + (n - 1) * pane.gap;
  for (let i = 0; i < n; i++) {
    const dx = -total / 2 + pane.w / 2 + i * (pane.w + pane.gap);
    k.box(pane.w + 0.12, pane.h + 0.12, 0.06, frame, place(at, dx, 0));
    k.lit.box(pane.w, pane.h, 0.04, glow, place(at, dx, 0.03, 0.06));
  }
}

/** A ring of sandbags (stacked boxes) of radius r spanning [a0, a1] radians. */
export function sandbags(k: Kit, at: At, r: number, a0: number, a1: number, rows = 2): void {
  const per = Math.max(3, Math.round(((a1 - a0) * r) / 0.55));
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < per; i++) {
      const a = a0 + ((a1 - a0) * (i + (row % 2) * 0.5)) / per;
      if (a > a1) continue;
      k.bevelBox(0.58, 0.26, 0.34, 0.08, k.vary(P.khaki, 0.08), {
        x: (at.x ?? 0) + Math.cos(a) * r,
        y: (at.y ?? 0) + row * 0.24,
        z: (at.z ?? 0) - Math.sin(a) * r,
        ry: a + Math.PI / 2,
      });
    }
  }
}

/** Flat painted stripe on the ground (apron markings, paths). */
export function stripe(k: Shapes, w: number, d: number, color: THREE.Color, at: At): void {
  k.box(w, 0.02, d, color, at);
}
