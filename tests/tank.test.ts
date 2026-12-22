import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createTank, type Ground } from '../src/tank/tank';
import { createBelt } from '../src/tank/belt';
import { createGear, type GearSpec } from '../src/tank/gear';
import { TANK_FORWARD_SPEED, TANK_LENGTH, WATER_LEVEL, WORLD_BOUND } from '../src/config';
import type { FX } from '../src/fx/explosion';
import type { Collider, InputSystem, WaterSystem } from '../src/types';
import { makeRng } from '../src/util/rng';
import { createRocks, rockHeight } from '../src/world/rocks';
import { flatContext } from './helpers/fakeContext';
import { loadGlb } from './helpers/glb';

const DT = 1 / 60;
let model: THREE.Group;
beforeAll(async () => {
  model = await loadGlb('low-poly-tank.glb');
});

type Height = (x: number, z: number) => number;

function setup(ground: number | Height = 0.5, surface?: Ground) {
  const ctx = flatContext(1);
  const sample = { height: 0, normal: new THREE.Vector3(0, 1, 0) };
  ctx.sampleGround = (x, z) => {
    sample.height = typeof ground === 'number' ? ground : ground(x, z);
    return sample;
  };
  ctx.assets = { scene: () => model, clone: () => model.clone(true) };
  const controls = { throttle: 0, steer: 0, turret: 0 };
  const input = { drive: () => controls, turret: () => controls.turret, consumeFire: () => false, paused: false, isTouch: false } as InputSystem;
  const water: WaterSystem = { update: () => {}, addRipple: () => {} };
  const dust: number[] = [];
  let wakes = 0;
  const fx = { dust: (...puff: number[]) => dust.push(puff[6]), spawnWakeRing: () => wakes++ } as unknown as FX;
  const tank = createTank(ctx, input, water, fx, surface);
  const run = (seconds: number, look?: () => void, dt = DT) => {
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      tank.update(dt);
      look?.();
    }
  };
  run(DT);
  const hull = tank.object.getObjectByName('tank')!;
  const turn = new THREE.Quaternion();
  const axis = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(hull.getWorldQuaternion(turn));
  /** Nose up, and right side up, in degrees; and how upright the hull is, 1 to -1. */
  const pitch = () => THREE.MathUtils.radToDeg(Math.asin(axis(1, 0, 0).y));
  const roll = () => THREE.MathUtils.radToDeg(Math.asin(axis(0, 0, 1).y));
  const upright = () => axis(0, 1, 0).y;
  const heading = () => new THREE.Vector3(0, 0, -1).applyQuaternion(tank.object.quaternion);
  return { ctx, tank, controls, run, hull, pitch, roll, upright, heading, dust: () => dust, wakes: () => wakes };
}

/** Units per second along the ground, over the next quarter of a second. */
function speed(s: ReturnType<typeof setup>): number {
  const from = s.tank.position.clone();
  s.run(0.25);
  return Math.hypot(s.tank.position.x - from.x, s.tank.position.z - from.z) / 0.25;
}

const slope = (degrees: number): Height => (_x, z) => Math.max(0, -4 - z) * Math.tan(THREE.MathUtils.degToRad(degrees));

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
    land.run(3);
    expect(land.dust().length).toBeGreaterThan(5);
    expect(land.wakes()).toBe(0);
    const lake = setup(WATER_LEVEL - 0.5);
    lake.controls.throttle = 1;
    lake.run(2);
    expect(lake.dust()).toEqual([]);
    expect(lake.wakes()).toBeGreaterThan(1);
  });
});

describe('dust', () => {
  const strength = (ground: Ground) => {
    const s = setup(0.5, ground);
    s.controls.throttle = 1;
    s.run(2);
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
    const z = () => muzzle.getWorldPosition(new THREE.Vector3()).z;
    const rest = z();
    s.tank.getMuzzle();
    s.run(0.05);
    expect(z() - rest).toBeGreaterThan(0.2);
    s.run(0.1);
    expect(s.pitch()).toBeGreaterThan(0.5);
    const dir = new THREE.Vector3(1, 0, 0).transformDirection(muzzle.matrixWorld);
    expect(Math.abs(dir.y)).toBeLessThan(0.002);
    s.run(1.5);
    // The shot may push the whole tank back a little.
    expect(Math.abs(z() - rest)).toBeLessThan(0.03);
    expect(Math.abs(s.pitch())).toBeLessThan(0.2);
  });

  it('stays above the water where the lake is deep', () => {
    const s = setup(WATER_LEVEL - 3);
    expect(aim(s).position.y).toBeGreaterThan(WATER_LEVEL + 0.3);
  });
});

describe('belt', () => {
  const gear = () => createGear(model.getObjectByName('tank')!.userData as GearSpec);
  const place = (wheels: number[], distance: number, ground: (x: number) => number = () => 0) => {
    const g = gear();
    const out = new Float32Array(g.links * 3);
    const profile = Float64Array.from({ length: g.points }, (_, i) => ground(g.firstX + i * g.step));
    createBelt(g).place(profile, wheels, 0, distance, out);
    return Array.from({ length: g.links }, (_, i) => ({ x: out[i * 3], y: out[i * 3 + 1] }));
  };
  const under = (links: { x: number; y: number }[], x: number) =>
    Math.min(...links.filter((p) => Math.abs(p.x - x) < 0.15).map((p) => p.y));
  const REST = [0, 0, 0, 0, 0, 0];

  it('is a closed loop of evenly spaced links', () => {
    const at = place(REST, 0.37);
    const gaps = at.map((p, i) => Math.hypot(p.x - at[(i + 1) % at.length].x, p.y - at[(i + 1) % at.length].y));
    expect(Math.min(...gaps)).toBeGreaterThan(0.9 * Math.max(...gaps));
  });

  it('repeats after one full turn', () => {
    const start = place(REST, 0);
    const turned = place(REST, createBelt(gear()).length);
    turned.forEach((p, i) => expect(Math.hypot(p.x - start[i].x, p.y - start[i].y)).toBeLessThan(1e-3));
  });

  it('drapes over a rock between two wheels and never passes through a wheel', () => {
    const g = gear();
    const rock = (x: number) => 0.12 - 2 * Math.abs(x - 0.6);
    const draped = place([0, 0.05, 0.05, 0, 0, 0], 0, (x) => Math.max(0, rock(x)));
    const lifted = (x: number) => under(draped, x) - under(place(REST, 0), x);
    expect(lifted(0.6)).toBeGreaterThan(0.03);
    expect(lifted(-0.9)).toBeCloseTo(0, 2);
    for (const p of draped) {
      g.roadX.forEach((_, i) => {
        const lift = i === 1 || i === 2 ? 0.05 : 0;
        expect(Math.hypot(p.x - g.wheelX(i, lift), p.y - g.roadY - lift)).toBeGreaterThan(g.roadR);
      });
    }
  });
});

describe('driving', () => {
  it('has weight: takes a while to get going, squats, then nods and stops soon', () => {
    const s = setup();
    s.controls.throttle = 1;
    let squat = 0;
    s.run(0.5, () => (squat = Math.max(squat, s.pitch())));
    expect(speed(s)).toBeLessThan(0.7 * TANK_FORWARD_SPEED);
    expect(squat).toBeGreaterThan(1.5);
    s.run(2);
    expect(speed(s)).toBeCloseTo(TANK_FORWARD_SPEED, 1);
    s.controls.throttle = 0;
    const from = s.tank.position.z;
    let nod = 0;
    s.run(1.2, () => (nod = Math.min(nod, s.pitch())));
    expect(nod).toBeLessThan(-2);
    expect(from - s.tank.position.z).toBeLessThan(0.6 * TANK_LENGTH);
    expect(speed(s)).toBeLessThan(0.1);
  });

  it('turns on the spot, slower at speed, and stops turning soon', () => {
    const rate = (throttle: number) => {
      const s = setup();
      s.controls.throttle = throttle;
      s.run(2);
      s.controls.steer = 1;
      s.run(1);
      const from = s.heading();
      const at = s.tank.position.clone();
      s.run(0.5);
      const turned = from.angleTo(s.heading()) / 0.5;
      if (throttle === 0) expect(Math.hypot(at.x, at.z)).toBeLessThan(0.1);
      s.controls.steer = 0;
      const released = s.heading();
      s.run(1);
      expect(released.angleTo(s.heading())).toBeLessThan(0.35);
      const still = s.heading();
      s.run(0.5);
      expect(still.angleTo(s.heading())).toBeLessThan(0.02);
      return turned;
    };
    const spot = rate(0);
    const fast = rate(1);
    expect(spot).toBeGreaterThan(1);
    expect(fast).toBeLessThan(0.85 * spot);
    expect(fast).toBeGreaterThan(0.6);
  });

  it('climbs 20 degrees, stands there without creeping, and comes down', () => {
    const s = setup(slope(20));
    s.controls.throttle = 1;
    s.run(4);
    expect(s.pitch()).toBeGreaterThan(18);
    expect(speed(s)).toBeGreaterThan(0.7 * TANK_FORWARD_SPEED);
    s.controls.throttle = 0;
    s.run(3);
    const at = s.tank.position.clone();
    s.run(5);
    expect(s.tank.position.distanceTo(at)).toBeLessThan(0.02);
    s.controls.throttle = -1;
    s.run(9);
    expect(s.tank.position.y).toBeLessThan(0.1);
  });

  it('keeps its course along a slope', () => {
    const s = setup((x) => x * Math.tan(THREE.MathUtils.degToRad(20)));
    s.controls.throttle = 1;
    s.run(4);
    expect(s.heading().angleTo(new THREE.Vector3(0, 0, -1))).toBeLessThan(0.05);
    expect(Math.abs(s.tank.position.x)).toBeLessThan(1.5);
    expect(-s.tank.position.z).toBeGreaterThan(12);
  });

  const HILLS: Height = (x, z) => 1.5 * Math.sin(x * 0.2 + 1) * Math.cos(z * 0.17) + 0.2 * Math.sin(x) * Math.cos(z * 1.1);

  function rough(seed: number) {
    const field = flatContext(seed);
    field.sampleGround = (x, z) => ({ height: HILLS(x, z), normal: new THREE.Vector3(0, 1, 0) });
    const rng = makeRng(seed);
    const spots = Array.from({ length: 90 }, () => ({ x: (rng() - 0.5) * 90, z: (rng() - 0.5) * 90, scale: 0.5 + rng() * 0.6 }));
    const rocks = createRocks(field, spots.filter((p) => Math.hypot(p.x, p.z) > 5)).list;
    const s = setup(HILLS, { rocks });
    s.ctx.colliders.push(...field.colliders);
    for (let i = 0; i < 40; i++) {
      const at = { x: (rng() - 0.5) * 90, z: (rng() - 0.5) * 90 };
      if (Math.hypot(at.x, at.z) < 6) continue;
      if (i % 2) s.ctx.colliders.push({ ...at, radius: 0.3 + rng() });
      else s.ctx.bumps.push({ ...at, radius: 1 + rng(), height: 0.3 + 0.4 * rng() });
    }
    return { s, rng };
  }

  it('goes the same way at 30, 60, 120 and 144 frames per second', () => {
    const end = (fps: number) => {
      const { s } = rough(5);
      for (const [throttle, steer, seconds] of [[1, 0, 2], [1, 1, 1], [1, 0, 2], [0, -1, 1], [-1, 0, 1.5], [0, 0, 1.5]]) {
        Object.assign(s.controls, { throttle, steer });
        s.run(seconds, undefined, 1 / fps);
      }
      return s;
    };
    const sixty = end(60);
    expect(sixty.tank.position.length()).toBeGreaterThan(4);
    for (const fps of [30, 120, 144]) {
      const other = end(fps);
      expect(other.tank.position.distanceTo(sixty.tank.position), `${fps} fps`).toBeLessThan(0.1);
      expect(other.heading().angleTo(sixty.heading()), `${fps} fps`).toBeLessThan(0.03);
    }
  });

  it('stays sane through minutes of random driving over hills, rocks, heaps and obstacles', () => {
    for (const seed of [1, 2]) {
      const { s, rng } = rough(seed);
      let least = 1;
      for (let i = 0; i < 120; i++) {
        s.controls.throttle = [1, 1, 1, 0.5, 0, -1][Math.floor(rng() * 6)];
        s.controls.steer = [0, 0, 1, -1, 0.5][Math.floor(rng() * 5)];
        if (rng() < 0.2) s.tank.getMuzzle();
        s.run(1, () => (least = Math.min(least, s.upright())));
        const { x, y, z } = s.tank.position;
        expect(Number.isFinite(x + y + z)).toBe(true);
        expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(WORLD_BOUND + 0.05);
        expect(Math.abs(s.hull.getWorldPosition(new THREE.Vector3()).y - HILLS(x, z))).toBeLessThan(1.6);
      }
      expect(least, `seed ${seed}`).toBeGreaterThan(0.6);
    }
  }, 20_000);

  it('gets back on its tracks after rolling over', () => {
    const s = setup((x, z) => (z < -5 ? Math.max(-9, Math.min(9, x * 2.2)) : 0));
    s.controls.throttle = 1;
    let least = 1;
    s.run(4, () => (least = Math.min(least, s.upright())));
    s.controls.throttle = 0;
    s.run(12, () => (least = Math.min(least, s.upright())));
    expect(least).toBeLessThan(0.4);
    expect(s.upright()).toBeGreaterThan(0.9);
  });
});

describe('rocks', () => {
  const field = (seed: number) => {
    const ctx = flatContext(seed);
    return { ctx, rocks: createRocks(ctx, [{ x: 10, z: 10, scale: 1 }, { x: -8, z: 4, scale: 0.6 }]) };
  };

  it('are the same for the same seed', () => {
    expect(field(4).rocks.list).toEqual(field(4).rocks.list);
    expect(field(4).rocks.list).not.toEqual(field(5).rocks.list);
  });

  it('are as high as they are drawn', () => {
    const { ctx, rocks } = field(4);
    const drawn = ctx.scene.getObjectByName('rocks')!;
    const down = new THREE.Raycaster();
    let checked = 0;
    for (const rock of rocks.list) {
      for (let i = 0; i < 25; i++) {
        const x = rock.x + (i % 5 - 2) * rock.radius * 0.35;
        const z = rock.z + (Math.floor(i / 5) - 2) * rock.radius * 0.35;
        down.set(new THREE.Vector3(x + 0.001, 9, z + 0.0013), new THREE.Vector3(0, -1, 0));
        const hit = down.intersectObject(drawn)[0];
        const top = Math.max(...rocks.list.map((r) => rockHeight(r, x + 0.001, z + 0.0013)));
        if (!hit || top < 0.5) continue;
        expect(top).toBeCloseTo(hit.point.y, 3);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(60);
  });

  it('stop shells with a puff of dust', () => {
    const { ctx, rocks } = field(4);
    const rock = rocks.list[0];
    const shell = (y: number) => rocks.hitTest(new THREE.Vector3(rock.x - 1.5, y, rock.z), new THREE.Vector3(rock.x + 1.5, y, rock.z));
    expect(shell(rock.top + 0.1)).toBeNull();
    expect(shell((rock.top + 0.5) / 2)).toBeGreaterThan(0);
    rocks.update(DT);
    expect(ctx.scene.getObjectByName('scenery-puffs')!.visible).toBe(true);
  });

  it('are climbed: the hull tilts, its wheels move, and it comes down behind', () => {
    const ctx = flatContext(1);
    const [stone] = createRocks(ctx, [{ x: 1.1, z: -7, scale: 0.7 }]).list;
    const s = setup(0.5, { rocks: [stone] });
    expect(stone.top - 0.5).toBeGreaterThan(0.25);
    s.controls.throttle = 1;
    let tilt = 0;
    let gun = 0;
    s.run(4, () => {
      tilt = Math.max(tilt, s.roll());
      gun = Math.max(gun, Math.abs(s.tank.aim().direction.y));
    });
    expect(tilt).toBeGreaterThan(4);
    expect(s.tank.position.z).toBeLessThan(-12);
    s.run(1);
    expect(Math.abs(s.roll())).toBeLessThan(0.5);
    // The stabilised gun never left its line.
    expect(gun).toBeLessThan(0.01);
  });
});

describe('heaps', () => {
  it('lift the tank, also one that appears under it, without throwing it up', () => {
    const s = setup();
    s.run(1);
    s.ctx.bumps.push({ x: 0, z: 0, radius: 2.6, height: 0.7 });
    let top = 0;
    s.run(2, () => (top = Math.max(top, s.hull.getWorldPosition(new THREE.Vector3()).y)));
    expect(top).toBeGreaterThan(0.6);
    expect(top).toBeLessThan(1.4);
    s.ctx.bumps.length = 0;
    s.run(2);
    expect(s.hull.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(0.5, 1);
  });
});

/** How far a cylinder reaches into the hull's outline (without its mudguards' corners). */
function overlap(s: ReturnType<typeof setup>, c: { x: number; z: number; radius: number }): number {
  const local = new THREE.Vector3(c.x, 0, c.z).sub(s.tank.position).applyQuaternion(s.tank.object.quaternion.clone().invert());
  const x = Math.max(0, Math.abs(local.x) - 1);
  const z = Math.max(0, Math.abs(local.z) - 1.8);
  return c.radius + 0.4 - Math.hypot(x, z);
}

describe('collision', () => {
  it('stops the hull at an obstacle and lets it slide round', () => {
    const s = setup();
    const post = { x: 0.3, z: -6, radius: 1 };
    s.ctx.colliders.push(post);
    s.controls.throttle = 1;
    s.run(8, () => expect(overlap(s, post)).toBeLessThan(0.06));
    expect(s.tank.position.z).toBeLessThan(-8);
  });

  it('finds its own way round an obstacle of any width that it meets off the middle', () => {
    for (const [radius, off] of [[0.25, 0.3], [1, 0.3], [3, 0.6], [4, 1.5], [5, 2]]) {
      const s = setup();
      const z = -8 - radius;
      s.ctx.colliders.push({ x: off, z, radius });
      s.controls.throttle = 1;
      s.run(10);
      expect(s.tank.position.z, `radius ${radius}, ${off} off the middle`).toBeLessThan(z);
    }
  });

  it('nods when it runs into a wall, and stays there', () => {
    const s = setup();
    s.ctx.colliders.push({ x: 0, z: -14, radius: 5 });
    s.controls.throttle = 1;
    let nod = 0;
    s.run(5, () => (nod = Math.min(nod, s.pitch())));
    expect(nod).toBeLessThan(-1);
    const at = s.tank.position.clone();
    s.run(1, () => expect(s.tank.position.distanceTo(at)).toBeLessThan(0.05));
  });

  const ram = (answer: number | null) => {
    const s = setup();
    const calls: number[][] = [];
    const car: Collider = {
      x: 0,
      z: -10,
      radius: 0.8,
      ram: (...how) => {
        calls.push(how);
        if (answer !== null) s.ctx.colliders.splice(s.ctx.colliders.indexOf(car), 1);
        return answer;
      },
    };
    s.ctx.colliders.push({ x: 9, z: 9, radius: 1 }, car);
    s.controls.throttle = 1;
    let slowest = Infinity;
    let before = s.tank.position.z;
    s.run(4, () => {
      const now = (before - s.tank.position.z) / DT;
      before = s.tank.position.z;
      if (calls.length) slowest = Math.min(slowest, now);
    });
    return { s, calls, slowest };
  };

  it('rams what gives way once, at its speed, and loses that share of it', () => {
    const { s, calls, slowest } = ram(0.4);
    expect(calls).toHaveLength(1);
    const [speed, dx, dz] = calls[0];
    expect(speed).toBeGreaterThan(0.8 * TANK_FORWARD_SPEED);
    expect(dx).toBeCloseTo(0, 2);
    expect(dz).toBeCloseTo(-1, 2);
    expect(slowest / speed).toBeGreaterThan(0.45);
    expect(slowest / speed).toBeLessThan(0.7);
    expect(s.tank.position.z).toBeLessThan(-12);
  });

  it('is stopped by what holds, and does not ram it again while it leans on it', () => {
    const { s, calls } = ram(null);
    expect(calls).toHaveLength(1);
    expect(s.tank.position.z).toBeGreaterThan(-7.5);
  });

  /** The tank stands with its nose against something and has been there for a second. */
  const lean = (answer: number | null) => {
    const s = setup();
    const hits: Array<{ speed: number; at: number }> = [];
    let time = 0;
    const thing: Collider = {
      x: 0,
      z: -TANK_LENGTH / 2 - 0.85,
      radius: 0.8,
      ram: (speed) => {
        hits.push({ speed, at: time });
        if (answer !== null) s.ctx.colliders.splice(s.ctx.colliders.indexOf(thing), 1);
        return answer;
      },
    };
    s.ctx.colliders.push(thing);
    s.run(1);
    const push = (throttle: number, seconds: number) => {
      s.controls.throttle = throttle;
      s.run(seconds, () => (time += DT));
    };
    return { s, hits, push };
  };

  it('a push from standstill builds up and then breaks what gives way', () => {
    const { s, hits, push } = lean(0.3);
    push(1, 3);
    expect(hits).toHaveLength(1);
    expect(hits[0].at).toBeGreaterThan(0.35);
    expect(hits[0].at).toBeLessThan(0.9);
    expect(hits[0].speed).toBeLessThan(0.6 * TANK_FORWARD_SPEED);
    expect(s.tank.position.z).toBeLessThan(-5);
  });

  it('takes longer at part throttle', () => {
    const full = lean(0.3);
    full.push(1, 3);
    const half = lean(0.3);
    half.push(0.5, 3);
    expect(half.hits[0].at).toBeGreaterThan(1.5 * full.hits[0].at);
  });

  it('breaks nothing without throttle, or when the throttle pulls away', () => {
    const { hits, push } = lean(0.3);
    push(0, 3);
    push(-1, 1);
    expect(hits).toHaveLength(0);
  });

  it('starts again when the driver lets go', () => {
    const { hits, push } = lean(0.3);
    for (let i = 0; i < 6; i++) {
      push(1, 0.25);
      push(0, 0.25);
    }
    expect(hits).toHaveLength(0);
  });

  it('asks what holds once, however long the push goes on', () => {
    const { s, hits, push } = lean(null);
    push(1, 6);
    expect(hits).toHaveLength(1);
    expect(s.tank.position.z).toBeGreaterThan(-1);
  });
});

describe('border', () => {
  it('stops the tank softly at the end of the map', () => {
    const s = setup();
    s.tank.position.set(0, 0, 14 - WORLD_BOUND);
    s.controls.throttle = 1;
    let sharpest = 0;
    let before = 0;
    let at = s.tank.position.z;
    s.run(8, () => {
      const now = (at - s.tank.position.z) / DT;
      at = s.tank.position.z;
      if (now < 20) sharpest = Math.max(sharpest, before - now);
      before = now;
    });
    expect(s.tank.position.z).toBeCloseTo(-WORLD_BOUND, 1);
    expect(sharpest).toBeLessThan(0.25);
    const from = s.tank.position.clone();
    s.run(1, () => expect(s.tank.position.distanceTo(from)).toBeLessThan(0.02));
    s.controls.throttle = -1;
    s.run(2);
    expect(s.tank.position.z).toBeGreaterThan(-WORLD_BOUND + 2);
  });
});

describe('water', () => {
  it('slows the tank, floats it where it is deep and lets it out on the other side', () => {
    const lake: Height = (_x, z) => {
      const d = Math.abs(z + 20);
      return d > 13 ? 0 : -4 * Math.min(1, (13 - d) / 10);
    };
    const s = setup(lake);
    s.controls.throttle = 1;
    let lowest = Infinity;
    let slowest = Infinity;
    s.run(2);
    s.run(9, () => (lowest = Math.min(lowest, s.tank.aim().position.y)));
    slowest = speed(s);
    expect(lowest).toBeGreaterThan(WATER_LEVEL - 0.6);
    s.run(5);
    expect(slowest).toBeGreaterThan(0.3 * TANK_FORWARD_SPEED);
    expect(s.tank.position.z).toBeLessThan(-34);
    expect(s.tank.position.y).toBeGreaterThan(-0.2);
  });

  it('is slower to wade through than to drive beside', () => {
    const s = setup(WATER_LEVEL - 0.5);
    s.controls.throttle = 1;
    s.run(3);
    expect(speed(s)).toBeLessThan(0.75 * TANK_FORWARD_SPEED);
    expect(speed(s)).toBeGreaterThan(0.5 * TANK_FORWARD_SPEED);
  });
});

describe('what the camera follows', () => {
  it('moves smoothly while the hull jumps over rocks', () => {
    const rocks = createRocks(flatContext(3), [-6, -9, -12, -15].map((z, i) => ({ x: i % 2 ? 1 : -1, z, scale: 0.8 }))).list;
    const s = setup(0.5, { rocks });
    s.controls.throttle = 1;
    const jerk = (read: () => number) => {
      let [a, b] = [read(), read()];
      let worst = 0;
      return { see: () => ((worst = Math.max(worst, Math.abs(read() - 2 * b + a))), ([a, b] = [b, read()])), worst: () => worst };
    };
    const point = jerk(() => s.tank.position.y);
    const hull = jerk(() => s.hull.getWorldPosition(new THREE.Vector3()).y);
    s.run(4, () => (point.see(), hull.see()));
    expect(hull.worst()).toBeGreaterThan(4 * point.worst());
    expect(point.worst()).toBeLessThan(0.004);
  });
});
