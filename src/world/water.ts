/**
 * water.ts — animated lake surface (PRD §5.4).
 *
 * Extracts the 'water' mesh from the terrain GLB and displaces its vertices each
 * frame with three ambient sine waves plus a pool of decaying ripple sources
 * spawned by the tank driving through / shells splashing into the lake.
 *
 * The lakebed under it is sampled once into a small depth texture. The shader
 * colours the water by that depth, clear at the edge and dark in the middle,
 * and draws foam along the shoreline, wherever the ground really meets it.
 *
 * Allocation-light: base vertex positions are cached once; the ripple pool is a
 * fixed-size preallocated array of reusable slots; the per-frame update touches
 * only the existing typed arrays.
 */

import * as THREE from 'three';
import type { AssetLibrary, WaterSystem } from '../types';
import { WATER_LEVEL, WAVE_AMBIENT, RIPPLE_MAX } from '../config';

/** Ripple sources drop out once older than this many seconds. */
const RIPPLE_MAX_AGE = 2.5;

interface RippleSource {
  active: boolean;
  x: number;
  z: number;
  amp: number;
  age: number;
}

const DEPTH_TEXEL = 0.35;
/** Water this deep or deeper is drawn at its darkest. */
const DEPTH_MAX = 2;

const SHALLOW = new THREE.Color(0x7fd0bd);
const DEEP = new THREE.Color(0x2c7f98);
const FOAM = new THREE.Color(0xfff6e2);

function createWaterMaterial(
  geometry: THREE.BufferGeometry,
  bedHeight: (x: number, z: number) => number,
): { material: THREE.Material; time: THREE.IUniform<number> } {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const width = Math.ceil((max.x - min.x) / DEPTH_TEXEL);
  const height = Math.ceil((max.z - min.z) / DEPTH_TEXEL);
  const depths = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) {
    const z = min.z + ((j + 0.5) / height) * (max.z - min.z);
    for (let i = 0; i < width; i++) {
      const x = min.x + ((i + 0.5) / width) * (max.x - min.x);
      depths[j * width + i] = THREE.MathUtils.clamp((WATER_LEVEL - bedHeight(x, z)) / DEPTH_MAX, 0, 1) * 255;
    }
  }
  const depthMap = new THREE.DataTexture(depths, width, height, THREE.RedFormat);
  depthMap.unpackAlignment = 1;
  depthMap.magFilter = depthMap.minFilter = THREE.LinearFilter;
  depthMap.needsUpdate = true;

  const time = { value: 0 };
  const material = new THREE.MeshStandardMaterial({
    flatShading: true,
    transparent: true,
    roughness: 0.35,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      time,
      depthMap: { value: depthMap },
      origin: { value: new THREE.Vector2(min.x, min.z) },
      size: { value: new THREE.Vector2(max.x - min.x, max.z - min.z) },
      shallow: { value: SHALLOW },
      deep: { value: DEEP },
      foam: { value: FOAM },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLake;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLake = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float time;
uniform sampler2D depthMap;
uniform vec2 origin, size;
uniform vec3 shallow, deep, foam;
varying vec2 vLake;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float depth = texture2D(depthMap, (vLake - origin) / size).r * ${DEPTH_MAX.toFixed(1)};
  float wobble = sin(vLake.x * 1.9 + time * 0.9) + sin(vLake.y * 2.3 - time * 1.2) + sin((vLake.x + vLake.y) * 0.8 + time * 0.5);
  float px = max(fwidth(depth), 1e-4);
  float edge = 0.13 + 0.03 * wobble;
  // A thinner line rolls in toward the shore and fades as it arrives.
  float roll = fract(time * 0.14);
  float line = abs(depth - mix(0.75, 0.2, roll) - 0.05 * wobble) - 0.022 * sin(roll * PI);
  float white = max(clamp(0.5 - (depth - edge) / px, 0.0, 1.0), 0.7 * clamp(0.5 - line / px, 0.0, 1.0));
  float down = smoothstep(0.05, 1.5, depth);
  diffuseColor.rgb = mix(mix(shallow, deep, down), foam, white);
  diffuseColor.a = max(mix(0.6, 0.93, down), white * 0.95);
}`,
      );
  };
  return { material, time };
}

export function createWater(
  scene: THREE.Scene,
  assets: AssetLibrary,
  bedHeight: (x: number, z: number) => number = () => WATER_LEVEL - DEPTH_MAX,
): WaterSystem {
  // --- Locate the 'water' mesh inside the shared terrain scene ---------------
  const terrain = assets.scene('terrain');
  const found = terrain.getObjectByName('water');
  if (!found || !(found as THREE.Mesh).isMesh) {
    throw new Error("water.ts: 'water' mesh not found in terrain GLB");
  }
  const water = found as THREE.Mesh;

  // Bake the mesh's world transform into its geometry, then reparent to the
  // scene root with an identity matrix. This keeps the cached base positions in
  // true world space so `y = WATER_LEVEL + waves` lands on the intended plane
  // regardless of any transform the GLB root carried.
  water.updateWorldMatrix(true, false);
  water.geometry.applyMatrix4(water.matrixWorld);
  water.position.set(0, 0, 0);
  water.quaternion.identity();
  water.scale.set(1, 1, 1);
  scene.add(water);

  // Facets are shaded from the surface itself; shadows still ask for a normal.
  const flat = new Float32Array(water.geometry.getAttribute('position').count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
  water.geometry.setAttribute('normal', new THREE.BufferAttribute(flat, 3));
  const look = createWaterMaterial(water.geometry, bedHeight);
  water.material = look.material;
  water.receiveShadow = true;

  // --- Cache base vertex positions ------------------------------------------
  const geom = water.geometry as THREE.BufferGeometry;
  const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
  const positions = posAttr.array as Float32Array;
  const vertexCount = posAttr.count;
  const baseX = new Float32Array(vertexCount);
  const baseZ = new Float32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    baseX[i] = positions[i * 3];
    baseZ[i] = positions[i * 3 + 2];
  }

  // --- Ripple pool (fixed, reusable slots) -----------------------------------
  const ripples: RippleSource[] = new Array(RIPPLE_MAX);
  for (let i = 0; i < RIPPLE_MAX; i++) {
    ripples[i] = { active: false, x: 0, z: 0, amp: 0, age: 0 };
  }

  let time = 0;

  function addRipple(x: number, z: number, amp: number): void {
    // Prefer an inactive slot; otherwise evict the oldest active one.
    let slot: RippleSource | null = null;
    let oldest: RippleSource | null = null;
    for (let i = 0; i < RIPPLE_MAX; i++) {
      const r = ripples[i];
      if (!r.active) {
        slot = r;
        break;
      }
      if (oldest === null || r.age > oldest.age) {
        oldest = r;
      }
    }
    const target = slot ?? oldest!;
    target.active = true;
    target.x = x;
    target.z = z;
    target.amp = amp;
    target.age = 0;
  }

  function update(dt: number): void {
    time += dt;
    look.time.value = time;

    // Age ripples; retire the expired ones.
    for (let i = 0; i < RIPPLE_MAX; i++) {
      const r = ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age > RIPPLE_MAX_AGE) {
        r.active = false;
      }
    }

    for (let v = 0; v < vertexCount; v++) {
      const x = baseX[v];
      const z = baseZ[v];

      // Three ambient travelling sine waves.
      let y = WATER_LEVEL;
      for (let w = 0; w < WAVE_AMBIENT.length; w++) {
        const wave = WAVE_AMBIENT[w];
        const phase = wave.k * (wave.dirX * x + wave.dirZ * z) + wave.omega * time;
        y += wave.amp * Math.sin(phase);
      }

      // Active ripple sources: decaying radial ring.
      for (let i = 0; i < RIPPLE_MAX; i++) {
        const r = ripples[i];
        if (!r.active) continue;
        const dx = x - r.x;
        const dz = z - r.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        y +=
          r.amp *
          Math.exp(-1.8 * r.age) *
          Math.exp(-0.18 * dist) *
          Math.sin(6 * dist - 8 * r.age);
      }

      positions[v * 3 + 1] = y;
    }

    posAttr.needsUpdate = true;
  }

  return { update, addRipple };
}
