/**
 * parked-tanks.mjs — the two tanks on display beside Commander HQ, for build-scenery.mjs.
 *
 * The heavy tank and the tank destroyer of the assets repo are 45k triangles each. Their
 * plates and guns are decimated and painted in three tones by which way they face, like
 * the player's tank (build-tank.mjs). Wheels and tracks are rebuilt around the source's
 * joints, and only the sides that can be seen: these tanks never move. Each stands on a
 * strip of concrete behind a rope, all in one mesh.
 *
 * X forward, Y up, Z right; y = 0 is the ground under the concrete. World units.
 */

import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from 'meshoptimizer';

/** A little under the player's own scale, or the heavy tank would need a square of its own. */
const SCALE = 0.76;
const SLAB = 0.16;
/** The concrete goes this far down, so a slope never opens a gap under it. */
const FOOT = 0.9;

const color = (hex) => new THREE.Color(hex);
const TRACK = color(0x3b3733);
const RUBBER = color(0x282624);
const STEEL = color(0x4a4a48);
const BLACK = color(0x1f1f1e);
const CONCRETE = color(0xb4ada0);
const LINE = color(0xece6d6);
const POST = color(0xe9e4d8);
const ROPE = color(0xb3372c);
const BOARD = color(0x2e5d49);

/**
 * paint   light, middle and dark tone of the plates
 * plates  parts in those tones, as [triangle budget, name]
 * details parts in one colour, as [triangle budget, colour, name]
 * slab    length and width of the concrete
 */
const TANKS = {
  'heavy-tank': {
    file: 'heavy',
    paint: [color(0xb29a70), color(0x7c6045), color(0x57432f)],
    plates: [[340, 'hull'], [190, 'turret_mesh'], [90, 'gun_mesh']],
    details: [
      [90, STEEL, 'barrel'], [60, TRACK, 'hull_links'], [70, TRACK, 'turret_links'], [50, color(0x57432f), 'turret_hatch'],
      [40, color(0x7d4b31), 'hull_exhaust'], [30, color(0xb48a58), 'hull_cable'], [20, color(0xb07a43), 'hull_tools'],
      [16, STEEL, 'hull_lamp_body'], [8, color(0xfff2c4), 'hull_lamps'],
    ],
    fans: [[-2.55, -1.18], [-2.55, 1.18]],
    deck: 1.86,
    slab: [6.2, 3.5],
  },
  'tank-destroyer': {
    file: 'tank-destroyer',
    paint: [color(0x93a2a8), color(0x687880), color(0x46535b)],
    plates: [[250, 'hull'], [50, 'hull_roof'], [50, 'hull_skirts'], [90, 'gun_mesh'], [40, 'hull_visor']],
    details: [
      [90, STEEL, 'barrel'], [60, TRACK, 'hull_spares'], [50, color(0x46535b), 'hull_hatches'], [24, BLACK, 'hull_grille'],
      [30, color(0xc4a878), 'hull_tarp'], [40, color(0x7d4b31), 'hull_exhaust'], [20, color(0xb07a43), 'hull_handle'],
      [80, color(0x46535b), 'turret_mesh'], [16, STEEL, 'hull_lampbody'], [8, color(0xfff2c4), 'hull_lamps'], [30, STEEL, 'hull_lock'],
    ],
    fans: [],
    deck: 1.28,
    slab: [4.9, 3],
  },
};

// --- Triangles: [{ p: [x, y, z], c: [r, g, b, 0] } ×3] ------------------------------

const corner = (v, c) => ({ p: v.toArray(), c: [c.r, c.g, c.b, 0] });

/** Triangles of `geo`, moved by `at` and turned by `rot`; `keep` sees each face's normal and middle. */
function solid(geo, c, at = [0, 0, 0], rot = [0, 0, 0], keep = () => true) {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  flat.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  const pos = flat.getAttribute('position');
  const out = [];
  for (let i = 0; i < pos.count; i += 3) {
    const [a, b, d] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k));
    const n = b.clone().sub(a).cross(d.clone().sub(a));
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    if (!keep(n)) continue;
    const tone = typeof c === 'function' ? c(n, (a.y + b.y + d.y) / 3) : c;
    out.push([a, b, d].map((v) => corner(v, tone)));
  }
  return out;
}
const box = (size, at, c, rot, keep) => solid(new THREE.BoxGeometry(...size), c, at, rot, keep);

// --- Plates ----------------------------------------------------------------------

/** A part of the source as triangles within `budget`. */
function plate(mesh, budget, tone) {
  const pos = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex();
  const seen = new Map();
  const points = [];
  const indices = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < (index?.count ?? pos.count); i++) {
    v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    const id = v.toArray().map((x) => Math.round(x * 1e3)).join();
    if (!seen.has(id)) seen.set(id, points.push(v.x, v.y, v.z) / 3 - 1);
    indices.push(seen.get(id));
  }
  const positions = new Float32Array(points);
  const at = (error) => MeshoptSimplifier.simplify(new Uint32Array(indices), positions, 3, 0, error, ['ErrorAbsolute', 'Prune'])[0];
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid).length / 3 > budget) lo = mid;
    else hi = mid;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex([...at(hi)]);
  return solid(geo, tone);
}

// --- Running gear -------------------------------------------------------------------

/** Outer side only; the inner one faces the hull. */
function wheel(x, y, z, r, half, side, tones, hub) {
  const face = z + side * half;
  const turn = side > 0 ? 0 : Math.PI;
  const disc = (radius, segments, c, lift) =>
    solid(new THREE.CircleGeometry(radius, segments), c, [x, y, face + side * lift], [0, turn, 0]);
  const tyre = new THREE.CylinderGeometry(r, r, half * 2, 10, 1, true);
  return [
    ...solid(tyre, RUBBER, [x, y, z], [Math.PI / 2, 0, 0]),
    ...disc(r, 10, RUBBER, 0),
    ...disc(r * 0.78, 9, tones[1], 0.02),
    ...disc(r * 0.32, 5, hub, 0.05),
  ];
}

/** A band around the source's links with a cleat on every other one. */
function track(links, half, width, side, tread) {
  const out = [];
  const z = side * half;
  const n = links.length;
  for (let i = 0; i < n; i += 2) {
    const a = links[i];
    const b = links[(i + 2) % n];
    const dir = b.clone().sub(a);
    const long = dir.length();
    const angle = Math.atan2(dir.y, dir.x);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const top = mid.y > 1.02 * links.height;
    const under = mid.y < 0.12 * links.height;
    // Travelling along +dir the ground side is to the left, so outward is +90 degrees.
    const outward = new THREE.Vector3(Math.sin(angle), -Math.cos(angle), 0);
    const seen = (normal) => normal.z * side > -0.5 && !(under && normal.y < -0.5) && normal.dot(outward) > -0.5;
    const joined = (normal) => seen(normal) && Math.abs(normal.z) + Math.abs(normal.dot(outward)) > 0.5;
    out.push(...box([long * 1.04, 0.07, width], [mid.x, mid.y, z], TRACK, [0, 0, angle], joined));
    if (top) continue;
    const at = mid.addScaledVector(outward, tread * 0.6);
    out.push(...box([long * 0.42, tread, width + 0.03], [at.x, at.y, z], STEEL, [0, 0, angle], seen));
  }
  return out;
}

// --- The display ---------------------------------------------------------------------

function display([long, wide]) {
  const out = [];
  const add = (...t) => out.push(...t.flat());
  const noBase = (n) => n.y > -0.5;
  add(box([long, SLAB + FOOT, wide], [0, (SLAB - FOOT) / 2, 0], CONCRETE, undefined, noBase));
  // A painted line just inside the edge.
  const inset = 0.2;
  const top = SLAB + 0.012;
  const up = (n) => n.y > 0.5;
  for (const s of [-1, 1]) {
    add(box([long - 2 * inset, 0.01, 0.09], [0, top, s * (wide / 2 - inset)], LINE, undefined, up));
    add(box([0.09, 0.01, wide - 2 * inset], [s * (long / 2 - inset), top, 0], LINE, undefined, up));
  }
  // Rope on six posts.
  const px = long / 2 - 0.09;
  const pz = wide / 2 - 0.09;
  const h = 0.62;
  const posts = [[-px, -pz], [0, -pz], [px, -pz], [px, pz], [0, pz], [-px, pz]];
  for (const [x, z] of posts) {
    add(solid(new THREE.CylinderGeometry(0.045, 0.055, h, 5, 1, true), POST, [x, SLAB + h / 2, z]));
    add(solid(new THREE.ConeGeometry(0.075, 0.1, 5, 1, true), ROPE, [x, SLAB + h + 0.05, z]));
  }
  posts.forEach(([x0, z0], i) => {
    const [x1, z1] = posts[(i + 1) % posts.length];
    const run = Math.hypot(x1 - x0, z1 - z0);
    const point = (t) => new THREE.Vector3(x0 + (x1 - x0) * t, SLAB + h - 0.06 - run * 0.24 * t * (1 - t), z0 + (z1 - z0) * t);
    for (let s = 0; s < 3; s++) {
      const a = point(s / 3);
      const b = point((s + 1) / 3);
      const d = b.clone().sub(a);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const tilt = Math.atan2(d.y, Math.hypot(d.x, d.z));
      const rope = new THREE.CylinderGeometry(0.028, 0.028, d.length(), 3, 1, true).rotateZ(-Math.PI / 2 + tilt);
      add(solid(rope, ROPE, mid.toArray(), [0, Math.atan2(-d.z, d.x), 0]));
    }
  });
  // A board with the tank's data at the front corner, leaning back to be read.
  const [bx, bz] = [px - 0.5, pz - 0.05];
  add(box([0.07, 0.75, 0.07], [bx, SLAB + 0.37, bz], POST));
  const lean = -0.5;
  add(box([0.78, 0.5, 0.06], [bx, SLAB + 0.85, bz + 0.03], BOARD, [lean, 0, 0]));
  [[0.6, 0.13], [0.6, 0], [0.4, -0.12]].forEach(([w, y], i) => {
    const line = new THREE.PlaneGeometry(w, i ? 0.05 : 0.09).translate((w - 0.6) / 2, y, 0.036);
    add(solid(line, LINE, [bx, SLAB + 0.85, bz + 0.03], [lean, 0, 0]));
  });
  return out;
}

// --- Run -----------------------------------------------------------------------------

async function read(file) {
  const buf = readFileSync(file);
  const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const { scene } = await new Promise((ok, fail) => new GLTFLoader().parse(data, '', ok, fail));
  scene.updateMatrixWorld(true);
  return scene;
}

/** Both tanks as { name, tris }. */
export async function parkedTanks(models) {
  await MeshoptSimplifier.ready;
  const out = [];
  for (const [name, spec] of Object.entries(TANKS)) {
    const scene = await read(`${models}tanks/${spec.file}.glb`);
    const at = (n) => scene.getObjectByName(n).getWorldPosition(new THREE.Vector3());
    const [light, middle, dark] = spec.paint;
    const beltTop = at('idler_L').y * 1.4;
    const tone = (n, y) => (n.y > 0.8 ? light : y < beltTop && n.y < 0.4 ? dark : middle);
    const tris = [];
    for (const [budget, part] of spec.plates) tris.push(...plate(scene.getObjectByName(part), budget, tone));
    for (const [budget, c, part] of spec.details) tris.push(...plate(scene.getObjectByName(part), budget, c));
    for (const [x, z] of spec.fans) {
      tris.push(...solid(new THREE.CircleGeometry(0.42, 10), BLACK, [x, spec.deck + 0.05, z], [-Math.PI / 2, 0, 0]));
      tris.push(...solid(new THREE.RingGeometry(0.4, 0.48, 10), light, [x, spec.deck + 0.06, z], [-Math.PI / 2, 0, 0]));
    }

    const links = [];
    for (let i = 0; scene.getObjectByName(`link_L_${String(i).padStart(2, '0')}`); i++) links.push(at(`link_L_${String(i).padStart(2, '0')}`));
    links.height = Math.max(...links.map((l) => l.y));
    const box3 = new THREE.Box3().setFromObject(scene.getObjectByName('link_L_30'));
    const width = box3.max.z - box3.min.z;
    const half = Math.abs(box3.max.z + box3.min.z) / 2;
    for (const side of [-1, 1]) {
      tris.push(...track(links, half, width, side, 0.07));
      for (const gear of ['wheel_L_0', 'wheel_L_1', 'wheel_L_2', 'wheel_L_3', 'wheel_L_4', 'wheel_L_5', 'wheel_L_6', 'idler_L', 'sprocket_L']) {
        const b = new THREE.Box3().setFromObject(scene.getObjectByName(gear));
        const p = at(gear);
        const r = Math.min(b.max.y - b.min.y, b.max.x - b.min.x) / 2;
        tris.push(...wheel(p.x, p.y, side * half, r * 0.97, width / 2 - 0.05, side, spec.paint, dark));
      }
    }
    for (const v of tris.flat()) v.p = [v.p[0] * SCALE, v.p[1] * SCALE + SLAB, v.p[2] * SCALE];
    out.push({ name, tris: [...tris, ...display(spec.slab)] });
  }
  return out;
}
