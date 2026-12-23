import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createCameraRig, viewHeight, widening } from '../src/camera';
import { CAMERA_FOV, WORLD_BOUND } from '../src/config';
import { createTerrain } from '../src/world/terrain';

const DT = 1 / 60;
/** Units per second, about what the tank does on open ground. */
const SPEED = 6;

/** Straight drives right across the map, over whatever hills lie there. */
function* drives(seed: number): Generator<{ target: THREE.Vector3; camera: THREE.PerspectiveCamera; sample: (x: number, z: number) => number }> {
  const terrain = createTerrain(new THREE.Scene(), seed);
  const sample = (x: number, z: number): number => terrain.sampleGround(x, z).height;
  for (let k = 0; k < 8; k++) {
    const heading = (k * Math.PI) / 8;
    const side = (k % 3) * 18 - 18;
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 390 / 844, 0.1, 500);
    const rig = createCameraRig(camera);
    const target = new THREE.Vector3();
    let settled = 0;
    for (let i = 0; i * DT * SPEED < 2 * WORLD_BOUND; i++) {
      const along = i * DT * SPEED - WORLD_BOUND;
      target.x = Math.sin(heading) * along + Math.cos(heading) * side;
      target.z = Math.cos(heading) * along - Math.sin(heading) * side;
      if (Math.max(Math.abs(target.x), Math.abs(target.z)) > WORLD_BOUND) continue;
      target.y = sample(target.x, target.z);
      rig.update(DT, target);
      if (++settled > 240) yield { target, camera, sample };
    }
  }
}

describe('view on tall screens', () => {
  it('is as before on wide ones, also on a phone held sideways', () => {
    for (const aspect of [1500 / 950, 1024 / 768, 852 / 278]) expect(widening(aspect)).toBe(1);
  });

  it('shows clearly more from side to side on an upright phone', () => {
    for (const aspect of [393 / 640, 360 / 560, 390 / 844]) {
      expect(widening(aspect)).toBeGreaterThan(1.3);
      expect(viewHeight(aspect) * aspect).toBeGreaterThan(14);
    }
  });
});

describe('follow camera on hills', () => {
  it('always sees the tank, near the middle of the picture', () => {
    const at = new THREE.Vector3();
    let furthest = 0;
    for (const seed of [7, 42, 2199309]) {
      for (const { target, camera, sample } of drives(seed)) {
        camera.updateMatrixWorld();
        furthest = Math.max(furthest, Math.abs(at.copy(target).project(camera).y));
        for (let t = 0.05; t < 0.6; t += 0.05) {
          at.set(target.x, target.y + 1, target.z).lerp(camera.position, t);
          if (Math.max(Math.abs(at.x), Math.abs(at.z)) > WORLD_BOUND) break;
          expect(sample(at.x, at.z)).toBeLessThan(at.y);
        }
      }
    }
    expect(furthest).toBeLessThan(0.3);
  });

  it('follows the height far more smoothly than the ground runs', () => {
    for (const seed of [7, 42, 2199309]) {
      const from = new THREE.Vector3();
      const aim = new THREE.Vector3();
      const ground = { y: [0, 0, 0], jolt: 0 };
      const view = { y: [0, 0, 0], jolt: 0 };
      let frames = 0;
      for (const { target, camera } of drives(seed)) {
        frames = from.distanceTo(target) > 1 ? 0 : frames + 1;
        from.copy(target);
        // Where the middle of the picture lies on the upright line through the tank.
        camera.getWorldDirection(aim);
        const reach = Math.hypot(target.x - camera.position.x, target.z - camera.position.z);
        const aimHeight = camera.position.y + (aim.y / Math.hypot(aim.x, aim.z)) * reach;
        for (const [track, y] of [[ground, target.y], [view, aimHeight]] as const) {
          track.y = [track.y[1], track.y[2], y];
          if (frames > 2) track.jolt += (y - 2 * track.y[1] + track.y[0]) ** 2;
        }
      }
      expect(Math.sqrt(view.jolt / ground.jolt), `seed ${seed}`).toBeLessThan(0.2);
    }
  });
});
