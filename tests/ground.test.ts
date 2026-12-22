import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createGrass, createTrack } from '../src/world/grass';
import { SITE_LOT_RADIUS, WATER_LEVEL } from '../src/config';
import { preparedWorldFactory, terrainContextFactory, type PreparedWorld } from './helpers/fakeContext';

const SEEDS = [7, 11, 1256748, ...Array.from({ length: 12 }, (_, i) => (i + 1) * 104729)];

describe('prepared ground', () => {
  let worlds: PreparedWorld[];
  let naturalHeight: (x: number, z: number) => number;

  beforeAll(async () => {
    worlds = SEEDS.map(await preparedWorldFactory());
    const natural = (await terrainContextFactory())(1);
    naturalHeight = (x, z) => natural.sampleGround(x, z).height;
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

  it('never drowns ground that was dry', () => {
    const drowned: string[] = [];
    for (const { seed, terrain } of worlds) {
      for (let x = -49; x < 50; x++) {
        for (let z = -49; z < 50; z++) {
          if (naturalHeight(x, z) > WATER_LEVEL && terrain.sampleGround(x, z).height <= WATER_LEVEL) {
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
    for (let along = -48; along <= 48; along += 4) {
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const at = (r: number): [number, number] => [ox * r + oz * along, oz * r + ox * along];
        const [x, z] = at(50.01);
        down.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
        const [hit] = down.intersectObject(hills, false);
        expect(hit?.point.y).toBeCloseTo(terrain.sampleGround(...at(49.99)).height, 1);
      }
    }
  });

  it('samples the hills beyond the rim where they are drawn', () => {
    const { ctx, terrain } = worlds[0];
    const hills = ctx.scene.getObjectByName('hills') as THREE.Mesh;
    const down = new THREE.Raycaster();
    let highest = 0;
    for (let a = 0; a < 200; a++) {
      const r = 72 + (a % 9) * 5;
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
