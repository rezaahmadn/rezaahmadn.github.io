import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LAKE_CENTER, TANK_FORWARD_SPEED, WATER_LEVEL, WORLD_BOUND } from '../src/config';
import type { FX } from '../src/fx/explosion';
import { createTank } from '../src/tank/tank';
import type { InputSystem, WaterSystem } from '../src/types';
import { makeRng } from '../src/util/rng';
import { preparedWorldFactory, type PreparedWorld } from './helpers/fakeContext';
import { loadGlb } from './helpers/glb';

const DT = 1 / 60;
const SEEDS = [7, 42, 2199309];

/** The game's tank on a world, with someone at the sticks. */
function driver({ ctx, terrain, roads, rocks }: PreparedWorld, model: THREE.Group) {
  const controls = { throttle: 0, steer: 0 };
  const input = { drive: () => controls, turret: () => 0, consumeFire: () => false, paused: false, isTouch: false } as InputSystem;
  const water: WaterSystem = { update: () => {}, addRipple: () => {} };
  const fx = { dust: () => {}, spawnWakeRing: () => {} } as unknown as FX;
  const assets = { scene: ctx.assets.scene, clone: () => model.clone(true) };
  const tank = createTank({ ...ctx, assets }, input, water, fx, { isSand: terrain.isSand, roads, rocks: rocks.list });
  const hull = tank.object.getObjectByName('tank')!;
  const at = tank.position;
  const up = new THREE.Vector3();

  return {
    at,
    controls,
    put(x: number, z: number): void {
      tank.object.position.set(x, 0, z);
      tank.update(DT);
    },
    /** One frame toward (x, z). Returns what is left of the way. */
    toward(x: number, z: number): number {
      const [dx, dz] = [x - at.x, z - at.z];
      up.set(0, 0, -1).applyQuaternion(tank.object.quaternion);
      const off = Math.atan2(up.x * dz - up.z * dx, up.x * dx + up.z * dz);
      controls.steer = THREE.MathUtils.clamp(off * 3, -1, 1);
      controls.throttle = Math.abs(off) < 0.9 ? 1 : 0;
      tank.update(DT);
      return Math.hypot(dx, dz);
    },
    hold(throttle: number, steer: number, seconds: number): void {
      Object.assign(controls, { throttle, steer });
      for (let t = 0; t < seconds; t += DT) tank.update(DT);
    },
    /** 1 on its tracks, 0 on its side. */
    upright: (): number => up.setFromMatrixColumn(hull.matrixWorld, 1).normalize().y,
  };
}

/** Nothing but ground within reach of the hull. */
const clear = ({ ctx, rocks }: PreparedWorld, at: THREE.Vector3): boolean =>
  [...ctx.colliders, ...rocks.list].every((c) => Math.hypot(c.x - at.x, c.z - at.z) > c.radius + 3.2);

describe('the tank on the land', () => {
  let worlds: PreparedWorld[];
  let model: THREE.Group;
  beforeAll(async () => {
    worlds = SEEDS.map(await preparedWorldFactory());
    model = await loadGlb('low-poly-tank.glb');
  }, 30000);

  it('takes every road from end to end without losing pace', () => {
    for (const world of worlds) {
      const d = driver(world, model);
      for (const { points } of world.roads.paths) {
        d.put(points[0].x, points[0].z);
        const from = d.at.clone();
        const paces: number[] = [];
        let next = 1;
        let frames = 0;
        for (let left = Infinity; next < points.length - 1 || left > 1.5; frames++) {
          while (next < points.length - 1 && Math.hypot(points[next].x - d.at.x, points[next].z - d.at.z) < 2.5) next++;
          left = d.toward(points[next].x, points[next].z);
          if (d.controls.throttle && Math.abs(d.controls.steer) < 0.3) paces.push(from.distanceTo(d.at) / DT);
          from.copy(d.at);
          expect(frames, `seed ${world.seed}: held at ${d.at.x.toFixed(1)}, ${d.at.z.toFixed(1)}`).toBeLessThan(3000);
        }
        paces.sort((a, b) => a - b);
        if (paces.length > 120) expect(paces[Math.floor(paces.length / 2)], `seed ${world.seed}`).toBeGreaterThan(0.85 * TANK_FORWARD_SPEED);
      }
    }
  }, 30000);

  it('comes out of the lake on every side', () => {
    for (const world of worlds) {
      const d = driver(world, model);
      const open = Array.from({ length: 8 }, (_, k) => [LAKE_CENTER.x + 7 * Math.cos(k), LAKE_CENTER.z + 7 * Math.sin(k)])
        .find(([x, z]) => world.terrain.sampleGround(x, z).height < WATER_LEVEL - 0.8)!;
      let ashore = 0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI;
        d.put(open[0], open[1]);
        const dry = (): boolean => world.terrain.sampleGround(d.at.x, d.at.z).height > WATER_LEVEL + 0.4;
        let frames = 0;
        while (!dry() && frames++ < 1500) d.toward(LAKE_CENTER.x + 40 * Math.cos(a), LAKE_CENTER.z + 40 * Math.sin(a));
        if (dry()) ashore++;
        // A trunk on the beach may stand in the way, the shore may not.
        else expect(clear(world, d.at), `seed ${world.seed}, way ${i}: ${d.at.x.toFixed(1)}, ${d.at.z.toFixed(1)}`).toBe(false);
      }
      expect(ashore, `seed ${world.seed}`).toBeGreaterThanOrEqual(6);
    }
  }, 30000);

  it('is never trapped by the ground on a long ride, nor thrown on its side', () => {
    for (const world of worlds) {
      const d = driver(world, model);
      const rng = makeRng(world.seed);
      const spot = new THREE.Vector3();
      let tries = 0;
      for (let time = 0; time < 240; ) {
        // Past the border too: it leans on that and turns away.
        const [x, z] = [0, 0].map(() => (rng() * 2 - 1) * (WORLD_BOUND + 4));
        const last = d.at.clone();
        for (let frame = 0, idle = 0; d.toward(x, z) > 2 && frame < 3000; frame++) {
          time += DT;
          expect(d.upright(), `seed ${world.seed}: ${d.at.x.toFixed(1)}, ${d.at.z.toFixed(1)}`).toBeGreaterThan(0.5);
          idle = d.controls.throttle && last.distanceTo(d.at) < 0.3 * DT ? idle + 1 : 0;
          last.copy(d.at);
          if (idle < 90) continue;
          const where = `seed ${world.seed}: ${d.at.x.toFixed(1)}, ${d.at.z.toFixed(1)}`;
          const atBorder = Math.max(Math.abs(d.at.x), Math.abs(d.at.z)) > WORLD_BOUND - 0.5;
          expect(clear(world, d.at) && !atBorder, `the ground holds it, ${where}`).toBe(false);
          // Back out and turn away; between two houses that can take a few tries, as for a player.
          tries = spot.distanceTo(d.at) < 4 ? tries + 1 : 1;
          if (tries === 1) spot.copy(d.at);
          expect(tries, `no way out, ${where}`).toBeLessThan(10);
          d.hold(-1, rng() * 2 - 1, 2);
          d.hold(1, rng() < 0.5 ? 1 : -1, 2);
          time += 4;
          break;
        }
      }
    }
  }, 60000);
});
