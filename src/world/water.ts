/**
 * water.ts — the lake (PRD §5.4).
 *
 * One flat sheet at WATER_LEVEL over the lake's hollow; the ground cuts out the
 * shoreline. Everything that moves is in the shading: small waves from a tiling
 * slope texture that scrolls three ways at once, the sky mirrored more the flatter
 * the view, sparks of sun, water that hides its bed the deeper it is, foam that
 * comes and goes at the shore and around the tank, and rings that run out from
 * wherever addRipple was called.
 *
 * The ground under it is sampled once into a small texture: how deep the water is
 * and how far the shore. Per frame only a few numbers are written.
 */

import * as THREE from 'three';
import type { WaterSystem } from '../types';
import { LAKE_CENTER, LAKE_REACH, RIPPLE_MAX, WATER_LEVEL } from '../config';
import { makeRng } from '../util/rng';
import { TANK_SPOT } from './scenery/models';
import { SUN_DIRECTION } from './sun';

/** A ring has faded out after this many seconds. */
const RIPPLE_LIFE = 3;

const BED_TEXEL = 0.3;
/** Deeper water, and water further from the shore, looks the same. */
const DEPTH_MAX = 3;
const SHORE_MAX = 6;

const WAVE_SIZE = 128;
const WAVE_COUNT = 34;

const color = (hex: number): string => {
  const { r, g, b } = new THREE.Color(hex);
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
};
const vec = (v: THREE.Vector3): string => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

const VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vWorld;
void main() {
  #include <begin_vertex>
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  vWorld = worldPosition.xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>

uniform float time;
uniform sampler2D bedMap, waveMap;
uniform vec4 lake;
uniform vec3 tank;
uniform vec4 ripples[${RIPPLE_MAX}];
uniform int rippleCount;
varying vec3 vWorld;

const vec3 SHALLOW = ${color(0x5fc4b4)};
const vec3 DEEP = ${color(0x135a78)};
const vec3 HORIZON = ${color(0xd3e4e8)};
const vec3 ZENITH = ${color(0x6fb0de)};
const vec3 FOAM = ${color(0xfffaf0)};
const vec3 SUN = ${color(0xffe9bd)};
const vec3 TO_SUN = ${vec(SUN_DIRECTION)};

/** Slope in xy and height in z, each -1 to 1. */
vec3 waves(vec2 at) { return texture2D(waveMap, at).xyz * 2.0 - 1.0; }

void main() {
  vec2 at = vWorld.xz;
  vec2 bed = texture2D(bedMap, (at - lake.xy) / lake.zw).rg;
  float depth = bed.r * ${DEPTH_MAX.toFixed(1)};
  float shore = bed.g * ${SHORE_MAX.toFixed(1)};
  if (depth <= 0.0) discard;

  // --- The surface ---
  vec3 swell = waves(at * 0.052 + time * vec2(0.012, 0.006));
  vec3 chop = waves(mat2(0.8, -0.6, 0.6, 0.8) * at * 0.115 + time * vec2(-0.016, 0.021));
  vec3 fine = waves(mat2(0.28, 0.96, -0.96, 0.28) * at * 0.27 + time * vec2(0.034, -0.027));
  float open = smoothstep(0.0, 1.6, depth);
  vec2 slope = (swell.xy * 0.09 + chop.xy * 0.1 + fine.xy * 0.075) * mix(0.45, 1.0, open);

  float crest = 0.0;
  for (int i = 0; i < ${RIPPLE_MAX}; i++) {
    if (i >= rippleCount) break;
    vec2 out_ = at - ripples[i].xy;
    float age = ripples[i].w;
    float d = max(length(out_), 0.05);
    float behind = d - 0.5 - 2.3 * age;
    float width = 0.55 + 0.5 * age;
    float ring = exp(-behind * behind / (width * width)) * exp(-1.1 * age) * min(1.0, 8.0 * age) * ripples[i].z / (1.0 + 0.25 * d);
    slope += out_ / d * ring * 2.4 * cos(behind * 4.2);
    crest += ring * max(0.0, sin(behind * 4.2 + 1.2));
  }

  vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 view = normalize(cameraPosition - vWorld);
  float sunlit = getShadowMask();

  // --- What comes up from below ---
  float murk = 1.0 - exp(-1.15 * depth);
  vec3 body = mix(SHALLOW, DEEP, smoothstep(0.1, 2.3, depth));
  body *= mix(0.62, 1.0, sunlit) * (1.0 + 1.1 * dot(normal.xz, TO_SUN.xz));

  // --- What the surface mirrors ---
  float facing = clamp(dot(normal, view), 0.0, 1.0);
  float mirror = 0.07 + 0.93 * pow(1.0 - facing, 3.0);
  vec3 up = reflect(-view, normal);
  vec3 sky = mix(HORIZON, ZENITH, smoothstep(0.1, 0.85, up.y)) * mix(0.85, 1.0, sunlit);

  float alpha = 1.0 - (1.0 - mirror) * (1.0 - murk);
  vec3 c = (sky * mirror + body * murk * (1.0 - mirror)) / alpha;

  // --- Light on the bed, gathered by the waves ---
  float net = pow(clamp(1.0 - 2.2 * abs(chop.z + fine.z * 0.7 - swell.z * 0.4), 0.0, 1.0), 3.0);
  c += SUN * net * sunlit * 0.3 * exp(-1.3 * depth) * smoothstep(0.05, 0.4, depth);

  // --- Sparks: the sun in the facets too small and too steep to draw ---
  vec2 steep = slope * 2.2 + (fine.xy + chop.xy) * 0.42;
  float spark = max(dot(normalize(vec3(-steep.x, 1.0, -steep.y)), normalize(view + TO_SUN)), 0.0);
  c += SUN * sunlit * (2.2 * pow(spark, 420.0) + 0.1 * pow(spark, 24.0));

  // --- Foam ---
  float lace = 0.5 + 0.5 * (fine.z * 0.65 + chop.z * 0.55);
  float breath = 0.5 + 0.5 * sin(time * 0.9 + swell.z * 5.0);
  float lap = 1.0 - smoothstep(0.05, 0.42 + 0.3 * breath, shore + 0.28 * (lace - 0.5));
  float roll = fract(time * 0.1 + 0.12 * swell.z);
  float line = shore - mix(1.9, 0.35, roll) - 0.3 * chop.z;
  line = exp(-line * line * 26.0) * sin(roll * PI) * smoothstep(0.38, 0.62, lace);
  float wading = smoothstep(0.0, 0.5, ${WATER_LEVEL.toFixed(2)} - tank.y + 0.9);
  float hull = length(at - tank.xz) - 1.9 - 0.15 * breath;
  hull = wading * (1.0 - smoothstep(0.0, 0.8, hull + 0.6 * (lace - 0.5))) * smoothstep(0.35, 0.65, lace);
  float foam = clamp(0.92 * lap + 0.6 * line + 0.5 * hull + 1.1 * crest * smoothstep(0.35, 0.7, lace), 0.0, 1.0);
  c = mix(c, FOAM * mix(0.72, 1.0, sunlit), foam);
  alpha = mix(alpha, 1.0, foam * 0.94);

  gl_FragColor = vec4(c, alpha * smoothstep(0.0, 0.05, depth));
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Slopes and height of a patch of waves that repeats in both directions. */
function createWaveMap(): THREE.DataTexture {
  const rng = makeRng(90210);
  // Whole waves per tile, so its edges meet; more of the long ones, and none much steeper than the rest.
  const parts = Array.from({ length: WAVE_COUNT }, () => {
    const count = 1.5 + 11 * rng() ** 1.7;
    const bearing = rng() * Math.PI * 2;
    const [kx, kz] = [Math.round(Math.cos(bearing) * count), Math.round(Math.sin(bearing) * count)];
    const k = Math.hypot(kx, kz) || 1;
    return { kx, kz, amp: 1 / k ** 1.15, phase: rng() * Math.PI * 2 };
  });
  const slopesX = new Float32Array(WAVE_SIZE ** 2);
  const slopesZ = new Float32Array(WAVE_SIZE ** 2);
  const heights = new Float32Array(WAVE_SIZE ** 2);
  for (const { kx, kz, amp, phase } of parts) {
    for (let t = 0; t < heights.length; t++) {
      const a = ((kx * (t % WAVE_SIZE) + kz * Math.floor(t / WAVE_SIZE)) / WAVE_SIZE) * Math.PI * 2 + phase;
      heights[t] += amp * Math.sin(a);
      slopesX[t] += amp * kx * Math.cos(a);
      slopesZ[t] += amp * kz * Math.cos(a);
    }
  }
  const data = new Uint8Array(WAVE_SIZE ** 2 * 4);
  [slopesX, slopesZ, heights].forEach((values, channel) => {
    const spread = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length) * 2.6;
    values.forEach((v, t) => (data[t * 4 + channel] = Math.min(255, Math.max(0, Math.round((v / spread) * 127.5 + 127.5)))));
  });
  const map = new THREE.DataTexture(data, WAVE_SIZE, WAVE_SIZE);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Depth of the water and distance to dry land over the square (x0, z0) + size. */
function createBedMap(bedHeight: (x: number, z: number) => number, x0: number, z0: number, size: number): THREE.DataTexture {
  const side = Math.ceil(size / BED_TEXEL);
  const depths = new Float32Array(side * side);
  const shore = new Float32Array(side * side);
  for (let t = 0; t < depths.length; t++) {
    const x = x0 + (((t % side) + 0.5) / side) * size;
    const z = z0 + ((Math.floor(t / side) + 0.5) / side) * size;
    depths[t] = Math.max(0, WATER_LEVEL - bedHeight(x, z));
    // Where the depth is still small the shore is nearer than a whole texel.
    shore[t] = depths[t] > 0 ? Infinity : 0;
  }
  const texel = size / side;
  const sweep = (t: number, way: 1 | -1): void => {
    for (const [dc, dr] of [[-1, 0], [-1, -1], [0, -1], [1, -1]]) {
      const col = (t % side) + dc * way;
      const u = t + (dr * side + dc) * way;
      if (col >= 0 && col < side && u >= 0 && u < depths.length) shore[t] = Math.min(shore[t], shore[u] + texel * Math.hypot(dc, dr));
    }
  };
  for (let t = 0; t < depths.length; t++) sweep(t, 1);
  for (let t = depths.length - 1; t >= 0; t--) sweep(t, -1);

  const data = new Uint8Array(depths.length * 2);
  depths.forEach((d, t) => {
    data[t * 2] = Math.min(255, Math.ceil((d / DEPTH_MAX) * 255));
    data[t * 2 + 1] = Math.min(255, (shore[t] / SHORE_MAX) * 255);
  });
  const map = new THREE.DataTexture(data, side, side, THREE.RGFormat);
  map.unpackAlignment = 1;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createWater(scene: THREE.Scene, bedHeight: (x: number, z: number) => number): WaterSystem {
  const size = 2 * LAKE_REACH;
  const x0 = LAKE_CENTER.x - LAKE_REACH;
  const z0 = LAKE_CENTER.z - LAKE_REACH;
  /** x, z, strength and age of each ring; the ones in use come first. */
  const ripples = Array.from({ length: RIPPLE_MAX }, () => new THREE.Vector4());
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    time: { value: 0 },
    bedMap: { value: createBedMap(bedHeight, x0, z0, size) },
    waveMap: { value: createWaveMap() },
    lake: { value: new THREE.Vector4(x0, z0, size, size) },
    tank: TANK_SPOT,
    ripples: { value: ripples },
    rippleCount: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    lights: true,
    fog: true,
    transparent: true,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), material);
  sheet.name = 'water';
  sheet.position.set(LAKE_CENTER.x, WATER_LEVEL, LAKE_CENTER.z);
  sheet.receiveShadow = true;
  scene.add(sheet);

  function addRipple(x: number, z: number, amp: number): void {
    const { rippleCount } = uniforms;
    let slot = rippleCount.value;
    if (slot < RIPPLE_MAX) rippleCount.value++;
    else {
      slot = 0;
      for (let i = 1; i < RIPPLE_MAX; i++) if (ripples[i].w > ripples[slot].w) slot = i;
    }
    ripples[slot].set(x, z, amp, 0);
  }

  function update(dt: number): void {
    uniforms.time.value += dt;
    const { rippleCount } = uniforms;
    for (let i = rippleCount.value - 1; i >= 0; i--) {
      ripples[i].w += dt;
      if (ripples[i].w > RIPPLE_LIFE) ripples[i].copy(ripples[--rippleCount.value]);
    }
  }

  return { update, addRipple };
}
