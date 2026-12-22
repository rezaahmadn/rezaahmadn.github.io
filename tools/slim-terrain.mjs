/**
 * slim-terrain.mjs — 3dassets/low-poly-terrain.glb → public/assets/low-poly-terrain.glb
 *
 * The Blender export stores every triangle corner with a normal and a UV. The
 * game shades flat and paints the ground itself, so only the shape is needed:
 * grass and sand become one welded 'terrain' mesh, 'water' keeps its positions.
 * Positions stay exact 32-bit floats because site placement for a seed depends
 * on the sampled heights.
 *
 *   node tools/slim-terrain.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const glb = readFileSync(`${root}3dassets/low-poly-terrain.glb`);
const jsonLength = glb.readUInt32LE(12);
const src = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
const binStart = 20 + jsonLength + 8;

function read(accessorIndex) {
  const a = src.accessors[accessorIndex];
  const start = binStart + src.bufferViews[a.bufferView].byteOffset + (a.byteOffset ?? 0);
  const Type = a.componentType === 5126 ? Float32Array : Uint16Array;
  const length = a.count * (a.type === 'VEC3' ? 3 : 1);
  return new Type(glb.buffer.slice(glb.byteOffset + start, glb.byteOffset + start + length * Type.BYTES_PER_ELEMENT));
}

/** One mesh from all of `name`'s primitives, sharing vertices at the same position. */
function weld(name) {
  const ids = new Map();
  const positions = [];
  const indices = [];
  for (const prim of src.meshes.find((m) => m.name === name).primitives) {
    const p = read(prim.attributes.POSITION);
    for (const i of read(prim.indices)) {
      const xyz = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
      const key = xyz.join();
      if (!ids.has(key)) {
        ids.set(key, ids.size);
        positions.push(...xyz);
      }
      indices.push(ids.get(key));
    }
  }
  return { name, positions: new Float32Array(positions), indices: new Uint16Array(indices) };
}

const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
const chunks = [];
let offset = 0;

function addAccessor(array, type, target, extra) {
  const bytes = Buffer.alloc(Math.ceil(array.byteLength / 4) * 4);
  Buffer.from(array.buffer).copy(bytes);
  out.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: array.byteLength, target });
  const componentType = array instanceof Float32Array ? 5126 : 5123;
  out.accessors.push({ bufferView: out.bufferViews.length - 1, componentType, count: array.length / (type === 'VEC3' ? 3 : 1), type, ...extra });
  chunks.push(bytes);
  offset += bytes.length;
  return out.accessors.length - 1;
}

for (const { name, positions, indices } of [weld('terrain'), weld('water')]) {
  const axis = (k) => positions.filter((_, i) => i % 3 === k);
  const min = [0, 1, 2].map((k) => Math.min(...axis(k)));
  const max = [0, 1, 2].map((k) => Math.max(...axis(k)));
  const POSITION = addAccessor(positions, 'VEC3', 34962, { min, max });
  out.meshes.push({ name, primitives: [{ attributes: { POSITION }, indices: addAccessor(indices, 'SCALAR', 34963) }] });
  out.nodes.push({ mesh: out.meshes.length - 1, name });
  out.scenes[0].nodes.push(out.nodes.length - 1);
}
out.buffers.push({ byteLength: offset });

const json = Buffer.from(JSON.stringify(out));
const paddedJson = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const chunkHeader = (length, type) => {
  const h = Buffer.alloc(8);
  h.writeUInt32LE(length, 0);
  h.writeUInt32LE(type, 4);
  return h;
};
const body = Buffer.concat([chunkHeader(paddedJson.length, 0x4e4f534a), paddedJson, chunkHeader(offset, 0x004e4942), ...chunks]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + body.length, 8);
writeFileSync(`${root}public/assets/low-poly-terrain.glb`, Buffer.concat([header, body]));
for (const m of out.meshes) {
  const { attributes, indices } = m.primitives[0];
  console.log(m.name, out.accessors[attributes.POSITION].count, 'vertices', out.accessors[indices].count / 3, 'triangles');
}
console.log(12 + body.length, 'bytes');
