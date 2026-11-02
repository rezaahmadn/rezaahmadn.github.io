/**
 * kit.ts — a tiny procedural modelling kit for low-poly buildings.
 *
 * Builders call primitives (box, bevelled box, cylinder, extruded prism, ball)
 * with a palette colour and a placement. Nothing is drawn per primitive: at the
 * end, buildKit() merges every solid primitive into ONE flat-shaded,
 * vertex-coloured mesh (sharing util/bake's material with the baked GLBs) and
 * every glowing one (windows, lamps, screens) into one unlit mesh. A building
 * therefore costs ~2 draw calls, plus one per animated part and one for any
 * text signs, however detailed it is.
 *
 * Conventions: units are world units (the tank is 4.5 long); +Y is up and
 * y = 0 is the ground at the building's centre. Boxes and cylinders are placed
 * by the centre of their BASE, so stacking is just adding heights.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAKED_MATERIAL } from '../../util/bake';
import { makeRng } from '../../util/rng';
import { createSignMesh, type SignRequest } from './signs';
import { matrixOf, type At } from './transform';

export type { At } from './transform';

/** Unlit, vertex-coloured: lit windows, lamps, screens and neon. */
export const GLOW_MATERIAL = new THREE.MeshBasicMaterial({ vertexColors: true });
GLOW_MATERIAL.name = 'building-glow';

export interface Shapes {
  /** Axis-aligned box w×h×d, base centred at `at`. */
  box(w: number, h: number, d: number, color: THREE.Color, at?: At): void;
  /** Box with chamfered edges (one bevel segment) — reads as trim/stonework. */
  bevelBox(w: number, h: number, d: number, bevel: number, color: THREE.Color, at?: At): void;
  /** Cylinder/cone/frustum, base centred at `at`. rTop 0 → cone. */
  cyl(rTop: number, rBottom: number, h: number, segments: number, color: THREE.Color, at?: At): void;
  /** 2D outline in the XY plane (y up), extruded `depth` along Z, centred on z. */
  prism(points: ReadonlyArray<readonly [number, number]>, depth: number, color: THREE.Color, at?: At): void;
  /** Low-poly ball (icosahedron), CENTRED at `at`. */
  ball(r: number, color: THREE.Color, at?: At, detail?: number): void;
  /** Rectangular frustum: w0×d0 base tapering to w1×d1 at height h (hip roofs). */
  frustum(w0: number, d0: number, w1: number, d1: number, h: number, color: THREE.Color, at?: At): void;
}

export interface Kit extends Shapes {
  /** The same primitives, but unlit/glowing (windows, lamps, screens). */
  readonly lit: Shapes;
  /** Pivot this kit's geometry is built into (animate parts through it). */
  readonly node: THREE.Group;
  /** A child kit on its own pivot at `at`, for animated parts. */
  part(at?: At): Kit;
  /** Static sub-frame: primitives placed relative to `at`, merged as usual. */
  frame(at: At): Shapes & { lit: Shapes };
  /** A text sign: a w×h board facing +Z (local), base centred at `at`. */
  sign(text: string, w: number, h: number, at?: At, style?: SignRequest['style']): void;
  /** `color` with a small deterministic brightness jitter (material variation). */
  vary(color: THREE.Color, amount?: number): THREE.Color;
}

export interface BuiltKit {
  object: THREE.Group;
  /** Highest point of any geometry (local y). */
  height: number;
  /** Largest xz distance from the origin of any geometry — the lot radius. */
  radius: number;
}

interface KitState {
  node: THREE.Group;
  solid: THREE.BufferGeometry[];
  glow: THREE.BufferGeometry[];
  signs: SignRequest[];
  parts: KitState[];
}

// --- Geometry helpers --------------------------------------------------------

/** Normalise a primitive: non-indexed, flat normals, coloured, placed. */
function prepare(geo: THREE.BufferGeometry, color: THREE.Color, at?: At): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position') g.deleteAttribute(name);
  }
  g.clearGroups();
  g.applyMatrix4(matrixOf(at));
  g.computeVertexNormals(); // non-indexed ⇒ per-face (flat) normals
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function boxGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
}

function bevelBoxGeo(w: number, h: number, d: number, bevel: number): THREE.BufferGeometry {
  const b = Math.min(bevel, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const hw = w / 2 - b;
  const hd = d / 2 - b;
  const shape = new THREE.Shape([
    new THREE.Vector2(-hw, -hd),
    new THREE.Vector2(hw, -hd),
    new THREE.Vector2(hw, hd),
    new THREE.Vector2(-hw, hd),
  ]);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - 2 * b,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 1,
  });
  // Extrusion runs along +Z from −b; stand it up (Z → Y) and sit it on y = 0.
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, b, 0);
  return geo;
}

function cylGeo(rTop: number, rBottom: number, h: number, segments: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1, false).translate(0, h / 2, 0);
}

function frustumGeo(w0: number, d0: number, w1: number, d1: number, h: number): THREE.BufferGeometry {
  const a = w0 / 2;
  const b = d0 / 2;
  const c = w1 / 2;
  const d = d1 / 2;
  const B = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]];
  const T = [[-c, h, -d], [c, h, -d], [c, h, d], [-c, h, d]];
  // Outward-wound triangles (CCW seen from outside).
  const tris = [
    T[0], T[3], T[2], T[0], T[2], T[1], // top
    B[0], B[1], B[2], B[0], B[2], B[3], // bottom
    B[3], B[2], T[2], B[3], T[2], T[3], // +z
    B[1], B[0], T[0], B[1], T[0], T[1], // −z
    B[2], B[1], T[1], B[2], T[1], T[2], // +x
    B[0], B[3], T[3], B[0], T[3], T[0], // −x
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  return geo;
}

function prismGeo(points: ReadonlyArray<readonly [number, number]>, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  return geo.translate(0, 0, -depth / 2);
}

// --- Kit -----------------------------------------------------------------------

function makeShapes(push: (g: THREE.BufferGeometry) => void): Shapes {
  return {
    box: (w, h, d, color, at) => push(prepare(boxGeo(w, h, d), color, at)),
    bevelBox: (w, h, d, bevel, color, at) => push(prepare(bevelBoxGeo(w, h, d, bevel), color, at)),
    cyl: (rTop, rBottom, h, segments, color, at) =>
      push(prepare(cylGeo(rTop, rBottom, h, segments), color, at)),
    prism: (points, depth, color, at) => push(prepare(prismGeo(points, depth), color, at)),
    ball: (r, color, at, detail = 0) =>
      push(prepare(new THREE.IcosahedronGeometry(r, detail), color, at)),
    frustum: (w0, d0, w1, d1, h, color, at) => push(prepare(frustumGeo(w0, d0, w1, d1, h), color, at)),
  };
}

function makeKit(state: KitState, rng: () => number): Kit {
  const solid = makeShapes((g) => state.solid.push(g));
  const lit = makeShapes((g) => state.glow.push(g));
  return {
    ...solid,
    lit,
    node: state.node,
    frame(at: At) {
      const m = matrixOf(at);
      return {
        ...makeShapes((g) => state.solid.push(g.applyMatrix4(m))),
        lit: makeShapes((g) => state.glow.push(g.applyMatrix4(m))),
      };
    },
    part(at?: At): Kit {
      const node = new THREE.Group();
      matrixOf(at).decompose(node.position, node.quaternion, node.scale);
      state.node.add(node);
      const child: KitState = { node, solid: [], glow: [], signs: [], parts: [] };
      state.parts.push(child);
      return makeKit(child, rng);
    },
    sign(text, w, h, at, style) {
      state.signs.push({ text, w, h, at: at ?? {}, style });
    },
    vary(color, amount = 0.06) {
      return color.clone().multiplyScalar(1 + (rng() * 2 - 1) * amount);
    },
  };
}

const states = new WeakMap<Kit, KitState>();

/** Start a new building. `seed` makes vary() jitter repeatable per building. */
export function createKit(seed = 1): Kit {
  const state: KitState = { node: new THREE.Group(), solid: [], glow: [], signs: [], parts: [] };
  const kit = makeKit(state, makeRng(seed));
  states.set(kit, state);
  return kit;
}

// --- Build ---------------------------------------------------------------------

/** Ground "contact shadow": solid vertices near y = 0 are darkened slightly. */
const AO_HEIGHT = 1.2;
const AO_MIN = 0.8;

function applyGroundAO(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / AO_HEIGHT, 0, 1);
    const f = AO_MIN + (1 - AO_MIN) * t * (2 - t); // ease-out
    col.setXYZ(i, col.getX(i) * f, col.getY(i) * f, col.getZ(i) * f);
  }
}

function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  merged?.computeBoundingBox();
  merged?.computeBoundingSphere();
  return merged;
}

function emit(state: KitState, isRoot: boolean, bounds: { height: number; radius: number }): void {
  state.node.updateMatrixWorld(true);
  const toRoot = state.node.matrixWorld;
  const v = new THREE.Vector3();
  const grow = (geo: THREE.BufferGeometry): void => {
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
      bounds.height = Math.max(bounds.height, v.y);
      bounds.radius = Math.max(bounds.radius, Math.hypot(v.x, v.z));
    }
  };

  const solid = merge(state.solid);
  if (solid) {
    if (isRoot) applyGroundAO(solid);
    grow(solid);
    const mesh = new THREE.Mesh(solid, BAKED_MATERIAL);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    state.node.add(mesh);
  }
  const glow = merge(state.glow);
  if (glow) {
    grow(glow);
    state.node.add(new THREE.Mesh(glow, GLOW_MATERIAL));
  }
  const signs = createSignMesh(state.signs);
  if (signs) {
    grow(signs.geometry);
    state.node.add(signs);
  }
  for (const p of state.parts) emit(p, false, bounds);
}

/** Merge everything the builder added into meshes; returns the root and its bounds. */
export function buildKit(kit: Kit): BuiltKit {
  const state = states.get(kit);
  if (!state) throw new Error('[kit] buildKit() needs a kit from createKit()');
  const bounds = { height: 0, radius: 0 };
  emit(state, true, bounds);
  return { object: state.node, ...bounds };
}
