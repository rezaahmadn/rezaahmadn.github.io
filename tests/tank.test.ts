import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createTank, type Ground } from '../src/tank/tank';
import { createBelt, type GearSpec } from '../src/tank/belt';
import { TANK_FORWARD_SPEED, TANK_LENGTH, WATER_LEVEL } from '../src/config';
import type { FX } from '../src/fx/explosion';
import type { InputSystem, WaterSystem } from '../src/types';
import { flatContext } from './helpers/fakeContext';
import { loadGlb } from './helpers/glb';

const DT = 1 / 60;
let model: THREE.Group;
beforeAll(async () => {
  model = await loadGlb('low-poly-tank.glb');
});

function setup(ground = 0.5, surface?: Ground) {
  const ctx = flatContext(1);
  const sample = { height: ground, normal: new THREE.Vector3(0, 1, 0) };
  ctx.sampleGround = () => sample;
  ctx.assets = { scene: () => model, clone: () => model.clone(true) };
  const controls = { throttle: 0, steer: 0, turret: 0 };
  const input = { drive: () => controls, turret: () => controls.turret, consumeFire: () => false, paused: false, isTouch: false } as InputSystem;
  const water: WaterSystem = { update: () => {}, addRipple: () => {} };
  const dust: number[] = [];
  let wakes = 0;
  const fx = { dust: (...puff: number[]) => dust.push(puff[6]), spawnWakeRing: () => wakes++ } as unknown as FX;
  const tank = createTank(ctx, input, water, fx, surface);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) tank.update(DT);
  };
  run(DT);
  return { ctx, tank, controls, run, dust: () => dust, wakes: () => wakes };
}

const mesh = (root: THREE.Object3D, name: string) => root.getObjectByName(name) as THREE.InstancedMesh;

/** World positions of one track's links that are on the ground, by link index. */
function groundLinks(tank: THREE.Object3D, side: 0 | 1): Map<number, THREE.Vector3> {
  const links = mesh(tank, 'links');
  const per = links.count / 2;
  const m = new THREE.Matrix4();
  const out = new Map<number, THREE.Vector3>();
  for (let i = side * per; i < (side + 1) * per; i++) {
    links.getMatrixAt(i, m);
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    if (p.y < 0.12 && Math.abs(p.x) < 1.2) out.set(i, p.applyMatrix4(links.matrixWorld));
  }
  return out;
}

/** How far the grounded links of a track slide over the ground in one frame, along the hull. */
function slip(s: ReturnType<typeof setup>, side: 0 | 1): number {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(s.tank.object.quaternion);
  const before = groundLinks(s.tank.object, side);
  s.run(DT);
  const after = groundLinks(s.tank.object, side);
  const moved = [...before].filter(([i]) => after.has(i)).map(([i, p]) => after.get(i)!.clone().sub(p).dot(forward));
  expect(moved.length).toBeGreaterThan(3);
  return moved.reduce((a, b) => a + b, 0) / moved.length;
}

describe('tank model', () => {
  it('stays within its triangle and draw-call budget', () => {
    const { tank } = setup();
    let triangles = 0;
    let calls = 0;
    tank.object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      calls++;
      triangles += (o.geometry.getAttribute('position').count / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
    });
    expect(calls).toBeLessThanOrEqual(12);
    expect(triangles).toBeLessThan(12000);
  });

  it('has a hull of TANK_LENGTH facing -Z', () => {
    const { tank } = setup();
    const size = new THREE.Box3().setFromObject(tank.object.getObjectByName('hull')!, true).getSize(new THREE.Vector3());
    expect(size.z).toBeCloseTo(TANK_LENGTH, 2);
  });
});

describe('tracks', () => {
  it('grip the ground when driving: grounded links stand still in the world', () => {
    const s = setup();
    s.controls.throttle = 1;
    s.run(2);
    for (const side of [0, 1] as const) expect(Math.abs(slip(s, side))).toBeLessThan(0.05 * TANK_FORWARD_SPEED * DT);
  });

  it('counter-rotate when pivoting: turning right runs the left one forward', () => {
    const s = setup();
    s.controls.steer = 1;
    s.run(1);
    const links = mesh(s.tank.object, 'links');
    const local = (side: 0 | 1) => {
      const m = new THREE.Matrix4();
      const inv = links.matrixWorld.clone().invert();
      const at = (p: THREE.Vector3) => p.clone().applyMatrix4(inv).x;
      const before = [...groundLinks(s.tank.object, side)].map(([i, p]) => [i, at(p)] as const);
      return () => before.map(([i, x]) => (links.getMatrixAt(i, m), new THREE.Vector3().setFromMatrixPosition(m).x - x));
    };
    const left = local(0);
    const right = local(1);
    s.run(DT);
    // The run on the ground moves against the way that side travels.
    expect(Math.max(...left())).toBeLessThan(0);
    expect(Math.min(...right())).toBeGreaterThan(0);
  });

  it('throw dust on land and only leave a wake in water', () => {
    const land = setup();
    land.controls.throttle = 1;
    land.run(1);
    expect(land.dust().length).toBeGreaterThan(5);
    expect(land.wakes()).toBe(0);
    const lake = setup(WATER_LEVEL - 0.5);
    lake.controls.throttle = 1;
    lake.run(1);
    expect(lake.dust()).toEqual([]);
    expect(lake.wakes()).toBeGreaterThan(1);
  });
});

describe('dust', () => {
  const strength = (ground: Ground) => {
    const s = setup(0.5, ground);
    s.controls.throttle = 1;
    s.run(1);
    return Math.max(...s.dust());
  };

  it('is thick on sand, faint on grass and next to nothing on asphalt', () => {
    const sand = strength({ isSand: () => true });
    const grass = strength({ isSand: () => false, roads: { distance: () => 5 } });
    const asphalt = strength({ isSand: () => false, roads: { distance: () => -1 } });
    expect(sand).toBeGreaterThan(2 * grass);
    expect(grass).toBeGreaterThan(2 * asphalt);
  });
});

describe('gun', () => {
  const aim = (s: ReturnType<typeof setup>) => s.tank.getMuzzle();

  it('fires from the bore, level, along hull heading plus turret yaw', () => {
    const s = setup();
    const ahead = aim(s);
    expect(ahead.direction.distanceTo(new THREE.Vector3(0, 0, -1))).toBeLessThan(1e-3);
    expect(-ahead.position.z).toBeGreaterThan(TANK_LENGTH / 2);
    expect(ahead.position.x).toBeCloseTo(0, 3);

    s.controls.turret = Math.PI / 2 / 60;
    s.run(1);
    s.controls.turret = 0;
    s.run(1);
    expect(aim(s).direction.distanceTo(new THREE.Vector3(1, 0, 0))).toBeLessThan(1e-2);
  });

  it('kicks the barrel back and rocks the hull, and both come to rest', () => {
    const s = setup();
    const muzzle = s.tank.object.getObjectByName('muzzle')!;
    const body = s.tank.object.getObjectByName('body')!;
    const z = () => muzzle.getWorldPosition(new THREE.Vector3()).z;
    const rest = z();
    s.tank.getMuzzle();
    s.run(0.05);
    expect(z() - rest).toBeGreaterThan(0.2);
    s.run(0.1);
    expect(body.rotation.z).toBeGreaterThan(0.005);
    const dir = new THREE.Vector3(1, 0, 0).transformDirection(muzzle.matrixWorld);
    expect(Math.abs(dir.y)).toBeLessThan(0.002);
    s.run(1.5);
    expect(z()).toBeCloseTo(rest, 2);
    expect(Math.abs(body.rotation.z)).toBeLessThan(1e-3);
  });

  it('stays above the water where the lake is deep', () => {
    const s = setup(WATER_LEVEL - 3);
    expect(aim(s).position.y).toBeGreaterThan(WATER_LEVEL + 0.3);
  });
});

describe('belt', () => {
  const spec = () => model.getObjectByName('tank')!.userData as GearSpec;
  const place = (wheels: number[], distance: number) => {
    const gear = spec();
    const out = new Float32Array(gear.links * 3);
    createBelt(gear).place(wheels, 0, 0, distance, out);
    return Array.from({ length: gear.links }, (_, i) => ({ x: out[i * 3], y: out[i * 3 + 1] }));
  };

  it('is a closed loop of evenly spaced links', () => {
    const at = place([0, 0, 0, 0, 0, 0], 0.37);
    const gaps = at.map((p, i) => Math.hypot(p.x - at[(i + 1) % at.length].x, p.y - at[(i + 1) % at.length].y));
    expect(Math.min(...gaps)).toBeGreaterThan(0.9 * Math.max(...gaps));
  });

  it('repeats after one full turn and follows a lifted wheel', () => {
    const gear = spec();
    const start = place([0, 0, 0, 0, 0, 0], 0);
    const turned = place([0, 0, 0, 0, 0, 0], createBelt(gear).length);
    turned.forEach((p, i) => expect(Math.hypot(p.x - start[i].x, p.y - start[i].y)).toBeLessThan(1e-3));
    const under = (links: { x: number; y: number }[], x: number) =>
      Math.min(...links.filter((p) => Math.abs(p.x - x) < 0.15).map((p) => p.y));
    const lifted = place([0, 0, 0.1, 0, 0, 0], 0);
    expect(under(lifted, gear.roadX[2]) - under(start, gear.roadX[2])).toBeGreaterThan(0.05);
  });
});

describe('collision', () => {
  it('stops the tank at an obstacle and lets it slide round', () => {
    const s = setup();
    s.ctx.colliders.push({ x: 0.3, z: -6, radius: 1 });
    s.controls.throttle = 1;
    for (let i = 0; i < 120; i++) {
      s.run(DT);
      expect(Math.hypot(s.tank.position.x - 0.3, s.tank.position.z + 6)).toBeGreaterThan(2);
    }
    expect(s.tank.position.x).toBeLessThan(-0.5);
    expect(s.tank.position.z).toBeLessThan(-8);
  });
});
