import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAMERA_OFFSET, SITE_LOT_RADIUS } from '../src/config';
import type { GameContext, RoadNet } from '../src/types';
import { generateWorld } from '../src/world/scatter';
import { createScenery } from '../src/world/scenery';
import { CRAWL, KINDS, kindOf, type KindName } from '../src/world/scenery/catalog';
import { planScenery, type Layout } from '../src/world/scenery/layout';
import { sceneryModels } from '../src/world/scenery/models';
import { breathe } from './helpers/breathe';
import { flatContext, preparedWorldFactory, terrainContextFactory, type PreparedWorld } from './helpers/fakeContext';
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
    // Rocks are built by world/rocks.ts.
    for (const name of names.filter((n) => n !== 'rocks')) {
      const box = new THREE.Box3().setFromBufferAttribute(
        models.get(name)!.getAttribute('position') as THREE.BufferAttribute,
      );
      expect(Math.abs(box.max.y - KINDS[name].height), name).toBeLessThan(0.45);
      expect(models.has(`${name}-stump`), name).toBe(!!kindOf(name).snap?.cut);
      expect(models.has(`${name}-wreck`), name).toBe(kindOf(name).breaks?.how === 'wreck');
    }
  });

  it('stays inside the triangle and download budgets', () => {
    for (const [name, geo] of sceneryModels(makeCtx(1).assets)) {
      const kind = kindOf(name.replace(/-(stump|wreck)$/, '') as KindName);
      const budget = kind.sway || name.endsWith('-wreck') ? 700 : kind.puff === 'spark' ? 3100 : 1500;
      expect(geo.getAttribute('position').count / 3, name).toBeLessThanOrEqual(budget);
    }
    expect(readFileSync('public/assets/scenery.glb').length).toBeLessThan(500 * 1024);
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
    const ctx = { ...flatContext(1), assets: makeCtx(1).assets };
    const y = ctx.sampleGround(0, 0).height;
    const layout: Layout = { props: [{ kind, x: 0, y, z: 0, yaw, scale: 1, tint: [1, 1, 1] }], spans: [] };
    const { scenery } = createScenery(ctx, layout);
    const tank = new THREE.Object3D();
    const wait = (seconds: number, at = far): void => {
      tank.position.copy(at);
      for (let t = 0; t < seconds; t += 1 / 60) scenery.update(1 / 60, tank);
    };
    /** The tank, in front of it, pushes it toward -Z. */
    const ram = (speed: number): number | null => ctx.colliders[0]?.ram!(speed, 0, -1) ?? null;
    /** A shell that flies `length` units east at height `h` and gets to `x`. */
    const shoot = (x = 0, h = 1, { z = 0, length = 3 } = {}): boolean =>
      scenery.hitTest(new THREE.Vector3(x - length, y + h, z), new THREE.Vector3(x, y + h, z)) !== null;
    return { ctx, wait, shoot, ram };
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

  it.each(['house-gable', 'house-hip', 'house-carport'] as const)('a %s cracks at the first shell and is a heap after the second', (kind) => {
    const { ctx, wait, shoot } = stage(kind);
    const solid = ctx.colliders.length;
    expect(shoot()).toBe(true);
    wait(1);
    expect(ctx.colliders).toHaveLength(solid);
    expect(ctx.bumps).toHaveLength(0);
    expect(shoot()).toBe(true);
    wait(4);
    expect(ctx.colliders).toHaveLength(0);
    expect(shoot()).toBe(false);
    expect(ctx.bumps.length).toBeGreaterThan(0);
    for (const b of ctx.bumps) {
      expect(b.height).toBeGreaterThan(0.2);
      expect(b.height).toBeLessThan(1);
    }
  });

  it('a shell wrecks a car, which then lies there as a bump', () => {
    const { ctx, wait, shoot } = stage('angkot');
    expect(shoot()).toBe(true);
    wait(2);
    expect(ctx.colliders).toHaveLength(0);
    expect(ctx.bumps.length).toBeGreaterThan(0);
    expect(shoot()).toBe(false);
  });

  it('gives way to a fast ram and holds against a slow one', () => {
    for (const kind of names) {
      const { solid, breaks } = kindOf(kind);
      if (!breaks || solid.length === 0) continue;
      const slow = stage(kind);
      slow.wait(0.1, new THREE.Vector3(0, 0.5, 4));
      const before = slow.ctx.colliders.length;
      expect(slow.ram(CRAWL - 0.1), `${kind} at a crawl`).toBeNull();
      expect(slow.ram(breaks.from - 0.05), `${kind} slowly`).toBeNull();
      expect(slow.ctx.colliders, kind).toHaveLength(before);

      const fast = stage(kind);
      fast.wait(0.1, new THREE.Vector3(0, 0.5, 4));
      expect(fast.ram(5), kind).toBeCloseTo(breaks.costs);
      fast.wait(0.4);
      if (breaks.steps === 2) {
        expect(fast.ctx.colliders.length, `${kind} after one`).toBe(before);
        // Driving on through it is slower than the first blow.
        expect(fast.ram(1), kind).toBeCloseTo(breaks.costs);
      }
      expect(fast.ctx.colliders, kind).toHaveLength(0);
    }
  });

  it('costs next to nothing for a bicycle, some speed for a car and most of it for a house', () => {
    expect(kindOf('bicycle').breaks!.costs).toBeLessThan(0.05);
    for (const kind of ['angkot', 'bajaj'] as const) expect(Math.abs(kindOf(kind).breaks!.costs - 0.25), kind).toBeLessThanOrEqual(0.06);
    const { costs, steps } = kindOf('house-hip').breaks!;
    expect((1 - costs) ** steps!).toBeLessThan(0.25);
    expect(kindOf('shade-tree').breaks!.costs).toBeGreaterThan(2 * kindOf('frangipani').breaks!.costs);
  });

  it('shoves a vehicle that is pushed lightly', () => {
    const { ctx, wait, ram } = stage('becak');
    wait(0.1, new THREE.Vector3(0, 0.5, 3));
    for (let i = 0; i < 4; i++) {
      expect(ram(1)).toBeNull();
      wait(0.5, new THREE.Vector3(0, 0.5, 3));
    }
    expect(ctx.colliders).toHaveLength(1);
    expect(ctx.colliders[0].z).toBeLessThan(-0.2);
  });

  it('flattens a wreck while the tank stands on it, and only then', () => {
    const { ctx, wait, ram } = stage('angkot');
    wait(0.1, new THREE.Vector3(0, 0.5, 4));
    ram(4);
    wait(2);
    const height = (i = 0): number => ctx.bumps[i].height;
    const first = height();
    wait(1);
    expect(height()).toBeCloseTo(first);
    const over = new THREE.Vector3(ctx.bumps[0].x, 0.5, ctx.bumps[0].z);
    wait(0.15, over);
    const half = height();
    expect(half).toBeLessThan(first);
    wait(3, over);
    expect(height()).toBeLessThan(half);
    expect(height()).toBeLessThan(0.45 * first);
    expect(height()).toBeGreaterThan(0);
    // The end beside the tank keeps its shape.
    expect(height(1)).toBeGreaterThan(0.55 * first);
  });

  it('a bicycle goes flat without stopping the tank', () => {
    const { ctx, wait } = stage('bicycle');
    expect(ctx.colliders).toHaveLength(0);
    for (let z = 4; z > -4; z -= 0.08) wait(0.01, new THREE.Vector3(0, 0.5, z));
    expect(ctx.bumps.length).toBeGreaterThan(0);
    expect(ctx.bumps[0].height).toBeLessThan(0.4);
  });

  it('a felled pole lies away from the tank with its cables on the ground', () => {
    const ctx = { ...flatContext(1), assets: makeCtx(1).assets };
    const { height: y } = ctx.sampleGround(0, 0);
    const pole = (x: number) => ({ kind: 'power-pole' as const, x, y, z: 0, yaw: Math.PI / 2, scale: 1, tint: [1, 1, 1] as [number, number, number] });
    const { scenery, objects } = createScenery(ctx, { props: [pole(-10), pole(0), pole(10)], spans: [[0, 1], [1, 2]] });
    const tank = new THREE.Object3D();
    tank.position.set(0, y, 3);
    const wait = (s: number): void => { for (let t = 0; t < s; t += 1 / 60) scenery.update(1 / 60, tank); };
    wait(0.1);
    const mesh = objects.find((o) => o.name === 'power-lines') as THREE.Mesh;
    const cables = mesh.geometry.getAttribute('position');
    const lowest = (): number => {
      let low = Infinity;
      for (let i = 0; i < cables.count; i++) low = Math.min(low, cables.getY(i));
      return low;
    };
    expect(lowest()).toBeGreaterThan(y + 4);
    const middle = ctx.colliders.find((c) => c.x === 0)!;
    expect(middle.ram!(4, 0, -1)).toBeGreaterThan(0);
    wait(5);
    expect(ctx.colliders).toHaveLength(2);
    expect(lowest()).toBeGreaterThan(y - 0.1);
    expect(lowest()).toBeLessThan(y + 0.3);
    for (let i = 0; i < cables.count * 3; i++) expect(Number.isFinite(cables.array[i])).toBe(true);
  });

  it('the tanks on display hold against rams and shells', () => {
    for (const kind of ['heavy-tank', 'tank-destroyer'] as const) {
      const { ctx, wait, shoot, ram } = stage(kind);
      const before = ctx.colliders.map(({ x, z }) => [x, z]);
      wait(0.1, new THREE.Vector3(0, 0.5, 4));
      expect(ram(6)).toBeNull();
      expect(shoot()).toBe(true);
      wait(1);
      expect(ctx.colliders.map(({ x, z }) => [x, z])).toEqual(before);
      expect(shoot()).toBe(true);
    }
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
    // The first hit brings it down, so every shell gets a new one.
    const shoot = (...shot: Parameters<ReturnType<typeof stage>['shoot']>): boolean => stage('gapura', Math.PI / 2).shoot(...shot);
    for (const z of [-1.4, -0.7, 0, 0.7, 1.4]) {
      expect(shoot(3, 1.4, { z, length: 6 }), `opening at ${z}`).toBe(false);
      expect(shoot(3, 3, { z, length: 6 }), `beam at ${z}`).toBe(true);
    }
    for (const z of [-1.9, 1.9]) expect(shoot(3, 1.4, { z, length: 6 }), `post at ${z}`).toBe(true);
    for (const z of [-2.4, 2.4]) expect(shoot(3, 1.4, { z, length: 6 }), `beside at ${z}`).toBe(false);
  });
});

describe('tanks on display', () => {
  let world: (seed: number) => PreparedWorld;
  beforeAll(async () => {
    world = await preparedWorldFactory();
  });
  /** Concrete under each one, as half length and half width. */
  const SLAB = { 'heavy-tank': [2.6, 1.5], 'tank-destroyer': [2.2, 1.3] } as const;

  it('stand side by side near Commander HQ on every seed, clear of all else', async () => {
    for (const seed of [7, 42, 2199309, ...Array.from({ length: 40 }, (_, i) => 1000 + i * 37)]) {
      await breathe();
      const { ctx, spots, roads } = world(seed);
      const { props } = planScenery(ctx, spots, roads);
      const parked = props.filter((p) => p.kind in SLAB);
      expect(parked.map((p) => p.kind).sort(), `seed ${seed}`).toEqual(['heavy-tank', 'tank-destroyer']);
      const home = spots.find((s) => s.site.id === 'commander-hq')!.position;
      expect(Math.hypot(parked[0].x - parked[1].x, parked[0].z - parked[1].z)).toBeLessThan(4);
      for (const p of parked) {
        expect(Math.hypot(p.x - home.x, p.z - home.z), `seed ${seed}`).toBeLessThan(SITE_LOT_RADIUS + 16);
        const [long, wide] = SLAB[p.kind as keyof typeof SLAB];
        for (const u of [-long, 0, long]) {
          for (const v of [-wide, wide]) {
            const x = p.x + u * Math.cos(p.yaw) + v * Math.sin(p.yaw);
            const z = p.z + v * Math.cos(p.yaw) - u * Math.sin(p.yaw);
            expect(roads.distance(x, z), `${p.kind} on the road, seed ${seed}`).toBeGreaterThan(0);
            for (const s of spots) expect(Math.hypot(x - s.position.x, z - s.position.z), `${p.kind} on ${s.site.id}, seed ${seed}`).toBeGreaterThan(SITE_LOT_RADIUS);
            for (const other of props) {
              if (parked.includes(other) || kindOf(other.kind).soft) continue;
              for (const [sx, sz, r] of kindOf(other.kind).solid) {
                const ox = other.x + sx * Math.cos(other.yaw) + sz * Math.sin(other.yaw);
                const oz = other.z + sz * Math.cos(other.yaw) - sx * Math.sin(other.yaw);
                expect(Math.hypot(x - ox, z - oz), `${other.kind} in ${p.kind}, seed ${seed}`).toBeGreaterThan(r * other.scale);
              }
            }
          }
        }
      }
    }
  });
});
