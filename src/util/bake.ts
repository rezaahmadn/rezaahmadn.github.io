/**
 * bake.ts — collapse a multi-mesh static model into ONE vertex-coloured mesh.
 *
 * The hand-modelled GLBs export one mesh per part (a tree is up to 36 meshes,
 * a building ~50), and every mesh is its own draw call — twice once it casts a
 * shadow. Their materials are all plain, untextured MeshStandardMaterials, so
 * each material colour can move into a per-vertex `color` attribute and every
 * part can share one material: the model then costs a single draw call.
 *
 * Only for static models: animated nodes (the tank) and the terrain/water stay
 * as loaded.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One material for every baked model (the GLBs use roughness 0.8–1, metalness 0). */
export const BAKED_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
  metalness: 0,
});
BAKED_MATERIAL.name = 'baked-vertex-colors';

const WHITE = new THREE.Color(1, 1, 1);

function materialColor(material: THREE.Material | THREE.Material[]): THREE.Color {
  const m = Array.isArray(material) ? material[0] : material;
  const c = (m as THREE.MeshStandardMaterial | undefined)?.color;
  return c instanceof THREE.Color ? c : WHITE;
}

function flipWinding(geo: THREE.BufferGeometry): void {
  for (const name of ['position', 'normal']) {
    const attr = geo.getAttribute(name);
    if (!attr) continue;
    for (let i = 0; i + 2 < attr.count; i += 3) {
      const x = attr.getX(i + 1);
      const y = attr.getY(i + 1);
      const z = attr.getZ(i + 1);
      attr.setXYZ(i + 1, attr.getX(i + 2), attr.getY(i + 2), attr.getZ(i + 2));
      attr.setXYZ(i + 2, x, y, z);
    }
  }
}

/**
 * Bake every mesh under `root` into one geometry, in `root`'s local space, with
 * each part's material colour written per vertex. Returns a group holding the
 * single merged mesh (so callers can keep treating it as a model root).
 */
export function bakeStatic(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const parts: THREE.BufferGeometry[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const src = obj.geometry as THREE.BufferGeometry;
    if (!src.getAttribute('position')) return;

    const geo = src.index ? src.toNonIndexed() : src.clone();
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    }
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    geo.clearGroups();
    local.multiplyMatrices(toRoot, obj.matrixWorld);
    geo.applyMatrix4(local);
    // A mirroring transform flips triangle winding; swap two corners back so
    // front faces stay front faces under backface culling.
    if (local.determinant() < 0) flipWinding(geo);

    const color = materialColor(obj.material);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geo);
  });

  const out = new THREE.Group();
  out.name = `${root.name || 'model'}-baked`;
  if (parts.length === 0) return out;

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error(`[bake] could not merge "${root.name}"`);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();

  const mesh = new THREE.Mesh(merged, BAKED_MATERIAL);
  mesh.name = out.name;
  out.add(mesh);
  return out;
}
