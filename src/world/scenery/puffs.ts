/**
 * puffs.ts — a fixed pool of small chunks for scenery hits: leaves that flutter down,
 * dust that swells and fades by shrinking, sparks off armour. One draw call, nothing
 * allocated.
 */

import * as THREE from 'three';

const POOL = 200;

interface Style {
  color: THREE.Color;
  count: number;
  /** Smallest size and how much is added at random. */
  size: readonly [number, number];
  life: readonly [number, number];
  /** Speed up, and how much is added at random. */
  rise: readonly [number, number];
  /** Speed outward: per unit from the middle, and at random. */
  blow: readonly [number, number];
  drag: number;
  gravity: number;
  /** Swells and shrinks; the others only shrink. */
  swells: boolean;
  /** Thickness against width. */
  flat: number;
}

const LEAF: Style = { color: new THREE.Color(0x7c9c3c), count: 14, size: [0.09, 0.1], life: [1, 0.7], rise: [1, 2.2], blow: [1.2, 0.8], drag: 1.6, gravity: 5, swells: false, flat: 0.3 };
const DUST: Style = { color: new THREE.Color(0xb9a88a), count: 9, size: [0.22, 0.22], life: [0.6, 0.5], rise: [0.5, 0.7], blow: [1.2, 0.8], drag: 2.6, gravity: 0, swells: true, flat: 1 };
const CLOUD: Style = { color: new THREE.Color(0xcbbca2), count: 9, size: [0.26, 0.42], life: [0.8, 1], rise: [0.3, 1], blow: [1.7, 0.9], drag: 1.7, gravity: 0, swells: true, flat: 1 };
const SPARK: Style = { color: new THREE.Color(0xffc861), count: 10, size: [0.05, 0.05], life: [0.25, 0.3], rise: [1.5, 3], blow: [2, 3.4], drag: 1.2, gravity: 12, swells: false, flat: 1 };

interface Chunk {
  style: Style;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number;
  age: number;
  life: number;
}

export interface Puffs {
  mesh: THREE.InstancedMesh;
  leaves(x: number, y: number, z: number, spread: number, tint: readonly [number, number, number]): void;
  dust(x: number, y: number, z: number, spread: number): void;
  /** Bigger and slower than dust: what a falling building throws up. */
  cloud(x: number, y: number, z: number, spread: number, count?: number): void;
  sparks(x: number, y: number, z: number): void;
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
    new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, transparent: true, opacity: 0.66, emissive: 0x2f2a22 }),
    POOL,
  );
  mesh.name = 'scenery-puffs';
  mesh.frustumCulled = false;
  _m.makeScale(0, 0, 0);
  for (let i = 0; i < POOL; i++) {
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, DUST.color);
  }
  const chunks: Chunk[] = Array.from({ length: POOL }, () => ({
    style: DUST, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, age: 1, life: 0,
  }));
  let next = 0;

  // Purely visual, so Math.random is fine here.
  const wide = (r: number): number => (Math.random() * 2 - 1) * r;
  const within = ([least, more]: readonly [number, number]): number => least + Math.random() * more;

  function burst(style: Style, x: number, y: number, z: number, spread: number, color: THREE.Color, count = style.count): void {
    for (let i = 0; i < count; i++) {
      const c = chunks[next];
      c.style = style;
      c.x = x + wide(spread);
      c.y = y + wide(spread * 0.5);
      c.z = z + wide(spread);
      c.vx = (c.x - x) * style.blow[0] + wide(style.blow[1]);
      c.vz = (c.z - z) * style.blow[0] + wide(style.blow[1]);
      c.vy = within(style.rise);
      c.size = within(style.size);
      c.life = within(style.life);
      c.age = 0;
      mesh.setColorAt(next, color);
      next = (next + 1) % POOL;
    }
    mesh.instanceColor!.needsUpdate = true;
  }

  return {
    mesh,
    leaves(x, y, z, spread, tint) {
      _c.setRGB(LEAF.color.r * tint[0], LEAF.color.g * tint[1], LEAF.color.b * tint[2]);
      burst(LEAF, x, y, z, spread, _c);
    },
    dust: (x, y, z, spread) => burst(DUST, x, y, z, spread, DUST.color),
    cloud: (x, y, z, spread, count) => burst(CLOUD, x, y, z, spread, CLOUD.color, count),
    sparks: (x, y, z) => burst(SPARK, x, y, z, 0.15, SPARK.color),
    update(dt) {
      let alive = false;
      for (let i = 0; i < POOL; i++) {
        const c = chunks[i];
        if (c.age >= c.life) continue;
        alive = true;
        const { style } = c;
        c.age += dt;
        const t = Math.min(1, c.age / c.life);
        const drag = Math.exp(-style.drag * dt);
        c.vx *= drag;
        c.vz *= drag;
        c.vy = style.gravity > 0 ? Math.max(style === LEAF ? -1.6 : -20, c.vy - style.gravity * dt) : c.vy * drag;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        const size = c.size * (style.swells ? Math.sin(Math.PI * Math.sqrt(t)) : 1 - t * t);
        const roll = c.age * (style.swells ? 1 : 6) + i;
        _q.setFromEuler(_e.set(roll, roll * 0.7, 0));
        _m.compose(_p.set(c.x, c.y, c.z), _q, _s.set(size, size * style.flat, size));
        mesh.setMatrixAt(i, _m);
      }
      if (alive) mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = alive;
    },
  };
}
