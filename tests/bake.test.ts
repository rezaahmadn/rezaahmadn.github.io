import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { bakeStatic, BAKED_MATERIAL } from '../src/util/bake';
import { loadGlb } from './helpers/glb';

function countMeshes(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) n++;
  });
  return n;
}

describe('bakeStatic (one draw call per static model)', () => {
  it('merges differently-coloured parts into one vertex-coloured mesh', () => {
    const root = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x0000ff });
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), red);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blue);
    b.position.set(3, 0, 0);
    root.add(a, b);

    const baked = bakeStatic(root);
    expect(countMeshes(baked)).toBe(1);
    const mesh = baked.children[0] as THREE.Mesh;
    expect(mesh.material).toBe(BAKED_MATERIAL);

    const color = mesh.geometry.getAttribute('color');
    const reds = new Set<number>();
    for (let i = 0; i < color.count; i++) reds.add(Math.round(color.getX(i)));
    expect([...reds].sort()).toEqual([0, 1]); // both red and blue parts survive

    const before = new THREE.Box3().setFromObject(root);
    const after = new THREE.Box3().setFromObject(baked);
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-6);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-6);
  });

  it('keeps a real GLB in the same place with the same triangle count', async () => {
    const house = await loadGlb('low-poly-house.glb');
    let tris = 0;
    house.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const g = o.geometry as THREE.BufferGeometry;
        tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      }
    });
    const before = new THREE.Box3().setFromObject(house, true); // exact, per vertex

    const baked = bakeStatic(house);
    const mesh = baked.children[0] as THREE.Mesh;
    expect(countMeshes(house)).toBeGreaterThan(10);
    expect(countMeshes(baked)).toBe(1);
    expect(mesh.geometry.getAttribute('position').count / 3).toBe(tris);

    const after = new THREE.Box3().setFromObject(baked);
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-4);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-4);
  });
});
