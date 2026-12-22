/**
 * Fake GameContexts for placement tests: flat ground with unit-box assets, or
 * the real terrain, bare or prepared, with the real scenery GLB.
 */
import * as THREE from 'three';
import { makeRng } from '../../src/util/rng';
import { generateWorld } from '../../src/world/scatter';
import type { RoadLayout } from '../../src/world/roads';
import { createTerrain, type Ground } from '../../src/world/terrain';
import type { AssetKey, AssetLibrary, Collider, GameContext, GroundSample, PoiSpot } from '../../src/types';
import { loadGlb } from './glb';

const unitBoxAsset = (_key: AssetKey): THREE.Object3D => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
  return g;
};

function baseContext(seed: number, sampleGround: GameContext['sampleGround']): GameContext {
  const colliders: Collider[] = [];
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    // Placement never touches the renderer.
    renderer: {} as THREE.WebGLRenderer,
    assets: { scene: () => new THREE.Group(), clone: unitBoxAsset },
    rng: makeRng(seed),
    seed,
    sampleGround,
    colliders,
    bumps: [],
  };
}

export function flatContext(seed: number): GameContext {
  const up = new THREE.Vector3(0, 1, 0);
  const sample: GroundSample = { height: 0.5, normal: up };
  return baseContext(seed, () => sample);
}

async function worldAssets(): Promise<{ terrain: AssetLibrary; scenery: AssetLibrary }> {
  const terrain = await loadGlb('low-poly-terrain.glb');
  const scenery = await loadGlb('scenery.glb');
  return {
    terrain: { scene: () => terrain, clone: () => terrain.clone(true) },
    scenery: { scene: () => scenery, clone: unitBoxAsset },
  };
}

/** Returns a factory of contexts on the real terrain (loaded once). */
export async function terrainContextFactory(): Promise<(seed: number) => GameContext> {
  const { terrain, scenery } = await worldAssets();
  const ground = createTerrain(new THREE.Scene(), terrain);
  return (seed) => {
    const ctx = baseContext(seed, (x, z) => ground.sampleGround(x, z));
    return { ...ctx, assets: scenery };
  };
}

export interface PreparedWorld {
  seed: number;
  ctx: GameContext;
  terrain: Ground;
  spots: PoiSpot[];
  roads: RoadLayout;
}

/** Returns a factory of worlds built the way the game builds them: lots levelled, roads laid. */
export async function preparedWorldFactory(): Promise<(seed: number) => PreparedWorld> {
  const assets = await worldAssets();
  return (seed) => {
    const scene = new THREE.Scene();
    const terrain = createTerrain(scene, assets.terrain, seed);
    const ctx = { ...baseContext(seed, (x, z) => terrain.sampleGround(x, z)), scene, assets: assets.scenery };
    let roads!: RoadLayout;
    const { poiSpots: spots } = generateWorld(ctx, (s) => (roads = terrain.prepare(s)));
    return { seed, ctx, terrain, spots, roads };
  };
}
