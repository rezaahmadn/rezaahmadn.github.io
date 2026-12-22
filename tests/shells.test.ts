import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GUN_REACH, TANK_LENGTH } from '../src/config';
import type { FX } from '../src/fx/explosion';
import type { InputSystem, PlacedPOI, POISystem, WaterSystem } from '../src/types';
import { createProjectiles } from '../src/tank/projectile';
import { createTank } from '../src/tank/tank';
import { createScenery } from '../src/world/scenery';
import { KINDS, kindOf, type KindName } from '../src/world/scenery/catalog';
import { flatContext } from './helpers/fakeContext';
import { loadGlb } from './helpers/glb';

const DT = 1 / 60;
let model: THREE.Group;
beforeAll(async () => {
  model = await loadGlb('low-poly-tank.glb');
});

interface Placed {
  kind: KindName;
  x: number;
  z: number;
  yaw?: number;
}

/** The real tank, scenery and shells on flat ground. The tank stands at the origin and faces -Z. */
function range(things: readonly Placed[], site?: { z: number; radius: number }, unbreakable = false) {
  const ctx = flatContext(1);
  ctx.assets = { ...ctx.assets, clone: () => model.clone(true) };
  const { height: y } = ctx.sampleGround(0, 0);
  const props = things.map(({ yaw = 0, ...at }) => ({ ...at, y, yaw, scale: 1, tint: [1, 1, 1] as [number, number, number] }));
  const { scenery } = createScenery(ctx, { props, spans: [] });
  if (unbreakable) for (const c of ctx.colliders) delete c.ram;

  const controls = { throttle: 0, steer: 0 };
  const input = { drive: () => controls, turret: () => 0, paused: false } as unknown as InputSystem;
  const water: WaterSystem = { update: () => {}, addRipple: () => {} };
  const blasts: THREE.Vector3[] = [];
  const fx = {
    dust: () => {}, spawnWakeRing: () => {}, muzzleFlash: () => {}, splash: () => {},
    groundExplosion: (p: THREE.Vector3) => blasts.push(p.clone()),
  } as unknown as FX;
  const target = {} as PlacedPOI;
  const poi = {
    hitTest: (p: THREE.Vector3) => (site && Math.hypot(p.x, p.z - site.z) < site.radius ? target : null),
    pulse: () => {},
  } as unknown as POISystem;
  let reports = 0;
  const tank = createTank(ctx, input, water, fx);
  const shells = createProjectiles(ctx, fx, poi, water, scenery, () => reports++);

  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += DT) {
      tank.update(DT);
      scenery.update(DT, tank.object);
      shells.update(DT);
    }
  };
  run(DT);
  return {
    ctx, tank, blasts, run,
    reports: () => reports,
    drive: (seconds: number) => {
      controls.throttle = 1;
      run(seconds);
      controls.throttle = 0;
      run(0.5);
    },
    aimedAt: () => {
      const { position, direction } = tank.aim();
      return shells.aimedAt(position, direction) !== null;
    },
    fire: () => {
      const { position, direction } = tank.getMuzzle();
      shells.fire(position, direction);
      run(3);
    },
  };
}

/** How far from its middle a shell can strike it. */
const reach = (kind: KindName): number => Math.max(kindOf(kind).hit, ...(kindOf(kind).parts ?? []).map(([x, , radius]) => Math.abs(x) + radius));
const solidKinds = (Object.keys(KINDS) as KindName[]).filter((k) => kindOf(k).solid.length > 0);

describe('a tank that starts right against something', () => {
  const breakable = solidKinds.filter((k) => kindOf(k).breaks && k !== 'gapura');
  const against = (kind: KindName) => {
    const deep = Math.max(...kindOf(kind).solid.map(([, z, radius]) => Math.abs(z) + radius));
    return range([{ kind, x: 0, z: -TANK_LENGTH / 2 - deep - 0.05 }]);
  };

  it.each(breakable)('pushes over a %s, and only with throttle', (kind) => {
    const r = against(kind);
    r.run(1.5);
    expect(r.ctx.colliders.length).toBeGreaterThan(0);
    r.drive(4);
    expect(r.ctx.colliders).toHaveLength(0);
    expect(r.tank.position.z).toBeLessThan(-3);
  });

  it('is held by a tank on display', () => {
    const r = against('heavy-tank');
    r.drive(4);
    expect(r.ctx.colliders).toHaveLength(kindOf('heavy-tank').solid.length);
  });
});

describe('shells fired at close range', () => {
  it('the muzzle is GUN_REACH ahead of the tank', () => {
    const { tank } = range([]);
    const { position, direction } = tank.getMuzzle();
    expect(direction.z).toBeCloseTo(-1);
    expect(position.z - tank.position.z).toBeCloseTo(-GUN_REACH, 1);
  });

  it('hit whatever stops the tank', () => {
    // A gateway is open in the middle.
    const stops = solidKinds.filter((k) => k !== 'gapura');
    const tested = new Set<KindName>();
    for (const kind of stops) {
      for (let turn = 0; turn < 8; turn++) {
        const r = range([{ kind, x: 0, z: -8, yaw: (turn / 4) * Math.PI }], undefined, true);
        r.drive(3);
        // Nothing to test where the tank slid past the thing or turned off it instead.
        if (Math.abs(r.tank.position.x) > 0.2 || r.tank.position.z < -8 || Math.abs(r.tank.aim().direction.x) > 0.1) continue;
        tested.add(kind);
        r.fire();
        const where = `${kind}, turn ${turn}`;
        expect(r.blasts, where).toHaveLength(1);
        expect(Math.abs(r.blasts[0].z + 8), where).toBeLessThan(reach(kind) + 0.6);
      }
    }
    expect([...tested]).toEqual(stops);
  });

  it('leave alone what is beside and behind the tank', () => {
    const r = range([
      { kind: 'shade-tree', x: 1.5, z: 0 },
      { kind: 'coconut', x: -1.4, z: -1.5 },
      { kind: 'house-hip', x: 0, z: 3 },
      { kind: 'bamboo', x: -1.2, z: 1.2 },
    ]);
    const solid = r.ctx.colliders.length;
    r.fire();
    expect(r.ctx.colliders).toHaveLength(solid);
    expect(r.blasts).toHaveLength(1);
    expect(r.blasts[0].z).toBeLessThan(-8);
  });

  it('fly on over a plant the tank stands on', () => {
    const r = range([{ kind: 'banana', x: 0, z: -0.5 }, { kind: 'croton', x: 0.2, z: 0 }]);
    r.run(1);
    r.fire();
    expect(r.blasts[0].z).toBeLessThan(-8);
  });

  it('reach the site that aimedAt promises', () => {
    for (let z = -6; z > -60; z -= 3) {
      const r = range([], { z, radius: 4 });
      const promised = r.aimedAt();
      r.fire();
      expect(r.reports(), `site at ${z}`).toBe(promised ? 1 : 0);
    }
    expect(range([], { z: 12, radius: 7 }).aimedAt()).toBe(false);
  });

  it('open the report of a site ahead, not of one the barrel only starts in', () => {
    const ahead = range([], { z: -12, radius: 7 });
    ahead.fire();
    expect(ahead.reports()).toBe(1);
    const behind = range([], { z: 4, radius: 5 });
    behind.fire();
    expect(behind.reports()).toBe(0);
  });

  it('hit a tree in front of a site before the site', () => {
    const r = range([{ kind: 'shade-tree', x: 0, z: -1.5 }], { z: -9, radius: 7 });
    r.fire();
    expect(r.reports()).toBe(0);
    expect(r.ctx.colliders).toHaveLength(0);
  });
});
