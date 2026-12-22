/**
 * models.ts — one geometry per scenery model and the materials that draw them.
 *
 * Models come from scenery.glb (scripts/build-scenery.mjs) and from houses.ts. Their
 * vertex colour is linear RGBA, where alpha is the tint mask: the instance colour
 * multiplies a vertex by that much, so a car's paint changes and its tyres do not.
 *
 * Each instance also carries `aFx`: x = opacity (a felled tree
 * dissolves) and y = how far it sways in the wind (0 for anything that is not a plant).
 * Wrecks and ruins are drawn by the same shader with another way to bend it (`Bend`).
 */

import * as THREE from 'three';
import type { AssetLibrary } from '../../types';
import { buildKit } from '../buildings/kit';
import { HOUSE_NAMES, houseKit } from './houses';

/** Shared by everything that moves in the wind. */
export const WIND = { time: { value: 0 }, x: 0.8, z: 0.6 };
/** GLSL: how hard a light breeze blows, 0.1 to 0.9, rolling over the land with `phase`. */
export const gust = (time: string): string => `0.5 + 0.28 * sin(${time} * 0.8 - phase) + 0.12 * sin(${time} * 1.7 + phase * 5.0)`;
/** How far the top of a tree 4 units tall leans in a gust of 1, and how far its leaves flutter (world units). */
const LEAN = 0.12;
const FLUTTER = 0.03;

/** Vertex colours above this and equal in all channels are houses.ts' WALL. */
const WALL_MIN = 0.79;

/** Flat-shaded copy with float attributes, in the model's own frame. */
export function unpack(mesh: THREE.Mesh): THREE.BufferGeometry {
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

/** Every model by name; some also have a `<name>-stump` or a `<name>-wreck`. */
export function sceneryModels(assets: AssetLibrary): Map<string, THREE.BufferGeometry> {
  const models = new Map<string, THREE.BufferGeometry>();
  const add = (name: string, root: THREE.Object3D): void => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) models.set(name, unpack(o));
    });
  };
  for (const node of assets.scene('scenery').children) add(node.name, node);
  for (const name of HOUSE_NAMES) add(name, buildKit(houseKit(name)).object);
  return models;
}

/**
 * Middle of the tank in the world. Whatever scenery stands between it and the camera
 * turns to a faint film in a soft round window over it.
 */
export const TANK_SPOT = { value: new THREE.Vector3(0, -1e3, 0) };
/** Window radius in world units: clear up to the first, solid from the second. */
const WINDOW = [2.8, 4.1] as const;
/**
 * How far in front of the tank's middle a surface has to be: untouched, then fully in
 * the window. Plants start sooner, because the tank drives right through them.
 */
const IN_FRONT = { solid: [0.9, 2.2], plant: [0.2, 1] } as const;
/** What is left of a surface inside the window: one multisample of four. */
const FILM = 0.25;

const VERTEX_HEAD = /* glsl */ `
uniform vec3 uTank;
varying float vOpacity;
varying float vPlant;
varying float vClears;
varying vec3 vFrom;
varying vec3 vTank;
`;

/**
 * How a model's vertices move: GLSL that changes `transformed` and sets the varyings
 * vOpacity, vPlant (1 for a plant) and vClears (1 for what turns to film over the tank).
 */
export interface Bend {
  name: string;
  head: string;
  body: string;
  uniforms?: Record<string, THREE.IUniform>;
}

/** Bends with the square of the height, so trunks stay rooted and crowns travel. */
const SWAY: Bend = {
  name: 'sway',
  uniforms: { uWind: WIND.time },
  head: /* glsl */ `
attribute vec2 aFx;
uniform float uWind;
`,
  body: /* glsl */ `
vOpacity = aFx.x;
vPlant = step(0.001, aFx.y);
vClears = 1.0;
#ifdef USE_INSTANCING
if (aFx.y > 0.0) {
  vec2 root = instanceMatrix[3].xz;
  float phase = root.x * 0.13 + root.y * 0.17;
  float gust = ${gust('uWind')};
  float lift = max(transformed.y, 0.0) * 0.25;
  vec3 push = vec3(${WIND.x.toFixed(2)}, 0.0, ${WIND.z.toFixed(2)}) * ${LEAN.toFixed(2)} * gust * lift * lift * aFx.y;
  push += ${FLUTTER.toFixed(2)} * aFx.y * lift * sin(uWind * 2.4 + transformed.yzx * 5.0 + phase * 9.0);
  transformed += (push * mat3(instanceMatrix)) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
}
#endif
`,
};

const NOISE = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';

const FRAGMENT_HEAD = /* glsl */ `
varying float vOpacity;
varying float vPlant;
varying float vClears;
varying vec3 vFrom;
varying vec3 vTank;
// 1 for a surface in the window; across = its distance from the tank as seen on screen.
float inWindow(float across) {
  return vClears * (1.0 - smoothstep(${WINDOW[0].toFixed(1)}, ${WINDOW[1].toFixed(1)}, across))
    * smoothstep(
      mix(${IN_FRONT.solid[0].toFixed(1)}, ${IN_FRONT.plant[0].toFixed(1)}, vPlant),
      mix(${IN_FRONT.solid[1].toFixed(1)}, ${IN_FRONT.plant[1].toFixed(1)}, vPlant),
      vFrom.z - vTank.z);
}
`;

/**
 * Opacity becomes the share of multisamples a pixel gets (alpha to coverage), so the
 * film is even and not a pattern of dots. There are only four steps; noise blends one
 * into the next where the opacity changes and is off inside the window.
 */
const coverage = (multisampled: boolean): string => /* glsl */ `
#include <color_fragment>
float noise = ${NOISE};
float opacity = vOpacity * mix(1.0, ${FILM.toFixed(2)}, inWindow(length(vFrom.xy * (vTank.z / vFrom.z) - vTank.xy)));
if (opacity < 0.02 ${multisampled ? '' : '|| (opacity < 0.99 && opacity <= noise)'}) discard;
float blend = smoothstep(0.0, 0.1, abs(opacity - ${FILM.toFixed(2)})) * step(opacity, 0.99);
diffuseColor.a = clamp(opacity + (noise - 0.5) * 0.25 * blend, 0.0, 1.0);
`;

/** The sun stands behind the camera, so what hides the tank also shades it: leaves let the light through too. */
const SHADOW = /* glsl */ `
#include <clipping_planes_fragment>
if (vOpacity * (1.0 - vPlant * inWindow(length(vFrom.xy - vTank.xy))) <= ${NOISE} * 0.99) discard;
`;

function patch(material: THREE.Material, bend: Bend, chunk: string, code: (multisampled: boolean) => string): void {
  // Three keeps compiled shaders by the text of onBeforeCompile, which is the same for every bend.
  material.customProgramCacheKey = () => `scenery-${bend.name}`;
  material.onBeforeCompile = (shader, renderer) => {
    const gl = renderer.getContext();
    Object.assign(shader.uniforms, bend.uniforms, { uTank: TANK_SPOT });
    shader.vertexShader =
      VERTEX_HEAD +
      bend.head +
      shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${bend.body}`)
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvFrom = mvPosition.xyz;\nvTank = (viewMatrix * vec4(uTank, 1.0)).xyz;',
        )
        .replace(
          '#include <color_vertex>',
          `vColor = vec4(color.rgb, 1.0);
          #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor, color.a);
          #endif`,
        );
    shader.fragmentShader =
      FRAGMENT_HEAD + shader.fragmentShader.replace(chunk, code(gl.getParameter(gl.SAMPLES) > 1));
  };
}

export interface SceneryMaterials {
  material: THREE.MeshStandardMaterial;
  /** The same bend for the shadow pass, so shadows match what casts them. */
  depth: THREE.MeshDepthMaterial;
}

export function sceneryMaterials(bend: Bend, flatShading = false): SceneryMaterials {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, alphaToCoverage: true, flatShading });
  material.name = `scenery-${bend.name}`;
  patch(material, bend, '#include <color_fragment>', coverage);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patch(depth, bend, '#include <clipping_planes_fragment>', () => SHADOW);
  return { material, depth };
}

/** What stands, falls or sways. */
export const STANDING = sceneryMaterials(SWAY);
