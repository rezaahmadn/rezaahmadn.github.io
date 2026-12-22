/**
 * scenery/index.ts — draws the layout and makes it react to the tank and its shells.
 *
 * One InstancedMesh per model. Every frame each mesh is filled with only the props
 * near the view, so the cost follows what is on screen and not the size of the world.
 *
 * Every prop hangs on the same damped spring (catalog.ts). A shell gives it a kick
 * along its path; the tank pushes soft plants down. A felled tree leaves the spring:
 * it topples over its stump, bounces once, then sinks and dissolves.
 */

import * as THREE from 'three';
import type { Collider, GameContext, ScenerySystem } from '../../types';
import { kindOf, type Kind, type KindName } from './catalog';
import type { Layout, Prop } from './layout';
import { SCENERY_DEPTH, SCENERY_MATERIAL, sceneryModels, WIND } from './models';
import { createPuffs } from './puffs';
import { createWires } from './wires';

/** A shell covers up to this much ground between two frames; test that far back. */
const SHELL_SWEEP = 1;
/** Half the tank, for what it drives over. */
const TANK_REACH = 1.7;
/** Lean of a plant right under the tank. */
const FLAT = 1.25;
const MAX_GIVES = 3;
/** A flattened plant is this much shorter. */
const SQUASH = 0.45;
const REST_EPS = 1e-3;

const FALL_START = 0.9;
const FALL_GRAVITY = 6;
const BOUNCE = 0.3;
const LIE_SECONDS = 0.8;
const SINK_SECONDS = 1.3;

/** A tree hides the tank when it stands this close to the line toward the camera. */
const VEIL_WIDTH = 1.6;
const VEIL_OPACITY = 0.38;
const VEIL_SPEED = 5;

type Phase = 'stands' | 'falls' | 'lies' | 'gone';

export interface LiveProp extends Prop {
  spec: Kind;
  /** Heading, plus the slope of the ground for things on wheels. */
  base: THREE.Quaternion;
  /** Lean as a vector: its direction on the ground, its length in radians. */
  tiltX: number;
  tiltZ: number;
  speedX: number;
  speedZ: number;
  /** Lean the spring returns to. */
  goalX: number;
  goalZ: number;
  phase: Phase;
  fallX: number;
  fallZ: number;
  angle: number;
  spin: number;
  age: number;
  bounced: boolean;
  opacity: number;
  colliders: Collider[];
  /** Its matrix has to be written again. */
  dirty: boolean;
  matrix: THREE.Matrix4;
}

/** One model of one kind: the prop itself, or the stump that stays behind. */
interface Batch {
  mesh: THREE.InstancedMesh;
  fx: THREE.InstancedBufferAttribute;
  props: LiveProp[];
  stump: boolean;
  /** Which prop each instance slot holds. */
  slots: Array<LiveProp | null>;
}

const UP = new THREE.Vector3(0, 1, 0);
const WHEELED: ReadonlySet<KindName> = new Set<KindName>(['angkot', 'bajaj', 'becak', 'gerobak', 'motorbike', 'bicycle']);

const _axis = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _arm = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _lean = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _sphere = new THREE.Sphere();
const _frustum = new THREE.Frustum();
const _view = new THREE.Matrix4();

function leanTo(x: number, z: number, angle: number): THREE.Quaternion {
  return _lean.setFromAxisAngle(_axis.set(z, 0, -x), angle);
}

function writeMatrix(p: LiveProp): void {
  const falling = p.phase === 'falls' || p.phase === 'lies';
  if (falling && p.spec.snap) {
    const cut = p.spec.snap.cut * p.scale;
    // The butt slides off the stump and drops to the ground as the tree goes over.
    const off = Math.min(1, p.angle / p.spec.snap.rest) ** 2;
    const sunk = p.phase === 'lies' ? Math.max(0, p.age - LIE_SECONDS) * 0.9 : 0;
    leanTo(p.fallX, p.fallZ, p.angle);
    _arm.set(0, -cut, 0).applyQuaternion(_lean);
    _pos.set(p.x + p.fallX * off * 0.5, p.y + cut * (1 - 0.7 * off) - sunk, p.z + p.fallZ * off * 0.5).add(_arm);
    p.matrix.compose(_pos, _lean.multiply(p.base), _scale.setScalar(p.scale));
    return;
  }
  const angle = Math.hypot(p.tiltX, p.tiltZ);
  if (angle > 1e-5) leanTo(p.tiltX / angle, p.tiltZ / angle, angle);
  else _lean.identity();
  const flat = p.spec.soft === 'springs' ? 1 - SQUASH * Math.min(1, angle / FLAT) : 1;
  p.matrix.compose(_pos.set(p.x, p.y, p.z), _lean.multiply(p.base), _scale.set(p.scale, p.scale * flat, p.scale));
}

function bringToLife(ctx: GameContext, prop: Prop): LiveProp {
  const spec = kindOf(prop.kind);
  const base = new THREE.Quaternion().setFromAxisAngle(UP, prop.yaw);
  if (WHEELED.has(prop.kind)) {
    base.premultiply(_turn.setFromUnitVectors(UP, ctx.sampleGround(prop.x, prop.z).normal));
  }
  const cos = Math.cos(prop.yaw);
  const sin = Math.sin(prop.yaw);
  const colliders = spec.solid.map(([x, z, radius]) => ({
    x: prop.x + (x * cos + z * sin) * prop.scale,
    z: prop.z + (z * cos - x * sin) * prop.scale,
    radius: radius * prop.scale,
  }));
  const live: LiveProp = {
    ...prop, spec, base, colliders,
    tiltX: 0, tiltZ: 0, speedX: 0, speedZ: 0, goalX: 0, goalZ: 0,
    phase: 'stands', fallX: 0, fallZ: 0, angle: 0, spin: 0, age: 0, bounced: false,
    opacity: 1, dirty: false, matrix: new THREE.Matrix4(),
  };
  writeMatrix(live);
  return live;
}

export function createScenery(
  ctx: GameContext,
  layout: Layout,
): { objects: THREE.Object3D[]; colliders: Collider[]; scenery: ScenerySystem } {
  const props = layout.props.map((p) => bringToLife(ctx, p));
  const colliders = props.flatMap((p) => p.colliders);
  ctx.colliders.push(...colliders);

  const models = sceneryModels(ctx.assets);
  const batches: Batch[] = [];
  const addBatch = (geometry: THREE.BufferGeometry | undefined, members: LiveProp[], stump: boolean): void => {
    if (!geometry) return;
    const mesh = new THREE.InstancedMesh(geometry, SCENERY_MATERIAL, members.length);
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(members.length * 2), 2);
    fx.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aFx', fx);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(members.length * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.customDepthMaterial = SCENERY_DEPTH;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // its instances are culled one by one below
    mesh.count = 0;
    ctx.scene.add(mesh);
    batches.push({ mesh, fx, props: members, stump, slots: members.map(() => null) });
  };
  for (const kind of new Set(props.map((p) => p.kind))) {
    const members = props.filter((p) => p.kind === kind);
    addBatch(models.get(kind), members, false);
    addBatch(models.get(`${kind}-stump`), members, true);
  }

  const wires = createWires(layout.spans.map(([a, b]) => [props[a], props[b]]));
  const puffs = createPuffs();
  ctx.scene.add(wires.mesh, puffs.mesh);

  // --- Reactions -------------------------------------------------------------------

  function fell(p: LiveProp, x: number, z: number): void {
    p.phase = 'falls';
    p.fallX = x;
    p.fallZ = z;
    p.angle = Math.hypot(p.tiltX, p.tiltZ);
    p.spin = FALL_START;
    for (const c of p.colliders) {
      const i = ctx.colliders.indexOf(c);
      if (i >= 0) ctx.colliders.splice(i, 1);
    }
  }

  function react(p: LiveProp, dir: THREE.Vector3): void {
    const len = Math.hypot(dir.x, dir.z) || 1;
    const x = dir.x / len;
    const z = dir.z / len;
    const high = p.spec.height * p.scale;
    if (p.spec.puff === 'leaf') puffs.leaves(p.x, p.y + high * 0.7, p.z, p.spec.hit * p.scale, p.tint);
    else puffs.dust(p.x, p.y + high * 0.5, p.z, p.spec.hit * p.scale);
    if (p.spec.snap) {
      fell(p, x, z);
      return;
    }
    const { kick, lean = 0 } = p.spec.swing;
    p.speedX += x * kick;
    p.speedZ += z * kick;
    if (lean && Math.hypot(p.goalX, p.goalZ) < lean * (p.spec.soft ? 0.5 : MAX_GIVES - 0.5)) {
      p.goalX += x * lean;
      p.goalZ += z * lean;
    }
  }

  function hitTest(p: THREE.Vector3, dir: THREE.Vector3): boolean {
    for (const prop of props) {
      if (prop.phase !== 'stands') continue;
      const r = prop.spec.hit * prop.scale;
      const dx = prop.x - p.x;
      const dz = prop.z - p.z;
      const reach = r + SHELL_SWEEP;
      if (dx * dx + dz * dz > reach * reach) continue;
      if (p.y > prop.y + prop.spec.height * prop.scale || p.y < prop.y - 1) continue;
      // Closest point to the prop on the stretch the shell just flew.
      const back = THREE.MathUtils.clamp(-(dx * dir.x + dz * dir.z), 0, SHELL_SWEEP);
      const ex = dx + dir.x * back;
      const ez = dz + dir.z * back;
      if (ex * ex + ez * ez > r * r) continue;
      react(prop, dir);
      return true;
    }
    return false;
  }

  /** The tank leans soft props away from itself, the more the closer it is. */
  function press(p: LiveProp, tank: THREE.Vector3, dt: number): void {
    const dx = p.x - tank.x;
    const dz = p.z - tank.z;
    const d = Math.hypot(dx, dz);
    const near = 1 - (d - TANK_REACH * 0.5) / (TANK_REACH * 0.5 + p.spec.room * p.scale);
    if (near > 0) {
      const lean = FLAT * Math.min(1, near * 1.4);
      if (lean > Math.hypot(p.goalX, p.goalZ)) {
        p.goalX = (d > 0.05 ? dx / d : 1) * lean;
        p.goalZ = (d > 0.05 ? dz / d : 0) * lean;
      }
    } else if (p.spec.soft === 'springs') {
      const ease = Math.exp(-0.9 * dt);
      p.goalX *= ease;
      p.goalZ *= ease;
    }
  }

  function swing(p: LiveProp, dt: number): void {
    const { stiffness, damping } = p.spec.swing;
    p.speedX += ((p.goalX - p.tiltX) * stiffness - p.speedX * damping) * dt;
    p.speedZ += ((p.goalZ - p.tiltZ) * stiffness - p.speedZ * damping) * dt;
    const still =
      Math.abs(p.speedX) + Math.abs(p.speedZ) < REST_EPS * 4 &&
      Math.abs(p.goalX - p.tiltX) + Math.abs(p.goalZ - p.tiltZ) < REST_EPS;
    if (still) return;
    p.tiltX += p.speedX * dt;
    p.tiltZ += p.speedZ * dt;
    p.dirty = true;
  }

  function topple(p: LiveProp, dt: number): void {
    const { rest } = p.spec.snap!;
    p.dirty = true;
    if (p.phase === 'lies') {
      p.age += dt;
      const sinking = p.age - LIE_SECONDS;
      p.opacity = 1 - THREE.MathUtils.clamp(sinking / SINK_SECONDS, 0, 1);
      if (sinking >= SINK_SECONDS) p.phase = 'gone';
      return;
    }
    p.spin += (1 + Math.sin(p.angle) * FALL_GRAVITY) * dt;
    p.angle += p.spin * dt;
    if (p.angle < rest || p.spin < 0) return;
    p.angle = rest;
    if (p.bounced) {
      p.phase = 'lies';
      return;
    }
    p.bounced = true;
    p.spin *= -BOUNCE;
    const reach = p.spec.height * p.scale * 0.7 * Math.sin(rest);
    puffs.dust(p.x + p.fallX * reach, p.y + 0.2, p.z + p.fallZ * reach, 1.4 * p.scale);
    puffs.leaves(p.x + p.fallX * reach, p.y + 0.8, p.z + p.fallZ * reach, 1.4 * p.scale, p.tint);
  }

  /** Trees between the camera and the tank turn half transparent. */
  function veil(p: LiveProp, tank: THREE.Vector3, dt: number): void {
    const dx = p.x - tank.x;
    const dz = p.z - tank.z;
    const along = (dx * camX + dz * camZ) / camFlat;
    const across = Math.abs(dx * camZ - dz * camX) / camFlat;
    const top = p.y + p.spec.height * p.scale - tank.y;
    const hides = along > 0.3 && across < VEIL_WIDTH + p.spec.hit * p.scale && top > (along * camY) / camFlat;
    const goal = hides ? VEIL_OPACITY : 1;
    if (p.opacity === goal) return;
    const step = VEIL_SPEED * dt;
    p.opacity = goal > p.opacity ? Math.min(goal, p.opacity + step) : Math.max(goal, p.opacity - step);
    p.dirty = true;
  }

  // --- Drawing -----------------------------------------------------------------------

  const camera = ctx.camera;
  let camX = 1;
  let camY = 1;
  let camZ = 1;
  let camFlat = 1;

  /** In view, or close enough outside it to cast a shadow into it. */
  function inView(p: LiveProp): boolean {
    const h = p.spec.height * p.scale;
    _sphere.center.set(p.x, p.y + h * 0.5, p.z);
    _sphere.radius = h + p.spec.room * p.scale;
    return _frustum.intersectsSphere(_sphere);
  }

  function fill(b: Batch): void {
    const { mesh, fx } = b;
    const color = mesh.instanceColor!;
    let n = 0;
    let written = false;
    for (const p of b.props) {
      if ((p.phase === 'gone' && !b.stump) || !inView(p)) continue;
      if (b.slots[n] !== p || (p.dirty && !b.stump)) {
        if (b.stump) mesh.setMatrixAt(n, stumps.get(p)!);
        else mesh.setMatrixAt(n, p.matrix);
        color.setXYZ(n, p.tint[0], p.tint[1], p.tint[2]);
        fx.setXY(n, b.stump ? 1 : p.opacity, p.spec.sway ?? 0);
        b.slots[n] = p;
        written = true;
      }
      n++;
    }
    for (let i = n; i < mesh.count; i++) b.slots[i] = null;
    mesh.count = n;
    if (!written) return;
    mesh.instanceMatrix.needsUpdate = true;
    color.needsUpdate = true;
    fx.needsUpdate = true;
  }

  // A stump keeps the matrix its tree had while it stood.
  const stumps = new Map(props.filter((p) => p.spec.snap?.cut).map((p) => [p, p.matrix.clone()]));

  function update(dt: number, tank: THREE.Vector3): void {
    WIND.time.value += dt;
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    camX = camera.position.x - tank.x;
    camY = camera.position.y - tank.y;
    camZ = camera.position.z - tank.z;
    camFlat = Math.hypot(camX, camZ) || 1;

    for (const p of props) {
      if (p.phase === 'gone') continue;
      if (p.phase === 'stands') {
        if (p.spec.soft) press(p, tank, dt);
        swing(p, dt);
        if (p.spec.sway) veil(p, tank, dt);
      } else {
        topple(p, dt);
      }
      if (p.dirty) writeMatrix(p);
    }
    wires.update();
    for (const b of batches) fill(b);
    for (const p of props) p.dirty = false;
    puffs.update(dt);
  }

  return { objects: [...batches.map((b) => b.mesh), wires.mesh, puffs.mesh], colliders, scenery: { update, hitTest } };
}
