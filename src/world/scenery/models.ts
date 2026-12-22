/**
 * models.ts — one geometry per scenery model and the material they all share.
 *
 * Models come from scenery.glb (scripts/build-scenery.mjs) and from houses.ts. Their
 * vertex colour is linear RGBA, where alpha is the tint mask: the instance colour
 * multiplies a vertex by that much, so a car's paint changes and its tyres do not.
 *
 * Each instance also carries `aFx`: x = opacity, dithered so nothing needs sorting,
 * and y = how far it sways in the wind (0 for anything that is not a plant).
 */

import * as THREE from 'three';
import type { AssetLibrary } from '../../types';
import { buildKit } from '../buildings/kit';
import { houseKits } from './houses';

/** Shared by everything that moves in the wind. */
export const WIND = { time: { value: 0 }, x: 0.8, z: 0.6 };

/** Vertex colours above this and equal in all channels are houses.ts' WALL. */
const WALL_MIN = 0.79;

/** Flat-shaded copy with float attributes, in the model's own frame. */
function unpack(mesh: THREE.Mesh): THREE.BufferGeometry {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = src.getAttribute('position');
  const col = src.getAttribute('color');
  const position = new Float32Array(pos.count * 3);
  const color = new Float32Array(pos.count * 4);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).toArray(position, i * 3);
    const r = col.getX(i);
    const g = col.getY(i);
    const b = col.getZ(i);
    const wall = r === g && g === b && r > WALL_MIN ? 1 : 0;
    color.set([r, g, b, col.itemSize === 4 ? col.getW(i) : wall], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 4));
  geo.computeVertexNormals();
  return geo;
}

/** Every model by name; trees also have a `<name>-stump`. */
export function sceneryModels(assets: AssetLibrary): Map<string, THREE.BufferGeometry> {
  const models = new Map<string, THREE.BufferGeometry>();
  const add = (name: string, root: THREE.Object3D): void => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) models.set(name, unpack(o));
    });
  };
  for (const node of assets.scene('scenery').children) add(node.name, node);
  for (const [name, kit] of Object.entries(houseKits())) add(name, buildKit(kit).object);
  return models;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec2 aFx;
uniform float uWind;
varying float vOpacity;
`;

/** Bends with the square of the height, so trunks stay rooted and crowns travel. */
const SWAY = /* glsl */ `
#include <begin_vertex>
vOpacity = aFx.x;
#ifdef USE_INSTANCING
if (aFx.y > 0.0) {
  vec2 root = instanceMatrix[3].xz;
  float phase = root.x * 0.13 + root.y * 0.17;
  float gust = 0.55 + 0.6 * sin(uWind * 1.1 - phase) + 0.25 * sin(uWind * 2.7 + phase * 5.0);
  float lift = max(transformed.y, 0.0) * 0.25;
  vec3 push = vec3(${WIND.x.toFixed(2)}, 0.0, ${WIND.z.toFixed(2)}) * gust * lift * lift * aFx.y;
  push += 0.35 * aFx.y * lift * sin(uWind * 4.0 + transformed.yzx * 5.0 + phase * 9.0) * vec3(0.5, 0.5, 0.5);
  transformed += (push * mat3(instanceMatrix)) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
}
#endif
`;

const DITHER = /* glsl */ `
#include <clipping_planes_fragment>
if (vOpacity < 0.99 && vOpacity <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
`;

function patch(material: THREE.Material): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = WIND.time;
    shader.vertexShader =
      VERTEX_HEAD +
      shader.vertexShader
        .replace('#include <begin_vertex>', SWAY)
        .replace(
          '#include <color_vertex>',
          `vColor = vec4(color.rgb, 1.0);
          #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor, color.a);
          #endif`,
        );
    shader.fragmentShader =
      'varying float vOpacity;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', DITHER);
  };
}

export const SCENERY_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
SCENERY_MATERIAL.name = 'scenery';
patch(SCENERY_MATERIAL);

/** Same sway and dither for the shadow pass, so shadows match what casts them. */
export const SCENERY_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
patch(SCENERY_DEPTH);
