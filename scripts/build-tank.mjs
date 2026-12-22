/**
 * build-tank.mjs — makes public/assets/low-poly-tank.glb from the medium tank of
 * the assets repo (models/tanks/medium.glb + kits/tank/tanks/medium/tank.json).
 *
 *   node scripts/build-tank.mjs [path to the assets repo]
 *
 * The source model is 34k triangles in 177 meshes. This keeps its hull and turret
 * shells and every joint position, rebuilds the round parts with few sides, adds
 * stowage and paint, and writes one vertex-coloured mesh per moving part:
 *
 *   tank                    extras: the GearSpec that src/tank/gear.ts reads
 *   ├ hull
 *   ├ turret                yaw about local Y
 *   │  └ barrel             recoil along local X
 *   │     └ muzzle          empty at the bore, local +X = line of fire
 *   └ link, wheel, sprocket, idler    one of each, instanced by the game
 *
 * Source frame, metres: X forward, Y up, Z right, y = 0 is the ground.
 * No normals are written; src/tank/rig.ts computes flat ones.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

const ASSETS = process.argv[2] ?? path.join(os.homedir(), 'Projects/assets');
const OUT = new URL('../public/assets/low-poly-tank.glb', import.meta.url).pathname;
const cfg = JSON.parse(fs.readFileSync(path.join(ASSETS, 'kits/tank/tanks/medium/tank.json')));
const source = readGlb(fs.readFileSync(path.join(ASSETS, 'models/tanks/medium.glb')));

/** Fewer, longer links than the source's 68: each still reads as a link on screen. */
const LINKS = 48;
const TEETH = 9;

const C = Object.fromEntries(
  Object.entries({
    paint: 0x8b8040,
    paintLight: 0xb3a55c,
    paintDark: 0x5a522e,
    steel: 0x46443c,
    black: 0x23221f,
    track: 0x45403a,
    rubber: 0x2a2826,
    cream: 0xeadfbe,
    lens: 0xfff2c4,
    red: 0xb8392a,
    pennant: 0xf08a2c,
    canvas: 0xc4a878,
    strap: 0x5b4128,
    wood: 0xb07a43,
    rust: 0x7d4b31,
  }).map(([k, v]) => [k, new THREE.Color(v)]),
);

// --- Source reading ---------------------------------------------------------

function readGlb(b) {
  const n = b.readUInt32LE(12);
  const at = 20 + n;
  return { json: JSON.parse(b.subarray(20, at)), bin: b.subarray(at + 8, at + 8 + b.readUInt32LE(at)) };
}

const node = (name) => {
  const found = source.json.nodes.find((n) => n.name === name);
  if (!found) throw new Error(`medium.glb has no node "${name}"`);
  return found;
};

/** Triangle corners of a source node's mesh, as a flat list of Vector3. */
function corners(name) {
  const { json, bin } = source;
  const out = [];
  const read = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    const at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const size = a.count * (a.type === 'VEC3' ? 3 : 1);
    return new T(bin.buffer.slice(at, at + size * T.BYTES_PER_ELEMENT));
  };
  for (const p of json.meshes[node(name).mesh].primitives) {
    const pos = read(p.attributes.POSITION);
    for (const i of read(p.indices)) out.push(new THREE.Vector3().fromArray(pos, i * 3));
  }
  return out;
}

// --- Shape helpers: each returns a list of { geo, color } ----------------------

const flat = (geo) => (geo.index ? geo.toNonIndexed() : geo);
const place = (geo, at, rot = [0, 0, 0]) =>
  flat(geo).applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
const box = (size, at, color, rot) => ({ geo: place(new THREE.BoxGeometry(...size), at, rot), color });

const AXIS = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] };
/** Cylinder along an axis; r1 is the radius at its positive end. */
function cyl(r, len, segs, axis, at, color, r1 = r, tilt = [0, 0, 0]) {
  const geo = place(new THREE.CylinderGeometry(r1, r, len, segs), [0, 0, 0], AXIS[axis]);
  return { geo: place(geo, at, tilt), color };
}
const both = (make) => [-1, 1].flatMap((s) => make(s));

/** Paint a shell in three tones by which way each triangle faces. */
function shell(points, tone) {
  const groups = new Map();
  const n = new THREE.Vector3();
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3);
    n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    const color = tone(n, (a.y + b.y + c.y) / 3);
    if (!groups.has(color)) groups.set(color, []);
    groups.get(color).push(a, b, c);
  }
  return [...groups].map(([color, pts]) => ({ geo: new THREE.BufferGeometry().setFromPoints(pts), color }));
}

// --- Hull ---------------------------------------------------------------------

const [turretX, turretY] = node('turret').translation;
const [gunX, gunY] = node('gun').translation;
const [idlerX, endY] = node('idler_L').translation;
const [sprocketX] = node('sprocket_L').translation;

const DECK = 1.35;
const FENDER = 1.115;
/** The glacis falls from the deck at (1.45, 1.35) to the nose at (2.45, 0.8). */
const GLACIS = Math.atan2(-0.55, 1);
const onGlacis = (t, lift) => [
  1.45 + t * Math.cos(GLACIS) - lift * Math.sin(GLACIS),
  DECK + t * Math.sin(GLACIS) + lift * Math.cos(GLACIS),
];

function hull() {
  const parts = shell(corners('hull'), (n, y) =>
    n.y > 0.95 ? C.paintLight : y < 0.8 && n.y < 0.4 ? C.paintDark : C.paint,
  );
  const add = (...p) => parts.push(...p.flat());

  // Fender edges, mudguards and flaps
  add(
    both((s) => [
      box([4.62, 0.13, 0.05], [-0.15, 1.07, s * 1.655], C.paintDark),
      box([0.5, 0.05, 0.7], [2.36, 0.975, s * 1.32], C.paint, [0, 0, -0.5]),
      box([0.5, 0.055, 0.17], [2.363, 0.98, s * 1.59], C.cream, [0, 0, -0.5]),
      box([0.05, 0.36, 0.62], [-2.5, 0.93, s * 1.32], C.rubber, [0, 0, -0.15]),
      box([0.09, 0.1, 0.14], [-2.4, 1.16, s * 1.5], C.red),
    ]),
  );

  // Glacis: lamps, spare links, tow hooks
  const tilt = [0, 0, GLACIS];
  add(
    both((s) => [
      cyl(0.15, 0.2, 8, 'x', [2.02, 1.18, s * 0.77], C.paintDark),
      cyl(0.12, 0.03, 8, 'x', [2.13, 1.18, s * 0.77], C.lens),
      box([0.16, 0.12, 0.12], [2.36, 0.68, s * 0.55], C.steel),
    ]),
  );
  const [lx, ly] = onGlacis(0.62, 0.04);
  for (const z of [-0.36, -0.12, 0.12, 0.36]) {
    add(box([0.4, 0.08, 0.21], [lx, ly, z], C.track, tilt));
    add(box([0.1, 0.05, 0.21], [...onGlacis(0.62, 0.1), z], C.steel, tilt));
  }

  // Driver's hatch and periscope
  add(box([0.36, 0.06, 0.44], [1.22, DECK + 0.02, -0.52], C.paint));
  add(box([0.1, 0.12, 0.26], [1.4, DECK + 0.04, -0.52], C.black));

  // Engine deck: two dark louvre panels, tarp roll behind them
  for (const z of [-0.42, 0.42]) {
    add(box([0.78, 0.04, 0.68], [-1.66, DECK + 0.01, z], C.black));
    for (let i = 0; i < 4; i++) add(box([0.09, 0.05, 0.68], [-1.96 + i * 0.2, DECK + 0.03, z], C.paint));
  }
  add(cyl(0.17, 1.7, 8, 'z', [-2.25, 1.47, 0], C.canvas));
  for (const z of [-0.5, 0.5]) add(cyl(0.185, 0.09, 8, 'z', [-2.25, 1.47, z], C.strap));

  // Exhausts on the rear fenders
  add(both((s) => [cyl(0.13, 0.55, 8, 'x', [-2.05, 1.26, s * 1.3], C.rust), cyl(0.06, 0.2, 6, 'x', [-2.4, 1.28, s * 1.3], C.black)]));

  // Lids on the source's fender boxes
  add(both((s) => [box([1.04, 0.05, 0.44], [-1.2, 1.325, s * 1.3], C.paintLight), box([0.05, 0.1, 0.02], [-1.2, 1.27, s * 1.51], C.steel)]));

  // Right fender: shovel, ammunition crate
  add(box([1.0, 0.05, 0.06], [-0.05, FENDER + 0.045, 1.42], C.wood));
  add(box([0.3, 0.04, 0.22], [0.58, FENDER + 0.04, 1.42], C.steel));
  add(box([0.09, 0.05, 0.18], [-0.57, FENDER + 0.045, 1.42], C.wood));
  add(box([0.56, 0.27, 0.4], [1.3, FENDER + 0.13, 1.35], C.wood));
  for (const x of [1.14, 1.46]) add(box([0.06, 0.29, 0.42], [x, FENDER + 0.135, 1.35], C.strap));

  // Left fender: jerrycans, pickaxe handle
  for (const [x, color] of [[1.0, C.red], [1.22, C.paintDark], [1.44, C.paintDark]]) {
    add(box([0.17, 0.36, 0.34], [x, FENDER + 0.18, -1.35], color));
    add(box([0.05, 0.05, 0.2], [x, FENDER + 0.38, -1.35], C.steel));
  }
  add(box([1.1, 0.05, 0.05], [-0.05, FENDER + 0.045, -1.42], C.wood));
  add(box([0.07, 0.06, 0.42], [0.46, FENDER + 0.05, -1.38], C.steel));
  return parts;
}

// --- Turret and gun --------------------------------------------------------------

function turret() {
  // The source turret is a convex loft fused with its ring and cupola. Hulling
  // the loft's own corners gives the shell back without the round parts.
  const loft = corners('turret_mesh').filter((p) => p.y > 0.069 && p.y < 0.631 && Math.abs(Math.hypot(p.x, p.z) - 0.72) > 0.02);
  const shellGeo = flat(new ConvexGeometry(loft));
  const pts = Array.from({ length: shellGeo.getAttribute('position').count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(shellGeo.getAttribute('position'), i),
  );
  const parts = shell(pts, (n) => (n.y > 0.95 ? C.paintLight : C.paint));
  const add = (...p) => parts.push(...p.flat());

  add(cyl(0.78, 0.14, 12, 'y', [0, 0.03, 0], C.paintDark));

  // Commander's cupola with vision blocks and machine gun, loader's hatch
  add(cyl(0.3, 0.2, 10, 'y', [-0.3, 0.71, -0.3], C.paint, 0.27));
  add(cyl(0.21, 0.05, 10, 'y', [-0.3, 0.83, -0.3], C.paintDark));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(box([0.07, 0.07, 0.13], [-0.3 + 0.28 * Math.cos(a), 0.72, -0.3 + 0.28 * Math.sin(a)], C.black, [0, -a, 0]));
  }
  add(cyl(0.2, 0.06, 10, 'y', [-0.32, 0.65, 0.3], C.paintDark));
  add(box([0.06, 0.2, 0.06], [0.02, 0.88, -0.3], C.steel));
  add(box([0.36, 0.1, 0.09], [0.0, 1.0, -0.3], C.black));
  add(box([0.5, 0.045, 0.045], [0.4, 1.01, -0.3], C.black));
  add(box([0.14, 0.12, 0.14], [0.02, 0.98, -0.19], C.paintDark));
  add(box([0.14, 0.1, 0.2], [0.42, 0.67, 0.32], C.black));

  // Rear bin with bedroll, smoke launchers, recognition stripes
  add(box([0.4, 0.34, 1.16], [-1.18, 0.36, 0], C.paintDark));
  add(box([0.44, 0.05, 1.2], [-1.18, 0.54, 0], C.paint));
  add(cyl(0.12, 0.9, 8, 'z', [-1.16, 0.66, 0], C.canvas));
  for (const z of [-0.28, 0.28]) add(cyl(0.132, 0.07, 8, 'z', [-1.16, 0.66, z], C.strap));
  add(
    both((s) => [
      ...[0, 1, 2].map((i) => cyl(0.055, 0.22, 6, 'x', [0.42 + i * 0.13, 0.36, s * (0.88 - i * 0.05)], C.steel, 0.055, [0, -s * 0.7, 0.5])),
      box([0.2, 0.42, 0.02], [-0.28, 0.45, s * 0.762], C.cream, [s * -0.479, 0, 0]),
    ]),
  );

  // Antenna and pennant
  add(cyl(0.05, 0.12, 6, 'y', [-0.72, 0.66, 0.45], C.black));
  add(box([0.028, 1.15, 0.028], [-0.72, 1.24, 0.45], C.black));
  const flag = new THREE.BufferGeometry().setFromPoints(
    [
      [0, 1.8, 0], [0, 1.48, 0], [-0.55, 1.64, 0],
      [0, 1.8, 0], [-0.55, 1.64, 0], [0, 1.48, 0],
    ].map(([x, y, z]) => new THREE.Vector3(x - 0.72, y, z + 0.45)),
  );
  add({ geo: flag, color: C.pennant });

  // The mantlet turns with the gun, but it is round about that axis, so it can stay here
  add(cyl(0.27, 0.7, 10, 'z', [gunX, gunY, 0], C.paintDark));
  return parts;
}

const MUZZLE = 2.84;
function barrel() {
  return [
    cyl(0.17, 0.5, 10, 'x', [0.42, 0, 0], C.paintDark, 0.14),
    cyl(0.105, 2.1, 10, 'x', [1.5, 0, 0], C.paint, 0.09),
    cyl(0.14, 0.42, 10, 'x', [1.45, 0, 0], C.paintDark),
    cyl(0.108, 0.09, 10, 'x', [1.98, 0, 0], C.cream),
    cyl(0.106, 0.09, 10, 'x', [2.18, 0, 0], C.cream),
    cyl(0.15, 0.4, 10, 'x', [MUZZLE - 0.2, 0, 0], C.steel),
    box([0.1, 0.11, 0.32], [MUZZLE - 0.24, 0, 0], C.black),
    cyl(0.085, 0.01, 10, 'x', [MUZZLE, 0, 0], C.black),
  ];
}

// --- Running gear: outer face toward +Z, one mesh each ---------------------------

/** Drop triangles that face away from the viewer for good: straight along -Z. */
function dropInner({ geo, color }) {
  const p = geo.getAttribute('position');
  const pts = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
  const kept = [];
  const n = new THREE.Vector3();
  for (let i = 0; i < pts.length; i += 3) {
    n.crossVectors(pts[i + 1].clone().sub(pts[i]), pts[i + 2].clone().sub(pts[i])).normalize();
    if (n.z > -0.99) kept.push(pts[i], pts[i + 1], pts[i + 2]);
  }
  return { geo: new THREE.BufferGeometry().setFromPoints(kept), color };
}

/** A few holes only: with more, the wheel appears to turn backwards at speed. */
function disc(r, width, holes) {
  const face = width / 2;
  const parts = [cyl(r * 0.8, 0.03, 12, 'z', [0, 0, face + 0.01], C.paint), cyl(r * 0.3, 0.08, 8, 'z', [0, 0, face + 0.04], C.paintDark)];
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2;
    const hole = new THREE.RingGeometry(r * 0.42, r * 0.68, 2, 1, a - 0.42, 0.84);
    parts.push({ geo: place(hole, [0, 0, face + 0.027]), color: C.black });
  }
  return parts;
}

const roadR = cfg.wheels.radius;
const endR = (cfg.track.teeth * cfg.track.pitch) / (Math.PI * 2);
const wheelW = cfg.wheels.width;
const wheel = () => [cyl(roadR, wheelW, 14, 'z', [0, 0, 0], C.rubber), ...disc(roadR, wheelW, 4)].map(dropInner);
const idler = () => [cyl(endR - cfg.track.belt, wheelW, 14, 'z', [0, 0, 0], C.paintDark), ...disc(endR, wheelW, 3)].map(dropInner);
const sprocket = () =>
  [
    cyl(endR - cfg.track.belt, wheelW, 18, 'z', [0, 0, 0], C.paintDark),
    ...disc(endR, wheelW, 3),
    ...Array.from({ length: TEETH }, (_, i) => {
      const a = (i / TEETH) * Math.PI * 2;
      return box([0.1, 0.07, wheelW + 0.02], [endR * Math.cos(a), endR * Math.sin(a), 0], C.steel, [0, 0, a]);
    }),
  ].map(dropInner);

/** Link: +X along the belt's motion, +Y away from the wheels. */
function link(pitch) {
  const { width, belt, tread } = cfg.track;
  const bar = tread - belt;
  const cleat = box([pitch * 0.34, bar, width], [0, belt + bar / 2, 0], C.track);
  return [box([pitch * 0.93, belt * 2, width * 0.96], [0, 0, 0], C.track), dropBase(cleat)];
}
function dropBase({ geo, color }) {
  const turned = { geo: geo.clone().rotateX(Math.PI / 2), color };
  return { geo: dropInner(turned).geo.rotateX(-Math.PI / 2), color };
}

// --- GLB writing --------------------------------------------------------------------

const out = { nodes: [], meshes: [], accessors: [], bufferViews: [], chunks: [], size: 0 };

function buffer(data, target, accessor) {
  const bytes = Buffer.from(data.buffer);
  out.bufferViews.push({ buffer: 0, byteOffset: out.size, byteLength: bytes.length, target });
  out.accessors.push({ bufferView: out.bufferViews.length - 1, ...accessor });
  const padded = Buffer.concat([bytes, Buffer.alloc(-bytes.length & 3)]);
  out.chunks.push(padded);
  out.size += padded.length;
  return out.accessors.length - 1;
}

/** Merge coloured parts into one mesh, sharing corners of equal place and colour. */
function mesh(name, parts) {
  const seen = new Map();
  const pos = [];
  const col = [];
  const index = [];
  const v = new THREE.Vector3();
  for (const { geo, color } of parts) {
    const p = geo.getAttribute('position');
    const rgb = [color.r, color.g, color.b].map((c) => Math.round(c * 255));
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const key = [...v.toArray().map((c) => Math.round(c * 2e4)), ...rgb].join();
      if (!seen.has(key)) {
        seen.set(key, pos.length / 3);
        pos.push(...v.toArray());
        col.push(...rgb, 255);
      }
      index.push(seen.get(key));
    }
  }
  const axis = (k) => pos.filter((_, i) => i % 3 === k);
  const bound = (f) => [0, 1, 2].map((k) => Math.fround(f(...axis(k))));
  const attributes = {
    POSITION: buffer(Float32Array.from(pos), 34962, { componentType: 5126, count: pos.length / 3, type: 'VEC3', min: bound(Math.min), max: bound(Math.max) }),
    COLOR_0: buffer(Uint8Array.from(col), 34962, { componentType: 5121, normalized: true, count: pos.length / 3, type: 'VEC4' }),
  };
  const indices = buffer(Uint16Array.from(index), 34963, { componentType: 5123, count: index.length, type: 'SCALAR' });
  out.meshes.push({ name, primitives: [{ attributes, indices, material: 0 }] });
  console.log(`${name.padEnd(9)} ${index.length / 3} triangles`);
  return { index: out.meshes.length - 1, triangles: index.length / 3 };
}

function addNode(name, { parts, at, children, extras }) {
  const m = parts && mesh(name, parts);
  out.nodes.push({ name, ...(m && { mesh: m.index }), ...(at && { translation: at }), ...(children && { children }), ...(extras && { extras }) });
  return { id: out.nodes.length - 1, triangles: m?.triangles ?? 0 };
}

const gear = {
  links: LINKS,
  half: cfg.track.half,
  frontX: idlerX,
  rearX: sprocketX,
  endY,
  endR,
  roadX: cfg.wheels.x.map((_, i) => node(`wheel_L_${i}`).translation[0]),
  roadY: node('wheel_L_0').translation[1],
  roadR,
  belt: cfg.track.belt,
  rollerX: cfg.track.rollerX,
  sag: cfg.track.sag / 2,
  tread: cfg.track.tread,
  width: cfg.track.width,
  arm: cfg.suspension.arm,
  armY: cfg.suspension.pivotY,
  droop: cfg.suspension.droop,
  bump: cfg.suspension.bump,
  body: cfg.body,
};

const muzzle = addNode('muzzle', { at: [MUZZLE, 0, 0] });
const barrelNode = addNode('barrel', { parts: barrel(), at: [gunX, gunY, 0], children: [muzzle.id] });
const turretNode = addNode('turret', { parts: turret(), at: [turretX, turretY, 0], children: [barrelNode.id] });
const hullNode = addNode('hull', { parts: hull() });
const linkNode = addNode('link', { parts: link(cfg.track.pitch * (68 / LINKS)) });
const wheelNode = addNode('wheel', { parts: wheel() });
const sprocketNode = addNode('sprocket', { parts: sprocket() });
const idlerNode = addNode('idler', { parts: idler() });
const root = addNode('tank', {
  children: [hullNode, turretNode, linkNode, wheelNode, sprocketNode, idlerNode].map((n) => n.id),
  extras: gear,
});

const json = Buffer.from(
  JSON.stringify({
    asset: { version: '2.0', generator: 'player2 scripts/build-tank.mjs' },
    scene: 0,
    scenes: [{ nodes: [root.id] }],
    nodes: out.nodes,
    meshes: out.meshes,
    materials: [{ name: 'tank', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.85 } }],
    accessors: out.accessors,
    bufferViews: out.bufferViews,
    buffers: [{ byteLength: out.size }],
  }),
);
const text = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
const head = Buffer.alloc(20);
head.write('glTF');
head.writeUInt32LE(2, 4);
head.writeUInt32LE(28 + text.length + out.size, 8);
head.writeUInt32LE(text.length, 12);
head.write('JSON', 16);
const mid = Buffer.alloc(8);
mid.writeUInt32LE(out.size, 0);
mid.write('BIN\0', 4);
fs.writeFileSync(OUT, Buffer.concat([head, text, mid, ...out.chunks]));

const total =
  [barrelNode, turretNode, hullNode].reduce((sum, n) => sum + n.triangles, 0) +
  2 * (LINKS * linkNode.triangles + gear.roadX.length * wheelNode.triangles + sprocketNode.triangles + idlerNode.triangles);
console.log(`whole tank ${total} triangles, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
