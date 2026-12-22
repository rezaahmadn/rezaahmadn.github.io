/**
 * batch.ts — draws every prop of one model with one InstancedMesh.
 *
 * Each frame the mesh is filled with only the props in view, so the cost follows what is
 * on screen and not the size of the world. A slot is written again only when another
 * prop takes it or its prop has moved.
 */

import * as THREE from 'three';
import type { SceneryMaterials } from './models';
import type { LiveProp } from './prop';

export interface Batch {
  mesh: THREE.InstancedMesh;
  fill(inView: (p: LiveProp) => boolean): void;
}

export interface BatchSpec {
  name: string;
  geometry: THREE.BufferGeometry;
  look: SceneryMaterials;
  members: readonly LiveProp[];
  /** Attributes per instance besides matrix and colour, with their sizes. */
  attributes: Readonly<Record<string, number>>;
  /** Whether this mesh is the one that shows the prop now. */
  shows(p: LiveProp): boolean;
  /** Write slot `n`; the colour is already done. */
  write(p: LiveProp, n: number, mesh: THREE.InstancedMesh, attributes: Readonly<Record<string, THREE.InstancedBufferAttribute>>): void;
}

export function createBatch({ name, geometry, look, members, attributes, shows, write }: BatchSpec): Batch {
  const mesh = new THREE.InstancedMesh(geometry, look.material, members.length);
  mesh.name = name;
  const extra: Record<string, THREE.InstancedBufferAttribute> = {};
  for (const [key, size] of Object.entries(attributes)) {
    extra[key] = new THREE.InstancedBufferAttribute(new Float32Array(members.length * size), size);
    extra[key].setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(key, extra[key]);
  }
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(members.length * 3), 3);
  tint.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = tint;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.customDepthMaterial = look.depth;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // its instances are culled one by one
  mesh.count = 0;

  const slots: Array<LiveProp | null> = members.map(() => null);
  const buffers = [mesh.instanceMatrix, tint, ...Object.values(extra)];

  return {
    mesh,
    fill(inView) {
      let n = 0;
      let written = false;
      for (const p of members) {
        if (!shows(p) || !inView(p)) continue;
        if (slots[n] !== p || p.dirty) {
          tint.setXYZ(n, p.tint[0], p.tint[1], p.tint[2]);
          write(p, n, mesh, extra);
          slots[n] = p;
          written = true;
        }
        n++;
      }
      for (let i = n; i < mesh.count; i++) slots[i] = null;
      mesh.count = n;
      // Seen by the first render even when empty, so its shader is ready before anything breaks.
      mesh.visible = n > 0;
      if (written) for (const b of buffers) b.needsUpdate = true;
    },
  };
}
