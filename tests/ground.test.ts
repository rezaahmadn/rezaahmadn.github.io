import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createTerrain } from '../src/world/terrain';
import { createGrass, createTrack } from '../src/world/grass';
import { sceneryModels } from '../src/world/scenery/models';
import { bringToLife } from '../src/world/scenery/prop';
import {
  CAMERA_OFFSET,
  SHELL_GRAVITY,
  SHELL_SPEED,
  SITE_LOT_RADIUS,
  SPAWN_FLAT_RADIUS,
  WATER_LEVEL,
  WORLD_BOUND,
  WORLD_SIZE,
} from '../src/config';
import { preparedWorldFactory, type PreparedWorld } from './helpers/fakeContext';

const SEEDS = [7, 11, 1256748, ...Array.from({ length: 12 }, (_, i) => (i + 1) * 104729)];

const RIM = WORLD_SIZE / 2;

describe('prepared ground', () => {
  let worlds: PreparedWorld[];

  beforeAll(async () => {
    worlds = SEEDS.map(await preparedWorldFactory());
  }, 30000);

  it('is level and dry under every lot', () => {
    for (const { seed, terrain, spots } of worlds) {
      for (const { site, position: p } of spots) {
        const level = terrain.sampleGround(p.x, p.z).height;
        expect(level, `seed ${seed}: ${site.id}`).toBeGreaterThan(WATER_LEVEL);
        let worst = 0;
        for (let a = 0; a < 32; a++) {
          for (const r of [0.35, 0.7, 1]) {
            const x = p.x + Math.cos((a / 16) * Math.PI) * r * SITE_LOT_RADIUS;
            const z = p.z + Math.sin((a / 16) * Math.PI) * r * SITE_LOT_RADIUS;
            worst = Math.max(worst, Math.abs(terrain.sampleGround(x, z).height - level));
          }
        }
        expect(worst, `seed ${seed}: ${site.id}`).toBeLessThan(0.001);
      }
    }
  });

  it('has hills to climb, and leaves most of them easy to drive', () => {
    for (const { seed, terrain } of worlds) {
      let highest = 0;
      let land = 0;
      let steep = 0;
      for (let x = -WORLD_BOUND; x <= WORLD_BOUND; x++) {
        for (let z = -WORLD_BOUND; z <= WORLD_BOUND; z++) {
          const { height, normal } = terrain.sampleGround(x, z);
          if (height < WATER_LEVEL) continue;
          highest = Math.max(highest, height);
          land++;
          if (normal.y < Math.cos((20 * Math.PI) / 180)) steep++;
        }
      }
      expect(highest, `seed ${seed}`).toBeGreaterThan(5);
      expect(steep / land, `seed ${seed}`).toBeLessThan(0.16);
    }
  });

  it('is flat where the tank starts', () => {
    for (const { seed, terrain } of worlds) {
      for (let a = 0; a < 16; a++) {
        const [x, z] = [Math.cos(a) * (SPAWN_FLAT_RADIUS - 2), Math.sin(a) * (SPAWN_FLAT_RADIUS - 2)];
        expect(Math.abs(terrain.sampleGround(x, z).height), `seed ${seed}`).toBeLessThan(0.1);
      }
    }
  });

  it('gives every building of the scenery and both parked tanks a floor: no corner in the air, none deep in the ground', () => {
    const corner = new THREE.Vector3();
    for (const { seed, ctx, terrain, layout } of worlds) {
      const models = sceneryModels(ctx.assets);
      expect(layout.props.filter((p) => /tank/.test(p.kind)), `seed ${seed}`).toHaveLength(2);
      for (const p of layout.props) {
        if (!/^house|tank|warung|stall|guard/.test(p.kind)) continue;
        const { min, max } = new THREE.Box3().setFromBufferAttribute(models.get(p.kind)!.getAttribute('position') as THREE.BufferAttribute);
        const { matrix } = bringToLife(ctx, p);
        const at = `seed ${seed}: ${p.kind} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`;
        for (const x of [min.x * 0.85, max.x * 0.85]) {
          for (const z of [min.z * 0.85, max.z * 0.85]) {
            corner.set(x, min.y, z).applyMatrix4(matrix);
            const ground = terrain.sampleGround(corner.x, corner.z).height;
            expect(corner.y, at).toBeLessThan(ground + 0.05);
            corner.set(x, 0, z).applyMatrix4(matrix);
            expect(corner.y, at).toBeGreaterThan(ground - 0.75);
          }
        }
      }
    }
  });

  it('never stands between the camera and a site', () => {
    const run = Math.hypot(CAMERA_OFFSET.x, CAMERA_OFFSET.z);
    for (const { seed, terrain, spots } of worlds) {
      for (const { site, position: p } of spots) {
        const foot = terrain.sampleGround(p.x, p.z).height + 0.1;
        for (let across = -SITE_LOT_RADIUS; across <= SITE_LOT_RADIUS; across += 2) {
          for (let d = 0; d < 30; d += 0.5) {
            const x = p.x + (CAMERA_OFFSET.x * d) / run + across * Math.SQRT1_2;
            const z = p.z + (CAMERA_OFFSET.z * d) / run - across * Math.SQRT1_2;
            const sight = foot + (CAMERA_OFFSET.y * d) / run;
            expect(terrain.sampleGround(x, z).height, `seed ${seed}: ${site.id}`).toBeLessThan(sight);
          }
        }
      }
    }
  });

  it('lets a shell from the road in front of every site reach it', () => {
    const missed: string[] = [];
    for (const { seed, terrain, spots, roads } of worlds) {
      for (const { site, position: p } of spots) {
        const hits = Array.from({ length: 48 }, (_, i) => (i / 24) * Math.PI).some((a) => {
          const [ux, uz] = [Math.cos(a), Math.sin(a)];
          const from = { x: p.x + ux * 11, z: p.z + uz * 11 };
          if (roads.distance(from.x, from.z) > 0) return false;
          const { height, normal } = terrain.sampleGround(from.x, from.z);
          // The gun follows the slope the tank stands on.
          const direction = new THREE.Vector3(-ux, 0, -uz).applyQuaternion(
            new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal),
          );
          const shell = new THREE.Vector3(from.x, height + 1.4, from.z);
          const velocity = direction.multiplyScalar(SHELL_SPEED);
          for (let t = 0; t < 1; t += 1 / 60) {
            velocity.y += SHELL_GRAVITY / 60;
            shell.addScaledVector(velocity, 1 / 60);
            if (Math.hypot(shell.x - p.x, shell.z - p.z) < SITE_LOT_RADIUS) return true;
            if (shell.y < terrain.sampleGround(shell.x, shell.z).height) return false;
          }
          return false;
        });
        if (!hits) missed.push(`seed ${seed}: ${site.id}`);
      }
    }
    expect(missed).toEqual([]);
  });

  it('never drowns ground that was dry', () => {
    const drowned: string[] = [];
    for (const { seed, terrain } of worlds) {
      const natural = createTerrain(new THREE.Scene(), seed);
      for (let x = -WORLD_BOUND; x <= WORLD_BOUND; x++) {
        for (let z = -WORLD_BOUND; z <= WORLD_BOUND; z++) {
          if (natural.sampleGround(x, z).height > WATER_LEVEL + 0.1 && terrain.sampleGround(x, z).height <= WATER_LEVEL) {
            drowned.push(`seed ${seed} at ${x},${z}`);
          }
        }
      }
    }
    expect(drowned).toEqual([]);
  });

  it('runs on past the rim of the map without a gap', () => {
    const { ctx, terrain } = worlds[0];
    const hills = ctx.scene.getObjectByName('hills') as THREE.Mesh;
    const down = new THREE.Raycaster();
    for (let along = 2 - RIM; along <= RIM - 2; along += 4) {
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const at = (r: number): [number, number] => [ox * r + oz * along, oz * r + ox * along];
        const [x, z] = at(RIM + 0.01);
        down.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
        const [hit] = down.intersectObject(hills, false);
        expect(hit?.point.y).toBeCloseTo(terrain.sampleGround(...at(RIM - 0.01)).height, 1);
      }
    }
  });

  it('samples the hills beyond the rim where they are drawn', () => {
    const { ctx, terrain } = worlds[0];
    const hills = ctx.scene.getObjectByName('hills') as THREE.Mesh;
    const down = new THREE.Raycaster();
    let highest = 0;
    for (let a = 0; a < 200; a++) {
      const r = RIM * Math.SQRT2 + 2 + (a % 9) * 5;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      down.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
      const { height } = terrain.sampleGround(x, z);
      expect(height, `at ${x},${z}`).toBeCloseTo(down.intersectObject(hills, false)[0].point.y, 3);
      highest = Math.max(highest, height);
    }
    expect(highest).toBeGreaterThan(3);
  });

  it('grows grass on open ground only', () => {
    const { ctx, terrain, roads, spots } = worlds[0];
    const before = new Set(ctx.scene.children);
    const grass = createGrass(ctx, spots, roads, { isSand: terrain.isSand });
    grass.update(1 / 60, new THREE.Vector3());

    const matrix = new THREE.Matrix4();
    const foot = new THREE.Vector3();
    let tufts = 0;
    for (const mesh of ctx.scene.children.filter((o) => !before.has(o)) as THREE.InstancedMesh[]) {
      for (let i = 0; i < mesh.instanceMatrix.count; i++) {
        mesh.getMatrixAt(i, matrix);
        foot.setFromMatrixPosition(matrix);
        expect(roads.distance(foot.x, foot.z)).toBeGreaterThan(0);
        expect(foot.y).toBeGreaterThan(WATER_LEVEL);
        for (const { position: p } of spots) {
          expect(Math.hypot(foot.x - p.x, foot.z - p.z)).toBeGreaterThan(SITE_LOT_RADIUS);
        }
        tufts++;
      }
    }
    expect(tufts).toBeGreaterThan(2000);
  });
});

describe('the track the tank leaves in the grass', () => {
  const pressedAt = (track: ReturnType<typeof createTrack>, x: number): number =>
    Math.max(...track.points.filter((p) => Math.hypot(p.x - x, p.y) < 1).map((p) => p.z), 0);

  it('stays pressed behind a moving tank, then stands up again', () => {
    const track = createTrack();
    const tank = new THREE.Vector3();
    for (; tank.x < 12; tank.x += 0.13) track.update(1 / 60, tank);
    for (let x = 2; x <= 12; x++) expect(pressedAt(track, x), `at ${x}`).toBeGreaterThan(0.5);
    expect(pressedAt(track, 11)).toBeGreaterThan(pressedAt(track, 2));

    for (let i = 0; i < 60 * 6; i++) track.update(1 / 60, tank);
    expect(pressedAt(track, 5)).toBe(0);
    expect(pressedAt(track, 12)).toBe(1);
  });
});
