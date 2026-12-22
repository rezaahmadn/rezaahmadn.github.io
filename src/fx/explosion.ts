/**
 * fx/explosion.ts — pooled, texture-free effects (PRD §6).
 *
 *   muzzleFlash(pos, dir)      a spiky flash, a glow and a short puff of smoke
 *   groundExplosion(pos)       fireball that cools to smoke, clods of earth, sparks
 *   splash(pos)                droplets and an expanding ring on the water
 *   spawnWakeRing(pos)         the ring alone, for the wading tank
 *   dust(pos, vx, vz, size)    one puff thrown up by a track
 *
 * Three instanced meshes carry every flying bit: solid ones (earth, water), soft
 * see-through ones (smoke, dust) and hot unlit ones (fire, sparks). Any number of
 * effects costs those three draw calls plus one per ring or flash on screen. Bits
 * leave by shrinking, soft ones also by fading. There are no point lights: switching one on would recompile every
 * lit material mid-game.
 *
 * Everything is created up front. A full pool drops the effect (cosmetic only).
 */

import * as THREE from 'three';
import { CAMERA_OFFSET, MUZZLE_FLASH_MS, EXPLOSION_LIFETIME, WATER_LEVEL, SHELL_GRAVITY } from '../config';
import type { FXSystem } from '../types';

const SOLID_POOL = 96;
const SOFT_POOL = 128;
const HOT_POOL = 64;
const RING_POOL = 16;
const FLASH_POOL = 2;
const GLOW_POOL = 4;

const SMOKE = new THREE.Color(0xa39c92);
const SMOKE_DARK = new THREE.Color(0x4a433c);
const GUN_SMOKE = new THREE.Color(0xfff6e4);
const GUN_SMOKE_END = new THREE.Color(0xd9d2c4);
const DUST = new THREE.Color(0xecd9b0);
const DUST_END = new THREE.Color(0xdcc99c);
const EARTH = new THREE.Color(0x5f4a2e);
const EARTH_DARK = new THREE.Color(0x3b2f20);
const FIRE_CORE = new THREE.Color(0xffe98a);
const FIRE_EDGE = new THREE.Color(0xff7a22);
const FIRE_END = new THREE.Color(0x4a2c1e);
const SPARK = new THREE.Color(0xffb347);
const SPARK_END = new THREE.Color(0xd8431c);
const DROPLET = new THREE.Color(0xd3ecf5);
const DROPLET_END = new THREE.Color(0x8fc4d6);
const RING = new THREE.Color(0xffffff);

const FLASH_S = MUZZLE_FLASH_MS / 1000;
const RING_S = 0.8;
const FORWARD = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

export interface FX extends FXSystem {
  /** Expanding white surface ring reused for the tank's wading wake (PRD §6.3). */
  spawnWakeRing(pos: THREE.Vector3): void;
  /** A puff of dust at `pos` drifting along (vx, vz). */
  dust(pos: THREE.Vector3, vx: number, vz: number, size: number): void;
}

interface Bit {
  /** Starts below zero for a bit that should appear late. */
  age: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  /** Fraction of speed lost per second. */
  drag: number;
  rot: THREE.Quaternion;
  spinAxis: THREE.Vector3;
  spin: number;
  /** Opacity at its thickest; only soft bits show it. */
  alpha: number;
  size: number;
  /** Share of its life a bit spends growing to `size`; it shrinks for the rest. */
  grow: number;
  from: THREE.Color;
  to: THREE.Color;
}

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** Lit material whose instances each have their own opacity, from the `alpha` attribute. */
function softMaterial(): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, emissive: 0x4a4238 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float alpha;\nvarying float vAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = alpha;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlpha;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
  };
  return material;
}

/** A fixed set of bits drawn as one instanced mesh; the live ones come first. */
function createBits(scene: THREE.Scene, material: THREE.Material, capacity: number, detail = 0) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('alpha', alpha);
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  // Starts visible but empty: the frame drawn behind the curtains compiles its shader.
  mesh.count = 0;
  scene.add(mesh);

  const bits: Bit[] = Array.from({ length: capacity }, () => ({
    age: 0,
    life: 1,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    gravity: 0,
    drag: 0,
    rot: new THREE.Quaternion(),
    spinAxis: new THREE.Vector3(),
    spin: 0,
    alpha: 1,
    size: 1,
    grow: 0,
    from: new THREE.Color(),
    to: new THREE.Color(),
  }));
  let live = 0;

  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const color = new THREE.Color();

  function spawn(pos: THREE.Vector3, life: number, size: number, grow: number, from: THREE.Color, to: THREE.Color): Bit | null {
    if (live === capacity) return null;
    const b = bits[live++];
    b.age = 0;
    b.life = life;
    b.size = size;
    b.grow = grow;
    b.pos.copy(pos);
    b.vel.set(0, 0, 0);
    b.alpha = 1;
    b.gravity = 0;
    b.drag = 0;
    b.spinAxis.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
    b.rot.setFromAxisAngle(b.spinAxis, rand(0, 6));
    b.spin = rand(-2, 2);
    b.from.copy(from);
    b.to.copy(to);
    return b;
  }

  function update(dt: number): void {
    for (let i = 0; i < live; i++) {
      const b = bits[i];
      b.age += dt;
      if (b.age >= b.life) {
        live--;
        bits[i] = bits[live];
        bits[live] = b;
        i--;
        continue;
      }
      if (b.age < 0) {
        mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
        continue;
      }
      const t = b.age / b.life;
      b.vel.y += b.gravity * dt;
      b.vel.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      b.pos.addScaledVector(b.vel, dt);
      b.rot.premultiply(turn.setFromAxisAngle(b.spinAxis, b.spin * dt));
      const rise = b.grow > 0 ? Math.min(1, t / b.grow) : 1;
      const fall = Math.max(0, (t - b.grow) / (1 - b.grow));
      const size = b.size * (0.35 + 0.65 * rise * (2 - rise)) * (1 - fall * fall);
      mesh.setMatrixAt(i, matrix.compose(b.pos, b.rot, scale.setScalar(Math.max(size, 1e-3))));
      mesh.setColorAt(i, color.copy(b.from).lerp(b.to, t));
      alpha.setX(i, b.alpha * (1 - fall));
    }
    mesh.count = live;
    mesh.visible = live > 0;
    if (live > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      alpha.needsUpdate = true;
    }
  }

  return { spawn, update };
}

/** Unlit cones: a long one down the line of fire (+X) and one out of each side of the brake. */
function flashGeometry(): THREE.BufferGeometry {
  const spikes: Array<[angle: number, length: number, radius: number]> = [
    [0, 1.9, 0.3],
    [1.25, 0.95, 0.2],
    [-1.25, 0.95, 0.2],
    [0.55, 1.1, 0.18],
    [-0.55, 1.1, 0.18],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (const [angle, length, radius] of spikes) {
    const cone = new THREE.ConeGeometry(radius, length, 5, 1, true).toNonIndexed();
    cone.translate(0, length / 2, 0).rotateZ(-Math.PI / 2).rotateY(angle);
    const p = cone.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      c.copy(FIRE_CORE).lerp(FIRE_EDGE, Math.min(1, v.length() / length));
      pos.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}

/** A disc that is bright in the middle and falls off to black (nothing, when added) at its rim. */
function glowGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(0, 1, 24, 6);
  const p = geo.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const edge = 1 - Math.min(1, Math.hypot(p.getX(i), p.getY(i)));
    c.copy(FIRE_EDGE).multiplyScalar(edge * edge).toArray(col, i * 3);
  }
  return geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

interface Timed {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  age: number;
  life: number;
  size: number;
  fade: number;
}

export function createFX(scene: THREE.Scene): FX {
  const solid = createBits(scene, new THREE.MeshLambertMaterial({ flatShading: true }), SOLID_POOL);
  const soft = createBits(scene, softMaterial(), SOFT_POOL, 1);
  const hot = createBits(scene, new THREE.MeshBasicMaterial(), HOT_POOL);

  const pool = (count: number, geo: THREE.BufferGeometry, make: () => THREE.MeshBasicMaterial): Timed[] =>
    Array.from({ length: count }, () => {
      const mesh = new THREE.Mesh(geo, make());
      mesh.frustumCulled = false;
      scene.add(mesh);
      // Drawn once at zero size, for the same reason as the bits; the first update hides it.
      mesh.scale.setScalar(0);
      return { mesh, age: 0, life: 0, size: 1, fade: 1 };
    });

  const rings = pool(
    RING_POOL,
    new THREE.RingGeometry(0.55, 0.8, 28).rotateX(-Math.PI / 2),
    () => new THREE.MeshBasicMaterial({ color: RING, transparent: true, depthWrite: false }),
  );
  const flashes = pool(
    FLASH_POOL,
    flashGeometry(),
    () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }),
  );
  const glows = pool(
    GLOW_POOL,
    glowGeometry(),
    () =>
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
  );
  // The camera never turns, so a glow can face it once and for all.
  const toCamera = new THREE.Vector3(CAMERA_OFFSET.x, CAMERA_OFFSET.y, CAMERA_OFFSET.z).normalize();
  for (const g of glows) g.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), toCamera);

  const at = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const side = new THREE.Vector3();

  function start(items: Timed[], pos: THREE.Vector3, life: number, size: number, fade: number): Timed | null {
    for (const item of items) {
      if (item.mesh.visible) continue;
      item.age = 0;
      item.life = life;
      item.size = size;
      item.fade = fade;
      item.mesh.position.copy(pos);
      item.mesh.visible = true;
      return item;
    }
    return null;
  }

  function muzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3): void {
    aim.copy(dir).normalize();
    side.crossVectors(aim, UP).normalize();
    start(flashes, pos, FLASH_S, rand(0.9, 1.1), 1)?.mesh.quaternion.setFromUnitVectors(FORWARD, aim);
    start(glows, at.copy(pos).addScaledVector(aim, 0.5), FLASH_S * 1.6, 2.4, 0.9);

    for (let i = 0; i < 8; i++) {
      const puff = soft.spawn(
        at.copy(pos).addScaledVector(aim, 0.1 + i * 0.13),
        rand(0.5, 0.95),
        rand(0.28, 0.48),
        0.3,
        GUN_SMOKE,
        GUN_SMOKE_END,
      );
      if (!puff) break;
      // The first ones leave sideways through the brake, the rest follow the shell.
      if (i < 4) puff.vel.copy(side).multiplyScalar(i % 2 ? rand(2, 3.4) : rand(-3.4, -2)).addScaledVector(aim, -0.4);
      else puff.vel.copy(aim).multiplyScalar(rand(2, 5));
      puff.vel.y += rand(0.2, 0.7);
      puff.alpha = 0.7;
      puff.drag = 4;
      puff.gravity = 1.6;
    }
  }

  function groundExplosion(pos: THREE.Vector3): void {
    start(glows, at.copy(pos).setY(pos.y + 0.6), 0.22, 3.4, 0.85);

    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rand(-0.3, 0.3);
      const reach = i < 2 ? 0 : 1;
      at.set(pos.x + Math.cos(a) * 0.35 * reach, pos.y + rand(0.2, 0.7), pos.z + Math.sin(a) * 0.35 * reach);
      const ball = hot.spawn(at, rand(0.4, 0.62) * (EXPLOSION_LIFETIME / 0.7), i < 2 ? 0.95 : rand(0.45, 0.8), 0.25, i % 3 ? FIRE_EDGE : FIRE_CORE, i % 3 ? FIRE_END : FIRE_EDGE);
      if (!ball) break;
      ball.vel.set(Math.cos(a) * 3.2 * reach, rand(1.2, 3.4), Math.sin(a) * 3.2 * reach);
      ball.drag = 3.5;
    }
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rand(-0.3, 0.3);
      at.set(pos.x + Math.cos(a) * 0.5, pos.y + rand(0.3, 1.1), pos.z + Math.sin(a) * 0.5);
      const puff = soft.spawn(at, rand(0.8, 1.5), rand(0.35, 0.8), 0.35, SMOKE_DARK, SMOKE);
      if (!puff) break;
      puff.age = -rand(0.12, 0.3);
      puff.vel.set(Math.cos(a) * rand(0.6, 1.8), rand(1.6, 3.2), Math.sin(a) * rand(0.6, 1.8));
      puff.drag = 1.4;
      puff.alpha = 0.75;
    }
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2);
      const out = rand(2, 5.5);
      const clod = solid.spawn(pos, rand(0.55, 0.95), rand(0.1, 0.24), 0, i % 2 ? EARTH : EARTH_DARK, EARTH_DARK);
      if (!clod) break;
      clod.vel.set(Math.cos(a) * out, rand(4, 8.5), Math.sin(a) * out);
      clod.gravity = SHELL_GRAVITY * 1.8;
      clod.spin = rand(-12, 12);
    }
    for (let i = 0; i < 10; i++) {
      const a = rand(0, Math.PI * 2);
      const out = rand(4, 8);
      const spark = hot.spawn(pos, rand(0.3, 0.6), rand(0.05, 0.1), 0, SPARK, SPARK_END);
      if (!spark) break;
      spark.vel.set(Math.cos(a) * out, rand(3, 8), Math.sin(a) * out);
      spark.gravity = SHELL_GRAVITY;
    }
  }

  function splash(pos: THREE.Vector3): void {
    at.set(pos.x, WATER_LEVEL + 0.05, pos.z);
    for (let i = 0; i < 16; i++) {
      const a = rand(0, Math.PI * 2);
      // A tall column in the middle, a wide crown round it.
      const out = i < 6 ? rand(0.2, 0.8) : rand(1.6, 3.6);
      const drop = solid.spawn(at, rand(0.55, 0.95), i < 6 ? rand(0.2, 0.34) : rand(0.1, 0.2), 0, DROPLET, DROPLET_END);
      if (!drop) break;
      drop.vel.set(Math.cos(a) * out, i < 6 ? rand(5, 9) : rand(3, 6), Math.sin(a) * out);
      drop.gravity = SHELL_GRAVITY * 1.6;
    }
    start(rings, at.setY(WATER_LEVEL + 0.02), RING_S, 4.5, 0.9);
  }

  function spawnWakeRing(pos: THREE.Vector3): void {
    start(rings, at.set(pos.x, WATER_LEVEL + 0.02, pos.z), RING_S, 2.2, 0.5);
  }

  function dust(pos: THREE.Vector3, vx: number, vz: number, size: number): void {
    at.set(pos.x + rand(-0.28, 0.28), pos.y + rand(-0.1, 0.2), pos.z + rand(-0.28, 0.28));
    const puff = soft.spawn(at, rand(0.4, 1.1), size * rand(0.5, 1.35), 0.5, DUST, DUST_END);
    if (!puff) return;
    puff.vel.set(vx + rand(-0.7, 0.7), rand(0.4, 1.3), vz + rand(-0.7, 0.7));
    puff.drag = 2;
    puff.alpha = 0.42;
  }

  /** Age a pool; `pose` gets each live item and its progress from 0 to 1. */
  function advance(items: Timed[], dt: number, pose: (item: Timed, t: number) => void): void {
    for (const item of items) {
      if (!item.mesh.visible) continue;
      item.age += dt;
      if (item.age >= item.life) item.mesh.visible = false;
      else pose(item, item.age / item.life);
    }
  }
  const poseRing = (r: Timed, t: number): void => {
    r.mesh.scale.setScalar(0.4 + (r.size - 0.4) * t);
    r.mesh.material.opacity = r.fade * (1 - t);
  };
  const poseFlash = (f: Timed, t: number): void => {
    f.mesh.scale.setScalar(f.size * (0.7 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.2))));
  };
  const poseGlow = (g: Timed, t: number): void => {
    g.mesh.scale.setScalar(g.size * (0.8 + 0.2 * t));
    g.mesh.material.opacity = g.fade * (1 - t);
  };

  function update(dt: number): void {
    solid.update(dt);
    soft.update(dt);
    hot.update(dt);
    advance(rings, dt, poseRing);
    advance(flashes, dt, poseFlash);
    advance(glows, dt, poseGlow);
  }

  return { muzzleFlash, groundExplosion, splash, spawnWakeRing, dust, update };
}
