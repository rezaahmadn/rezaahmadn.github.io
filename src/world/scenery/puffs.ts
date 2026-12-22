/**
 * puffs.ts — a fixed pool of small chunks for scenery hits: leaves that flutter down
 * and dust that swells and fades by shrinking. One draw call, nothing allocated.
 */

import * as THREE from 'three';

const POOL = 72;
const LEAVES = 14;
const DUST = 9;
const DUST_COLOR = new THREE.Color(0xb9a88a);
const LEAF_COLOR = new THREE.Color(0x7c9c3c);

interface Chunk {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number;
  age: number;
  life: number;
  leaf: boolean;
}

export interface Puffs {
  mesh: THREE.InstancedMesh;
  leaves(x: number, y: number, z: number, spread: number, tint: readonly [number, number, number]): void;
  dust(x: number, y: number, z: number, spread: number): void;
  update(dt: number): void;
}

const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export function createPuffs(): Puffs {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }),
    POOL,
  );
  mesh.name = 'scenery-puffs';
  mesh.frustumCulled = false;
  mesh.visible = false;
  _m.makeScale(0, 0, 0);
  for (let i = 0; i < POOL; i++) {
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, DUST_COLOR);
  }
  const chunks: Chunk[] = Array.from({ length: POOL }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, age: 1, life: 0, leaf: false,
  }));
  let next = 0;

  // Purely visual, so Math.random is fine here.
  const wide = (r: number): number => (Math.random() * 2 - 1) * r;

  function spawn(x: number, y: number, z: number, spread: number, leaf: boolean, color: THREE.Color): void {
    const c = chunks[next];
    c.x = x + wide(spread);
    c.y = y + wide(spread * 0.5);
    c.z = z + wide(spread);
    c.vx = (c.x - x) * 1.2 + wide(0.8);
    c.vz = (c.z - z) * 1.2 + wide(0.8);
    c.vy = leaf ? 1 + Math.random() * 2.2 : 0.5 + Math.random() * 0.7;
    c.size = leaf ? 0.09 + Math.random() * 0.1 : 0.22 + Math.random() * 0.22;
    c.life = leaf ? 1 + Math.random() * 0.7 : 0.6 + Math.random() * 0.5;
    c.age = 0;
    c.leaf = leaf;
    mesh.setColorAt(next, color);
    mesh.instanceColor!.needsUpdate = true;
    next = (next + 1) % POOL;
  }

  return {
    mesh,
    leaves(x, y, z, spread, tint) {
      _c.copy(LEAF_COLOR);
      _c.setRGB(_c.r * tint[0], _c.g * tint[1], _c.b * tint[2]);
      for (let i = 0; i < LEAVES; i++) spawn(x, y, z, spread, true, _c);
    },
    dust(x, y, z, spread) {
      for (let i = 0; i < DUST; i++) spawn(x, y, z, spread, false, DUST_COLOR);
    },
    update(dt) {
      let alive = false;
      for (let i = 0; i < POOL; i++) {
        const c = chunks[i];
        if (c.age >= c.life) continue;
        alive = true;
        c.age += dt;
        const t = Math.min(1, c.age / c.life);
        const drag = Math.exp(-(c.leaf ? 1.6 : 2.6) * dt);
        c.vx *= drag;
        c.vz *= drag;
        c.vy = c.leaf ? Math.max(-1.6, c.vy - 5 * dt) : c.vy * drag;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        const size = c.size * (c.leaf ? 1 - t * t : Math.sin(Math.PI * Math.sqrt(t)));
        const roll = c.age * (c.leaf ? 6 : 1) + i;
        _q.setFromEuler(_e.set(roll, roll * 0.7, 0));
        _m.compose(_p.set(c.x, c.y, c.z), _q, _s.set(size, size * (c.leaf ? 0.3 : 1), size));
        mesh.setMatrixAt(i, _m);
      }
      if (alive) mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = alive;
    },
  };
}
