/**
 * tank/rig.ts — turns the tank GLB (scripts/build-tank.mjs) into a posable rig.
 *
 * Draws the whole tank in seven calls: hull, turret, barrel, and one instanced
 * mesh each for the links, road wheels, sprockets and idlers of both sides.
 *
 *   model               the GLB's frame: X forward, Y up, Z right, metres
 *   ├ body              rocks on the suspension
 *   │  ├ hull
 *   │  └ turret ─ barrel ─ muzzle (local +X is the line of fire)
 *   └ links, wheels, sprockets, idlers
 */

import * as THREE from 'three';
import { createBelt, type GearSpec } from './belt';

export const SIDES = [-1, 1] as const;
/** Every fourth link is worn bright, so the eye can follow the belt at speed. */
const WORN_EVERY = 4;
const LINK_TONE = new THREE.Color(1, 1, 1);
const LINK_WORN = new THREE.Color(2.6, 2.4, 2.1);

/** Pose of one side's running gear; index 0 is the left track, 1 the right. */
export interface TrackPose {
  /** Metres the belt has run; forward travel counts up. */
  distance: number;
  /** Each road wheel's height above rest, front to rear. */
  wheels: Float32Array;
  /** Height above rest of the idler and the sprocket, which hang on the hull. */
  front: number;
  rear: number;
}

export interface TankRig {
  model: THREE.Object3D;
  body: THREE.Object3D;
  turret: THREE.Object3D;
  barrel: THREE.Object3D;
  muzzle: THREE.Object3D;
  gear: GearSpec;
  /** Length of the hull, without the barrel. */
  hullLength: number;
  poseTracks(tracks: readonly [TrackPose, TrackPose]): void;
}

export function createRig(scene: THREE.Object3D): TankRig {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  material.name = 'tank';

  const part = (name: string): THREE.Object3D => {
    const found = scene.getObjectByName(name);
    if (!found) throw new Error(`tank GLB has no "${name}"`);
    return found;
  };
  const geometry = (name: string): THREE.BufferGeometry => {
    const geo = (part(name) as THREE.Mesh).geometry.toNonIndexed();
    geo.computeVertexNormals();
    return geo;
  };

  const model = part('tank');
  const gear = model.userData as GearSpec;
  const body = new THREE.Group();
  body.name = 'body';
  const turret = part('turret');
  const barrel = part('barrel');
  for (const name of ['hull', 'turret', 'barrel']) {
    const mesh = part(name) as THREE.Mesh;
    mesh.geometry = geometry(name);
    mesh.material = material;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  const hull = part('hull') as THREE.Mesh;
  hull.geometry.computeBoundingBox();
  const { min, max } = hull.geometry.boundingBox!;

  const instanced = (name: string, count: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geometry(name), material, count);
    mesh.name = `${name}s`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return mesh;
  };
  const road = gear.roadX.length;
  const links = instanced('link', gear.links * 2);
  // The belts close the gap between the hull's shadow and the ground.
  links.castShadow = true;
  for (let i = 0; i < links.count; i++) {
    links.setColorAt(i, (i % gear.links) % WORN_EVERY === 0 ? LINK_WORN : LINK_TONE);
  }
  const wheels = instanced('wheel', road * 2);
  const sprockets = instanced('sprocket', 2);
  const idlers = instanced('idler', 2);

  body.add(hull, turret);
  model.clear();
  model.add(body, links, wheels, sprockets, idlers);

  const belt = createBelt(gear);
  const placed = new Float32Array(gear.links * 3);
  const matrix = new THREE.Matrix4();
  const outward = [new THREE.Matrix4().makeRotationY(Math.PI), new THREE.Matrix4()];

  function setWheel(mesh: THREE.InstancedMesh, index: number, side: number, x: number, y: number, r: number, distance: number): void {
    matrix.makeRotationZ(-distance / r).multiply(outward[side]);
    matrix.setPosition(x, y, SIDES[side] * gear.half);
    mesh.setMatrixAt(index, matrix);
  }

  function poseTracks(tracks: readonly [TrackPose, TrackPose]): void {
    for (let side = 0; side < 2; side++) {
      const { distance, wheels: lift, front, rear } = tracks[side];
      belt.place(lift, front, rear, distance, placed);
      for (let i = 0; i < gear.links; i++) {
        matrix.makeRotationZ(placed[i * 3 + 2]);
        matrix.setPosition(placed[i * 3], placed[i * 3 + 1], SIDES[side] * gear.half);
        links.setMatrixAt(side * gear.links + i, matrix);
      }
      for (let i = 0; i < road; i++) {
        setWheel(wheels, side * road + i, side, gear.roadX[i], gear.roadY + lift[i], gear.roadR + gear.belt, distance);
      }
      setWheel(sprockets, side, side, gear.rearX, gear.endY + rear, gear.endR, distance);
      setWheel(idlers, side, side, gear.frontX, gear.endY + front, gear.endR, distance);
    }
    links.instanceMatrix.needsUpdate = true;
    wheels.instanceMatrix.needsUpdate = true;
    sprockets.instanceMatrix.needsUpdate = true;
    idlers.instanceMatrix.needsUpdate = true;
  }

  return { model, body, turret, barrel, muzzle: part('muzzle'), gear, hullLength: max.x - min.x, poseTracks };
}
