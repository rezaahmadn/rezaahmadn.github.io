import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAMERA_OFFSET, SITE_LOT_RADIUS } from '../src/config';
import type { GameContext, RoadNet } from '../src/types';
import { generateWorld } from '../src/world/scatter';
import { createScenery } from '../src/world/scenery';
import { KINDS, kindOf, type KindName } from '../src/world/scenery/catalog';
import { planScenery, type Layout } from '../src/world/scenery/layout';
import { sceneryModels } from '../src/world/scenery/models';
import { flatContext, terrainContextFactory } from './helpers/fakeContext';
import { siteRoads } from './helpers/fakeRoads';

const NO_ROADS: RoadNet = { distance: () => Infinity };
const names = Object.keys(KINDS) as KindName[];

let makeCtx: (seed: number) => GameContext;
beforeAll(async () => {
  makeCtx = await terrainContextFactory();
});

describe('scenery models', () => {
  it('has a model for every kind, as tall as the catalog says', () => {
    const models = sceneryModels(makeCtx(1).assets);
    for (const name of names) {
      const box = new THREE.Box3().setFromBufferAttribute(
        models.get(name)!.getAttribute('position') as THREE.BufferAttribute,
      );
      expect(Math.abs(box.max.y - KINDS[name].height), name).toBeLessThan(0.45);
      expect(models.has(`${name}-stump`), name).toBe(!!kindOf(name).snap?.cut);
    }
  });

  it('stays inside the triangle and download budgets', () => {
    for (const [name, geo] of sceneryModels(makeCtx(1).assets)) {
      const plant = !!kindOf(name.replace('-stump', '') as KindName).sway;
      expect(geo.getAttribute('position').count / 3, name).toBeLessThanOrEqual(plant ? 700 : 1500);
    }
    expect(readFileSync('public/assets/scenery.glb').length).toBeLessThan(900 * 1024);
  });
});

describe('scenery layout', () => {
  const plan = (seed: number, withRoads = true): { layout: Layout; ctx: GameContext; spots: ReturnType<typeof generateWorld>['poiSpots'] } => {
    const ctx = makeCtx(seed);
    const { poiSpots } = generateWorld(ctx);
    return { layout: planScenery(ctx, poiSpots, withRoads ? siteRoads(poiSpots) : NO_ROADS), ctx, spots: poiSpots };
  };

  it('is the same for the same seed and different for another', () => {
    expect(plan(7).layout).toEqual(plan(7).layout);
    expect(plan(7).layout.props).not.toEqual(plan(8).layout.props);
  });

  it('builds a neighbourhood with houses, plants and vehicles, roads or not', () => {
    for (const roads of [true, false]) {
      for (let seed = 1; seed <= 6; seed++) {
        const { props, spans } = plan(seed, roads).layout;
        const count = (test: (k: KindName) => boolean): number => props.filter((p) => test(p.kind)).length;
        expect(count((k) => k.startsWith('house-')), `houses, seed ${seed}`).toBeGreaterThanOrEqual(8);
        expect(count((k) => !!kindOf(k).snap), `trees, seed ${seed}`).toBeGreaterThanOrEqual(100);
        expect(count((k) => ['angkot', 'bajaj', 'becak', 'gerobak'].includes(k)), `vehicles, seed ${seed}`).toBeGreaterThanOrEqual(5);
        if (roads) expect(spans.length, `spans, seed ${seed}`).toBeGreaterThan(2);
        for (const [a, b] of spans) {
          expect([props[a].kind, props[b].kind]).toEqual(['power-pole', 'power-pole']);
          expect(Math.hypot(props[a].x - props[b].x, props[a].z - props[b].z)).toBeLessThan(14);
        }
      }
    }
  });

  it('never stands a tall thing between the camera and a project', () => {
    const toCamera = new THREE.Vector3(CAMERA_OFFSET.x, CAMERA_OFFSET.y, CAMERA_OFFSET.z).normalize();
    const ray = new THREE.Ray();
    const top = new THREE.Vector3();
    for (let seed = 1; seed <= 6; seed++) {
      const { layout, spots } = plan(seed);
      for (const s of spots) {
        ray.set(s.position, toCamera);
        for (const p of layout.props) {
          const h = kindOf(p.kind).height * p.scale;
          const dx = p.x - s.position.x;
          const dz = p.z - s.position.z;
          // Highest point of the prop against the line of sight above its foot.
          const along = (dx * toCamera.x + dz * toCamera.z) / Math.hypot(toCamera.x, toCamera.z);
          const across = Math.abs(dx * toCamera.z - dz * toCamera.x) / Math.hypot(toCamera.x, toCamera.z);
          if (along < 0 || across > SITE_LOT_RADIUS / 2 || kindOf(p.kind).airy || h < 1.7) continue;
          ray.at((along - 1) / Math.hypot(toCamera.x, toCamera.z), top);
          expect(top.y - s.position.y, `${p.kind} before ${s.site.id}, seed ${seed}`).toBeGreaterThan(h);
        }
      }
    }
  });
});

describe('scenery reactions', () => {
  const far = new THREE.Vector3(1000, 0, 1000);

  /** One prop on flat ground, with a way to let time pass. */
  function stage(kind: KindName, yaw = 0) {
    const ctx = flatContext(1);
    const y = ctx.sampleGround(0, 0).height;
    const layout: Layout = { props: [{ kind, x: 0, y, z: 0, yaw, scale: 1, tint: [1, 1, 1] }], spans: [] };
    const { scenery } = createScenery(ctx, layout);
    const wait = (seconds: number, tank = far): void => {
      for (let t = 0; t < seconds; t += 1 / 60) scenery.update(1 / 60, tank);
    };
    /** A shell that flies `length` units east at height `h` and gets to `x`. */
    const shoot = (x = 0, h = 1, { z = 0, length = 3 } = {}): boolean =>
      scenery.hitTest(new THREE.Vector3(x - length, y + h, z), new THREE.Vector3(x, y + h, z)) !== null;
    return { ctx, wait, shoot };
  }

  it('a shell fells a tree, which then no longer stops the tank or shells', () => {
    const { ctx, wait, shoot } = stage('shade-tree');
    wait(0.1);
    expect(ctx.colliders).toHaveLength(1);
    expect(shoot()).toBe(true);
    expect(ctx.colliders).toHaveLength(0);
    expect(shoot()).toBe(false);
    wait(6);
    expect(shoot()).toBe(false);
  });

  it('a house takes any number of shells and stays solid', () => {
    const { ctx, wait, shoot } = stage('house-hip');
    const solid = ctx.colliders.length;
    for (let i = 0; i < 5; i++) {
      expect(shoot()).toBe(true);
      wait(0.6);
    }
    expect(ctx.colliders).toHaveLength(solid);
  });

  it('shells that pass over or beside a prop fly on', () => {
    const { shoot } = stage('boxwood');
    expect(shoot(0, 3)).toBe(false);
    expect(shoot(-2)).toBe(false);
    expect(shoot(0, 0.5)).toBe(true);
  });

  it('a fast shell cannot skip over a thin pole between two frames', () => {
    const { shoot } = stage('power-pole');
    expect(shoot(0.8, 1, { length: 1.5 })).toBe(true);
  });

  it('the tank drives over small plants, and shells then fly over them', () => {
    const { ctx, wait, shoot } = stage('banana');
    expect(ctx.colliders).toHaveLength(0);
    wait(1, new THREE.Vector3(0.5, 0.5, 0));
    expect(shoot(3, 1.4, { length: 6 })).toBe(false);
    expect(shoot(3, 0.3, { length: 6 })).toBe(true);
  });

  it('a standing plant stops shells up to its full height', () => {
    expect(stage('banana').shoot(3, 2.4, { length: 6 })).toBe(true);
  });

  it('shells fly through the gateway but not through its posts and beam', () => {
    const { shoot } = stage('gapura', Math.PI / 2);
    for (const z of [-1.4, -0.7, 0, 0.7, 1.4]) {
      expect(shoot(3, 1.4, { z, length: 6 }), `opening at ${z}`).toBe(false);
      expect(shoot(3, 3, { z, length: 6 }), `beam at ${z}`).toBe(true);
    }
    for (const z of [-1.9, 1.9]) expect(shoot(3, 1.4, { z, length: 6 }), `post at ${z}`).toBe(true);
    for (const z of [-2.4, 2.4]) expect(shoot(3, 1.4, { z, length: 6 }), `beside at ${z}`).toBe(false);
  });
});
