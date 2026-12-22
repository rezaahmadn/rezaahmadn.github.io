/**
 * grass.ts — tufts of grass over the open ground.
 *
 * Tufts stand in drifts on the lawns, never on roads, lots, sand or under
 * solid things, and take the colour of the ground they stand on. They are
 * instanced in square chunks, so only the chunks in view are drawn. The vertex
 * shader sways them in the wind, bends them away from the tank's recent track
 * until they stand up again, and thins them out with distance.
 */

import * as THREE from 'three';
import { SITE_LOT_RADIUS, WORLD_SIZE } from '../config';
import type { GameContext, GrassSystem, PoiSpot, RoadNet } from '../types';
import { makeRng } from '../util/rng';
import { grassTone } from './groundPaint';
import { noise, smoothstep } from './noise';
import { WIND } from './scenery/models';

const CHUNK = 12.5;
const CHUNKS = WORLD_SIZE / CHUNK;
/** Lattice step the tufts are jittered from. */
const GAP = 0.56;
const ROAD_MARGIN = 0.75;
const LOT_MARGIN = 0.7;

const BLADES = 6;

/** Points of the tank's track that still hold the grass down. */
const TRACK_POINTS = 20;
const TRACK_STEP = 1.5;
const TRACK_RECOVERY = 5;

const FULL_WITHIN = 75;
const THIN_BEYOND = 150;
const FAR_SHARE = 0.45;

const shareAt = (d: number): number => 1 - (1 - FAR_SHARE) * smoothstep(FULL_WITHIN, THIN_BEYOND, d);

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute float order;
uniform float time;
uniform float density;
uniform vec3 eye;
uniform vec3 track[${TRACK_POINTS}];`;

const VERTEX_MOVE = /* glsl */ `#include <begin_vertex>
{
  vec3 foot = instanceMatrix[3].xyz;
  float share = density * (1.0 - ${(1 - FAR_SHARE).toFixed(2)} * smoothstep(${FULL_WITHIN.toFixed(1)}, ${THIN_BEYOND.toFixed(1)}, distance(foot, eye)));
  // The next tufts to go shrink first, so none of them pops.
  transformed *= smoothstep(0.0, 0.1, share * 1.1 - order);

  float up = position.y * position.y;
  // The same gust that moves the trees (scenery/models.ts).
  float phase = foot.x * 0.13 + foot.z * 0.17;
  float gust = 0.55 + 0.6 * sin(time * 1.1 - phase) + 0.25 * sin(time * 2.7 + phase * 5.0);
  vec2 lean = vec2(${WIND.x.toFixed(2)}, ${WIND.z.toFixed(2)}) * gust * 0.2 * up;

  float pressed = 0.0;
  vec2 away = vec2(0.0);
  for (int i = 0; i < ${TRACK_POINTS}; i++) {
    vec2 from = foot.xz - track[i].xy;
    float d = length(from);
    float p = track[i].z * (1.0 - smoothstep(1.6, 2.4, d));
    if (p > pressed) { pressed = p; away = from / max(d, 0.01); }
  }
  lean += away * pressed * 0.55 * position.y;
  transformed.y *= 1.0 - 0.8 * pressed;

  // Lean is in world directions: undo the tuft's own turn (its scale is uniform in xz).
  float s2 = dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
  transformed.x += dot(vec3(lean.x, 0.0, lean.y), instanceMatrix[0].xyz) / s2;
  transformed.z += dot(vec3(lean.x, 0.0, lean.y), instanceMatrix[2].xyz) / s2;
}`;

/** A fan of single-triangle blades, about 1 unit tall, dark at the foot. */
function tuftGeometry(): THREE.BufferGeometry {
  const rng = makeRng(3);
  const positions: number[] = [];
  const colors: number[] = [];
  for (let b = 0; b < BLADES; b++) {
    const a = ((b + rng() * 0.6) / BLADES) * Math.PI * 2;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const height = 0.65 + rng() * 0.35;
    const spread = 0.25 + rng() * 0.3;
    const half = 0.13;
    positions.push(
      dx * 0.08 - dz * half, 0, dz * 0.08 + dx * half,
      dx * 0.08 + dz * half, 0, dz * 0.08 - dx * half,
      dx * spread, height, dz * spread,
    );
    colors.push(0.86, 0.86, 0.86, 0.86, 0.86, 0.86, 1.3, 1.3, 1.18);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Lit like the ground under them, whichever way a blade faces.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

/**
 * Where the tank has just been: (x, z, how firmly the grass is still pressed).
 * One point rides under the tank; every TRACK_STEP it is left behind to fade.
 */
export function createTrack(): { points: THREE.Vector3[]; update(dt: number, tank: THREE.Vector3): void } {
  const points = Array.from({ length: TRACK_POINTS }, () => new THREE.Vector3(1e4, 1e4, 0));
  let under = 0;
  let sinceLast = 0;
  return {
    points,
    update(dt, tank) {
      for (const p of points) p.z = Math.max(0, p.z - dt / TRACK_RECOVERY);
      const p = points[under];
      sinceLast += Math.hypot(tank.x - p.x, tank.z - p.y);
      if (sinceLast > TRACK_STEP) {
        under = (under + 1) % TRACK_POINTS;
        sinceLast = 0;
      }
      points[under].set(tank.x, tank.z, 1);
    },
  };
}

export function createGrass(
  ctx: GameContext,
  spots: readonly PoiSpot[],
  roads: RoadNet | undefined,
  { isSand = () => false, density = 1 }: { isSand?: (x: number, z: number) => boolean; density?: number } = {},
): GrassSystem {
  const track = createTrack();
  const uniforms = {
    time: WIND.time,
    density: { value: density },
    eye: { value: ctx.camera.position },
    track: { value: track.points },
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_MOVE);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
    );
  };

  const grows = (x: number, z: number): boolean =>
    !isSand(x, z) &&
    (roads?.distance(x, z) ?? Infinity) > ROAD_MARGIN &&
    spots.every(({ position: p }) => Math.hypot(x - p.x, z - p.z) > SITE_LOT_RADIUS + LOT_MARGIN) &&
    ctx.colliders.every((c) => Math.hypot(x - c.x, z - c.z) > c.radius);

  const rng = makeRng(ctx.seed + 41);
  const tuft = tuftGeometry();
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tone = new THREE.Color();
  const chunks: { mesh: THREE.InstancedMesh; middle: THREE.Vector3; total: number }[] = [];

  for (let c = 0; c < CHUNKS * CHUNKS; c++) {
    const x0 = (c % CHUNKS) * CHUNK - WORLD_SIZE / 2;
    const z0 = Math.floor(c / CHUNKS) * CHUNK - WORLD_SIZE / 2;
    const feet: THREE.Vector3[] = [];
    for (let dz = 0; dz < CHUNK; dz += GAP) {
      for (let dx = 0; dx < CHUNK; dx += GAP) {
        const x = x0 + dx + rng() * GAP;
        const z = z0 + dz + rng() * GAP;
        const drift = noise(x, z, 6.5, ctx.seed + 42) * 0.7 + noise(x, z, 2.2, ctx.seed + 43) * 0.3;
        if (rng() > smoothstep(0.44, 0.72, drift) || !grows(x, z)) continue;
        feet.push(new THREE.Vector3(x, ctx.sampleGround(x, z).height - 0.03, z));
      }
    }
    if (feet.length === 0) continue;

    // Drawn from the front of the list, so a random order thins the chunk evenly.
    for (let i = feet.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [feet[i], feet[j]] = [feet[j], feet[i]];
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(tuft.attributes)) geometry.setAttribute(name, attribute);
    const order = Float32Array.from(feet, (_, i) => i / feet.length);
    geometry.setAttribute('order', new THREE.InstancedBufferAttribute(order, 1));

    const mesh = new THREE.InstancedMesh(geometry, material, feet.length);
    feet.forEach((foot, i) => {
      const s = 0.55 + rng() * 0.4;
      turn.setFromAxisAngle(up, rng() * Math.PI * 2);
      mesh.setMatrixAt(i, matrix.compose(foot, turn, new THREE.Vector3(s, s * (0.8 + rng() * 0.4), s)));
      mesh.setColorAt(i, grassTone(foot.x, foot.z, ctx.seed, tone).multiplyScalar(0.98 + rng() * 0.16));
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    ctx.scene.add(mesh);
    chunks.push({ mesh, middle: new THREE.Vector3(x0 + CHUNK / 2, 0, z0 + CHUNK / 2), total: feet.length });
  }

  return {
    update(dt, tankPos) {
      track.update(dt, tankPos);

      for (const { mesh, middle, total } of chunks) {
        const near = ctx.camera.position.distanceTo(middle) - CHUNK;
        mesh.count = Math.ceil(total * Math.min(1, density * shareAt(near) * 1.1));
      }
    },
  };
}
