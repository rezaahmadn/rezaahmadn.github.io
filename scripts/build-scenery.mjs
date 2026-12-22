/**
 * build-scenery.mjs — converts models of the assets repo into public/assets/scenery.glb.
 *
 *   node scripts/build-scenery.mjs [path to the assets repo]     (default ../assets)
 *
 * The source GLBs are 100-280 KB each, with every bolt a separate mesh and a hidden
 * broken state. RECIPES lists what the game uses. Each recipe becomes one node named
 * after it: visible parts only, merged, decimated to `tris`, scaled to world units
 * and vertex coloured. What can break gets a second node:
 *   cut     trees: `<name>-stump` below the cut and `<name>` above it
 *   stump   poles: `<name>-stump` is the source's broken state, what is left standing
 *   wreck   vehicles and stalls: `<name>-wreck` is the source's broken state, flattened by the game
 * The tanks on display come from parked-tanks.mjs and go into the same file.
 *
 * Colours are linear RGBA. Alpha is not opacity but the tint mask: 1 where the
 * instance colour applies (foliage, car paint), 0 where it does not.
 * There are no normals: the game shades every face flat.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { parkedTanks } from './parked-tanks.mjs';

const MODELS = `${process.argv[2] ?? fileURLToPath(new URL('../../assets', import.meta.url))}/models/`;
const OUT = fileURLToPath(new URL('../public/assets/scenery.glb', import.meta.url));

/** World units per metre of the assets repo: its 6.9 m tank is 4.5 units here. */
const SCALE = 0.65;
/** Vehicles are drawn a little larger, or they would be toys beside the tank. */
const VEHICLE = 0.88;
const PLANT = /leaves|blossom|flower/;

/**
 * src     model in the assets repo, or `file` relative to this script
 * tris    triangle budget of the whole model
 * drop    part names to leave out (lettering and fittings too small to see)
 * tint    materials whose own colours are multiplied by the instance colour
 * repaint materials whose colour is the instance colour
 * paint   material colours to replace (linear RGB)
 * gain    brightness of the tinted materials
 * flowers how many cream blossoms to scatter over the crown
 * coarse  parts that may lose detail first, as [name pattern, error factor]
 * wreck   triangle budget of the broken state; dropWreck leaves out parts of it
 * stump   the same, for something that leaves its foot behind
 */
const RECIPES = {
  'shade-tree': { src: 'trees/oak', tris: 520, cut: 0.75, tint: PLANT, gain: 1.9 },
  coconut: { src: 'trees/coconut', tris: 700, cut: 0.8, tint: PLANT, gain: 2.3, coarse: [/fruit|trunk/, 0.4] },
  banana: { src: 'trees/banana', tris: 640, tint: PLANT, gain: 1.8, drop: /blossom/, coarse: [/fruit|midrib/, 0.4] },
  bamboo: { src: 'trees/bamboo', tris: 700, tint: PLANT, gain: 2.2, drop: /rings|branchlets/ },
  frangipani: {
    src: 'trees/cherry', tris: 420, cut: 0.5, tint: /^blossom/, scale: 0.55, flowers: 44,
    paint: { blossom: [0.14, 0.29, 0.045], blossom_light: [0.19, 0.36, 0.06], cherry_bark: [0.24, 0.19, 0.14] },
  },
  boxwood: { src: 'bushes/boxwood', tris: 150, tint: PLANT, gain: 2, scale: 0.95, drop: /trunk/ },
  croton: { src: 'bushes/croton', tris: 420, tint: PLANT, gain: 1.6, scale: 0.9 },
  fern: { src: 'bushes/fern', tris: 360, tint: PLANT, gain: 2, scale: 1 },
  rocks: { file: '../3dassets/low-poly-rocks.glb', tris: 240, tint: /./, scale: 1.25 },

  bajaj: { src: 'city/vehicles/bajaj', tris: 1100, wreck: 560, repaint: /^paint$/, scale: VEHICLE, drop: /door_lines|number_text|louvres|headlamp_ring/ },
  angkot: { src: 'city/vehicles/angkot', tris: 1400, wreck: 700, dropWreck: /extras_4/, repaint: /^paint$/, scale: VEHICLE, drop: /seams|under/ },
  becak: { src: 'city/vehicles/becak', tris: 1300, wreck: 560, dropWreck: /spokes/, repaint: /^paint$/, scale: VEHICLE, drop: /picture_name|side_marks|pedals|fringe/ },
  gerobak: { src: 'city/vehicles/gerobak-bakso', tris: 1300, wreck: 560, dropWreck: /bowls/, repaint: /^(paint|accent)$/, scale: VEHICLE, drop: /bowls|meatballs|noodles|knob|greens/ },
  motorbike: { src: 'city/vehicles/motorbike', tris: 800, wreck: 420, repaint: /^paint$/, scale: VEHICLE, drop: /mirrors|signals|pedals/ },
  bicycle: { src: 'city/vehicles/bicycle', tris: 640, wreck: 380, repaint: /^paint$/, scale: VEHICLE, drop: /pedals|brake_rods/ },
  warung: { src: 'city/vehicles/warung-tenda', tris: 1450, wreck: 640, repaint: /^paint$/, scale: 0.8, drop: /text_small|bottles|bulb|flame|water_pot/ },

  'guard-post': { src: 'city/street/guard-post', tris: 920, wreck: 620, dropWreck: /sign_text/, scale: 0.8 },
  gapura: { src: 'city/street/gapura', tris: 1084, scale: 0.8 },
  'cigarette-stall': { src: 'city/street/cigarette-stall', tris: 760, wreck: 480, dropWreck: /jar|packs/, repaint: /^accent$/, scale: 0.8, drop: /sachets|jars|lids/ },
  'power-pole': { src: 'city/street/power-pole', tris: 420, stump: 130, scale: 0.72, drop: /cable|poster/ },
  'street-lamp': { src: 'city/street/street-lamp', tris: 300, stump: 90, scale: 0.55 },
};

// --- Reading -------------------------------------------------------------------

async function readModel({ src, file }) {
  const buf = readFileSync(file ? fileURLToPath(new URL(file, import.meta.url)) : `${MODELS}${src}.glb`);
  const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const { scene } = await new Promise((ok, fail) => new GLTFLoader().parse(data, '', ok, fail));
  scene.updateMatrixWorld(true);
  return scene;
}

const INTACT = (n) => !/^broken_/.test(n);
const BROKEN = (n) => /^(broken|fixed)_/.test(n);

/** The parts of one state as welded { name, positions, colors, indices } in world units. */
function readParts(scene, recipe, shown = INTACT, drop = recipe.drop) {
  const scale = recipe.scale ?? SCALE;
  const parts = [];
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const names = [mesh.name, mesh.parent?.name ?? ''];
    // A part of several materials is a group whose meshes have numbered names.
    const part = /^(broken|fixed|loose)_/.test(names[1]) ? names[1] : names[0];
    if (!shown(part) || names.some((n) => drop?.test(n))) return;

    const material = mesh.material.name;
    const repainted = recipe.repaint?.test(material) ?? false;
    const tinted = recipe.tint?.test(material) ?? false;
    const mask = tinted || repainted ? 1 : 0;
    const own = recipe.paint?.[material] ?? mesh.material.color.toArray();
    const base = repainted ? [1, 1, 1] : own.map((c) => c * (tinted ? (recipe.gain ?? 1) : 1));

    const pos = mesh.geometry.getAttribute('position');
    const shade = mesh.geometry.getAttribute('color');
    const index = mesh.geometry.getIndex();
    const seen = new Map();
    const positions = [];
    const colors = [];
    const indices = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < (index?.count ?? pos.count); i++) {
      const k = index ? index.getX(i) : i;
      v.fromBufferAttribute(pos, k).applyMatrix4(mesh.matrixWorld).multiplyScalar(scale);
      const id = `${Math.round(v.x * 2e3)},${Math.round(v.y * 2e3)},${Math.round(v.z * 2e3)}`;
      if (!seen.has(id)) {
        seen.set(id, positions.length / 3);
        positions.push(v.x, v.y, v.z);
        const s = shade ? [shade.getX(k), shade.getY(k), shade.getZ(k)] : [1, 1, 1];
        colors.push(...base.map((c, n) => Math.min(1, c * s[n])), mask);
      }
      indices.push(seen.get(id));
    }
    parts.push({ name: names.join(' '), positions: new Float32Array(positions), colors, indices: new Uint32Array(indices) });
  });
  return parts;
}

// --- Decimation ------------------------------------------------------------------

/** One error for the whole model, as small as the triangle budget allows. */
function decimate(parts, recipe, tris = recipe.tris) {
  const [coarse, factor] = recipe.coarse ?? [/$^/, 1];
  const at = (error) =>
    parts.map((p) => {
      const e = coarse.test(p.name) ? error / factor : error;
      const [indices] = MeshoptSimplifier.simplify(p.indices, p.positions, 3, 0, e, ['ErrorAbsolute', 'Prune']);
      return { ...p, indices };
    });
  const count = (list) => list.reduce((n, p) => n + p.indices.length / 3, 0);
  let lo = 0;
  let hi = 2;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (count(at(mid)) > tris) lo = mid;
    else hi = mid;
  }
  return at(hi);
}

// --- Merging and cutting -----------------------------------------------------------

/** Non-indexed triangles [{ p: [x,y,z], c: [r,g,b,mask] } ×3]. */
function toTriangles(parts) {
  const tris = [];
  for (const part of parts) {
    const corner = (i) => ({
      p: [...part.positions.subarray(i * 3, i * 3 + 3)],
      c: part.colors.slice(i * 4, i * 4 + 4),
    });
    for (let i = 0; i < part.indices.length; i += 3) tris.push([0, 1, 2].map((k) => corner(part.indices[i + k])));
  }
  return tris;
}

const WOOD = [0.52, 0.33, 0.15, 0];

/** Split at height y. Both halves get a splintered face of pale wood. */
function cut(tris, y) {
  const below = [];
  const above = [];
  const rim = [];
  const mix = (a, b) => {
    const t = (y - a.p[1]) / (b.p[1] - a.p[1]);
    return { p: a.p.map((v, k) => v + (b.p[k] - v) * t), c: a.c };
  };
  for (const tri of tris) {
    const low = [];
    const high = [];
    const edge = [];
    tri.forEach((a, k) => {
      const b = tri[(k + 1) % 3];
      (a.p[1] < y ? low : high).push(a);
      if (a.p[1] < y !== b.p[1] < y) {
        const m = mix(a, b);
        low.push(m);
        high.push(m);
        edge.push(a.p[1] < y ? { m, up: true } : { m, up: false });
      }
    });
    for (const [poly, out] of [[low, below], [high, above]]) {
      for (let i = 2; i < poly.length; i++) out.push([poly[0], poly[i - 1], poly[i]]);
    }
    if (edge.length === 2) rim.push(edge[0].up ? [edge[0].m, edge[1].m] : [edge[1].m, edge[0].m]);
  }
  const points = rim.flat().map((v) => v.p);
  const mid = points.reduce((s, p) => s.map((v, k) => v + p[k] / points.length), [0, 0, 0]);
  const r = Math.max(...points.map((p) => Math.hypot(p[0] - mid[0], p[2] - mid[2])));
  const wood = (p) => ({ p, c: WOOD });
  const tip = wood([mid[0] + r * 0.3, y + r * 0.7, mid[2] - r * 0.2]);
  for (const [a, b] of rim) {
    below.push([wood(b.p), wood(a.p), tip]);
    above.push([wood(a.p), wood(b.p), wood([mid[0], y - r * 0.3, mid[2]])]);
  }
  return { below, above };
}

/** Little pyramids on the upward faces of the tinted parts, spread evenly by area. */
function flowers(tris, count) {
  const petal = [1, 0.86, 0.5, 0];
  const faces = [];
  let total = 0;
  for (const tri of tris) {
    const [a, b, c] = tri.map((v) => new THREE.Vector3(...v.p));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const area = n.length() / 2;
    n.normalize();
    if (tri[0].c[3] === 0 || n.y < 0.15) continue;
    faces.push({ a, b, c, n, from: total, to: (total += area) });
  }
  const out = [];
  for (let i = 0; i < count; i++) {
    const at = ((i + 0.5) / count) * total;
    const { a, b, c, n } = faces.find((f) => at <= f.to);
    // Golden-ratio steps: even but without a visible pattern.
    let u = (i * 0.618) % 1;
    let v = (i * 0.382 + 0.17) % 1;
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const mid = a.clone().addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v);
    const side = new THREE.Vector3(1, 0, 0).cross(n).normalize();
    const up = n.clone().cross(side);
    const r = 0.13 + 0.05 * ((i * 0.271) % 1);
    const rim = [0, 1, 2, 3].map((k) => {
      const t = i + (k * Math.PI) / 2;
      return mid.clone().addScaledVector(side, r * Math.cos(t)).addScaledVector(up, r * Math.sin(t));
    });
    const tip = mid.clone().addScaledVector(n, r * 0.75);
    if (side.clone().cross(up).dot(n) < 0) rim.reverse();
    rim.forEach((p, k) => out.push([p, rim[(k + 1) % 4], tip].map((q) => ({ p: q.toArray(), c: petal }))));
  }
  return out;
}

// --- Writing ---------------------------------------------------------------------

/** GLB with quantized positions (16 bit), 16-bit linear colours and 16-bit indices. */
function writeGlb(models) {
  const json = {
    asset: { version: '2.0', generator: 'player2 build-scenery' },
    extensionsUsed: ['KHR_mesh_quantization'],
    extensionsRequired: ['KHR_mesh_quantization'],
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [],
  };
  const chunks = [];
  let length = 0;
  const view = (typed, extra) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...extra });
    const pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(pad));
    length += bytes.length + pad;
    return json.bufferViews.length - 1;
  };

  for (const { name, tris } of models) {
    const size = Math.max(...tris.flat().flatMap((v) => v.p.map(Math.abs)));
    const seen = new Map();
    const verts = [];
    const indices = [];
    for (const { p, c } of tris.flat()) {
      const v = [...p.map((x) => Math.round((x / size) * 32767)), ...c.map((x) => Math.round(x * 65535))];
      const id = v.join();
      if (!seen.has(id)) seen.set(id, verts.push(v) - 1);
      indices.push(seen.get(id));
    }
    const position = new Int16Array(verts.length * 4);
    const color = new Uint16Array(verts.length * 4);
    verts.forEach((v, i) => {
      position.set(v.slice(0, 3), i * 4);
      color.set(v.slice(3), i * 4);
    });
    const range = (f) => [0, 1, 2].map((k) => f(...verts.map((v) => v[k])));
    const accessor = (a) => json.accessors.push(a) - 1;
    const POSITION = accessor({
      bufferView: view(position, { byteStride: 8, target: 34962 }), componentType: 5122, normalized: true,
      count: verts.length, type: 'VEC3', min: range(Math.min), max: range(Math.max),
    });
    const COLOR_0 = accessor({
      bufferView: view(color, { byteStride: 8, target: 34962 }), componentType: 5123, normalized: true,
      count: verts.length, type: 'VEC4',
    });
    const index = accessor({
      bufferView: view(new Uint16Array(indices), { target: 34963 }), componentType: 5123, count: indices.length, type: 'SCALAR',
    });
    json.meshes.push({ name, primitives: [{ attributes: { POSITION, COLOR_0 }, indices: index }] });
    json.nodes.push({ name, mesh: json.meshes.length - 1, scale: [size, size, size] });
    json.scenes[0].nodes.push(json.nodes.length - 1);
  }

  json.buffers.push({ byteLength: length });
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - (text.length % 4)) % 4);
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + text.length + length, 8);
  header.writeUInt32LE(text.length, 12);
  header.write('JSON', 16);
  const bin = Buffer.alloc(8);
  bin.writeUInt32LE(length, 0);
  bin.write('BIN\0', 4);
  return Buffer.concat([header, Buffer.from(text), bin, ...chunks]);
}

// --- Run -------------------------------------------------------------------------

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true; // for the Prune flag
const models = [];
for (const [name, recipe] of Object.entries(RECIPES)) {
  const source = await readModel(recipe);
  const tris = toTriangles(decimate(readParts(source, recipe), recipe));
  const broken = recipe.wreck ?? recipe.stump;
  if (broken) {
    const parts = decimate(readParts(source, recipe, BROKEN, recipe.dropWreck), recipe, broken);
    models.push({ name: `${name}-${recipe.wreck ? 'wreck' : 'stump'}`, tris: toTriangles(parts) });
  }
  if (recipe.flowers) tris.push(...flowers(tris, recipe.flowers));
  if (recipe.cut) {
    const { below, above } = cut(tris, recipe.cut);
    models.push({ name: `${name}-stump`, tris: below }, { name, tris: above });
  } else {
    models.push({ name, tris });
  }
}
models.push(...(await parkedTanks(MODELS)));
const glb = writeGlb(models);
writeFileSync(OUT, glb);
for (const { name, tris } of models) {
  const v = tris.flat().map((t) => t.p);
  const size = [0, 1, 2].map((k) => `${Math.min(...v.map((p) => p[k])).toFixed(2)}..${Math.max(...v.map((p) => p[k])).toFixed(2)}`);
  console.log(name.padEnd(18), String(tris.length).padStart(5), 'tris ', size.join('  '));
}
console.log(`${OUT}: ${(glb.length / 1024).toFixed(0)} KB`);
