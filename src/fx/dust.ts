/**
 * fx/dust.ts — the low haze the tracks stir up. One instanced draw call.
 *
 * A puff is a flat patch lying just over the ground, thick in the middle and gone
 * before its uneven rim, so no outline shows. It starts small, spreads, and is
 * mostly faded by the time it is wide.
 */

import * as THREE from 'three';

const POOL = 48;
const SAND = new THREE.Color(0xe6cf9c);
/** Height above the ground, and how far the shader draws it toward the camera so slopes do not cut it. */
const LIFT = 0.12;
const NEARER = 0.7;
/** Share of its life in which a puff thickens; it thins out over the rest. */
const RISE = 0.12;

interface Puff {
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  size: number;
  yaw: number;
  alpha: number;
}

export interface Dust {
  /** A puff at (x, y, z) drifting along (vx, vz) and spreading to `size` across. */
  spawn(x: number, y: number, z: number, vx: number, vz: number, size: number, alpha: number): void;
  update(dt: number): void;
}

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

function dustMaterial(): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ color: SAND, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float alpha;\nvarying float vAlpha;\nvarying vec2 vPatch;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = alpha;\nvPatch = position.xz;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 nearer = projectionMatrix * (mvPosition + vec4(0.0, 0.0, ${NEARER.toFixed(1)}, 0.0));
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlpha;\nvarying vec2 vPatch;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float turn = atan(vPatch.y, vPatch.x);
        float reach = length(vPatch) * (1.12 + 0.12 * sin(turn * 3.0) + 0.08 * sin(turn * 5.0 + 1.0));
        float body = max(0.0, 1.0 - reach * reach);
        diffuseColor.a *= vAlpha * body * body;`,
      );
  };
  return material;
}

export function createDust(scene: THREE.Scene): Dust {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('alpha', alpha);
  const mesh = new THREE.InstancedMesh(geometry, dustMaterial(), POOL);
  mesh.name = 'dust';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0; // visible but empty at first, so the opening frame compiles it
  scene.add(mesh);

  const puffs: Puff[] = Array.from({ length: POOL }, () => ({
    age: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, size: 1, yaw: 0, alpha: 0,
  }));
  let live = 0;
  const matrix = new THREE.Matrix4();

  function spawn(x: number, y: number, z: number, vx: number, vz: number, size: number, strength: number): void {
    if (live === POOL) return;
    const p = puffs[live++];
    p.age = 0;
    p.life = rand(0.8, 1.2);
    p.x = x + rand(-0.15, 0.15);
    p.y = y + LIFT;
    p.z = z + rand(-0.15, 0.15);
    p.vx = vx + rand(-0.3, 0.3);
    p.vz = vz + rand(-0.3, 0.3);
    p.size = size * rand(0.8, 1.2);
    p.yaw = rand(0, Math.PI * 2);
    p.alpha = strength;
  }

  function update(dt: number): void {
    for (let i = 0; i < live; i++) {
      const p = puffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        puffs[i--] = puffs[--live];
        puffs[live] = p;
        continue;
      }
      const t = p.age / p.life;
      p.x += p.vx * (1 - t) * dt;
      p.z += p.vz * (1 - t) * dt;
      const size = p.size * (0.3 + 0.7 * t * (2 - t));
      const c = Math.cos(p.yaw) * size;
      const s = Math.sin(p.yaw) * size;
      matrix.set(c, 0, s, p.x, 0, 1, 0, p.y + 0.25 * t, -s, 0, c, p.z, 0, 0, 0, 1);
      mesh.setMatrixAt(i, matrix);
      alpha.setX(i, p.alpha * (t < RISE ? t / RISE : ((1 - t) / (1 - RISE)) ** 2));
    }
    mesh.count = live;
    mesh.visible = live > 0;
    if (live === 0) return;
    mesh.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;
  }

  return { spawn, update };
}
