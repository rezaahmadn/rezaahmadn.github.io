/**
 * Fake GameContexts for placement tests: flat ground with unit-box assets, or
 * the real terrain, bare or prepared, with the real scenery GLB.
 */
import * as THREE from 'three';
import { makeRng } from '../../src/util/rng';
import { generateWorld } from '../../src/world/scatter';
import type { RoadLayout } from '../../src/world/roads';
import type { Layout } from '../../src/world/scenery/layout';
import type { Rocks } from '../../src/world/rocks';
import { createTerrain, type Ground } from '../../src/world/terrain';
import type { AssetKey, AssetLibrary, Collider, GameContext, GroundSample, PoiSpot, ScenerySystem } from '../../src/types';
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

async function sceneryAssets(): Promise<AssetLibrary> {
  const scenery = await loadGlb('scenery.glb');
  return { scene: () => scenery, clone: unitBoxAsset };
}

/** Returns a factory of contexts on a seed's natural land, before anything is built on it. */
export async function terrainContextFactory(): Promise<(seed: number) => GameContext> {
  const assets = await sceneryAssets();
  return (seed) => {
    const ground = createTerrain(new THREE.Scene(), seed);
    return { ...baseContext(seed, (x, z) => ground.sampleGround(x, z)), assets };
  };
}

export interface PreparedWorld {
  seed: number;
  ctx: GameContext;
  terrain: Ground;
  spots: PoiSpot[];
  roads: RoadLayout;
  layout: Layout;
  scenery: ScenerySystem;
  rocks: Rocks;
}

/** Returns a factory of worlds built the way the game builds them: lots levelled, roads laid. */
export async function preparedWorldFactory(): Promise<(seed: number) => PreparedWorld> {
  const assets = await sceneryAssets();
  return (seed) => {
    const scene = new THREE.Scene();
    const terrain = createTerrain(scene, seed);
    const ctx = { ...baseContext(seed, (x, z) => terrain.sampleGround(x, z)), scene, assets };
    let roads!: RoadLayout;
    const { poiSpots: spots, layout, scenery, rocks } = generateWorld(ctx, { prepare: (s) => (roads = terrain.prepare(s)), finish: terrain.finish }, terrain.landform.isField);
    return { seed, ctx, terrain, spots, roads, layout, scenery, rocks };
  };
}
