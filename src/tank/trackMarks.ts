/**
 * tank/trackMarks.ts — the two fading trails the tracks press into the ground.
 *
 * One mesh, one draw call: a ring buffer of quads, each laid on the terrain
 * between two samples of a track's midpoint. Nothing is rewritten to fade them;
 * every vertex carries the time it was laid and the shader compares it to now.
 */

import * as THREE from 'three';
import type { GroundSample } from '../types';

const QUADS = 420;
/** Ground covered by one quad, and how long it stays (world units, seconds). */
const STEP = 0.45;
const LIFE = 9;
/** Height above the ground that keeps a quad from sinking into a crease. */
const LIFT = 0.035;
const CLEATS_PER_UNIT = 2.6;
const COLOR = 0x2c2413;
const OPACITY = 0.34;
const VERTS = 4;

export interface TrackMarks {
  /**
   * Report where a track (0 or 1) touches the ground now. (rightX, rightZ) is
   * half the track's width, pointing across it.
   */
  lay(track: number, x: number, z: number, rightX: number, rightZ: number): void;
  /** Break a trail, e.g. while the tank is in the water. */
  lift(track: number): void;
  update(dt: number): void;
}

interface Trail {
  down: boolean;
  x: number;
  z: number;
  along: number;
  /** Last cross-section: left and right edge points. */
  edge: Float32Array;
}

export function createTrackMarks(scene: THREE.Scene, sampleGround: (x: number, z: number) => GroundSample): TrackMarks {
  const position = new THREE.BufferAttribute(new Float32Array(QUADS * VERTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  /** Per vertex: time laid, distance along the trail. */
  const laid = new THREE.BufferAttribute(new Float32Array(QUADS * VERTS * 2).fill(-1e4), 2).setUsage(THREE.DynamicDrawUsage);
  const index = new Uint16Array(QUADS * 6);
  for (let q = 0; q < QUADS; q++) index.set([0, 1, 2, 2, 1, 3].map((k) => q * VERTS + k), q * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('laid', laid);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));

  const now = { value: 0 };
  const material = new THREE.MeshBasicMaterial({
    color: COLOR,
    transparent: true,
    opacity: OPACITY,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.now = now;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 laid;\nuniform float now;\nvarying vec2 vTrail;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTrail = vec2((now - laid.x) / ${LIFE.toFixed(1)}, laid.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTrail;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.a *= clamp(1.0 - vTrail.x, 0.0, 1.0) * (0.5 + 0.5 * step(0.45, fract(vTrail.y * ${CLEATS_PER_UNIT.toFixed(1)})));`,
      );
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'track-marks';
  mesh.frustumCulled = false;
  scene.add(mesh);

  const trails: Trail[] = [0, 1].map(() => ({ down: false, x: 0, z: 0, along: 0, edge: new Float32Array(6) }));
  const edge = new Float32Array(6);
  let next = 0;

  function crossSection(x: number, z: number, rightX: number, rightZ: number): void {
    for (let e = 0; e < 2; e++) {
      const ex = x + (e ? rightX : -rightX);
      const ez = z + (e ? rightZ : -rightZ);
      edge[e * 3] = ex;
      edge[e * 3 + 1] = sampleGround(ex, ez).height + LIFT;
      edge[e * 3 + 2] = ez;
    }
  }

  function lay(track: number, x: number, z: number, rightX: number, rightZ: number): void {
    const trail = trails[track];
    const run = Math.hypot(x - trail.x, z - trail.z);
    if (trail.down && run < STEP) return;
    crossSection(x, z, rightX, rightZ);
    // A jump (the ?spawn flag) is not a trail.
    if (trail.down && run < STEP * 4) {
      const v = next * VERTS;
      position.array.set(trail.edge, v * 3);
      position.array.set(edge, (v + 2) * 3);
      for (let i = 0; i < VERTS; i++) laid.setXY(v + i, now.value, trail.along + (i < 2 ? 0 : run));
      position.addUpdateRange(v * 3, VERTS * 3);
      position.needsUpdate = true;
      laid.addUpdateRange(v * 2, VERTS * 2);
      laid.needsUpdate = true;
      next = (next + 1) % QUADS;
      trail.along += run;
    }
    trail.edge.set(edge);
    trail.x = x;
    trail.z = z;
    trail.down = true;
  }

  return {
    lay,
    lift: (track) => {
      trails[track].down = false;
    },
    update: (dt) => {
      now.value += dt;
    },
  };
}
