/**
 * scenery/index.ts — draws the layout and makes it react to the tank and its shells.
 *
 * What stands hangs on a damped spring (prop.ts); the tank pushes soft plants down and a
 * shell gives everything a kick. What a hit breaks (catalog.ts, `breaks`) leaves the
 * spring in one of three ways: it topples over its stump, turns into a wreck that the
 * tank flattens (wrecks.ts), or comes apart in pieces (ruins.ts). The tank breaks things
 * through `Collider.ram`; what is too light to have a collider it simply drives over.
 */

import * as THREE from 'three';
import type { Collider, GameContext, ScenerySystem } from '../../types';
import { createBatch, type Batch } from './batch';
import { CRAWL } from './catalog';
import { createDebris } from './debris';
import { Footprint } from './footprint';
import type { Layout } from './layout';
import { STANDING, sceneryModels, TANK_SPOT, WIND } from './models';
import { bringToLife, fell, FLAT, roll, swing, topple, writeMatrix, type LiveProp, type Target } from './prop';
import { createPuffs } from './puffs';
import { createRuins } from './ruins';
import { createWires } from './wires';
import { createWrecks } from './wrecks';

/** Half the tank, for the plants it pushes down. */
const TANK_REACH = 1.7;
/** Height of its middle above the ground. */
const TANK_MIDDLE = 0.9;
const MAX_GIVES = 3;
/** What a shell does compared to a ram: as hard as this speed. */
const SHELL_PUSH = 2.6;
const SHELL_LIFT = 2.4;
/** Pause between two nudges of a thing that holds (s). */
const NUDGE_EVERY = 0.35;
/** Rams faster than this strike sparks off a tank on display. */
const SPARKS_FROM = 1.2;

const _path = new THREE.Vector3();
const _at = new THREE.Vector3();
const _sphere = new THREE.Sphere();
const _frustum = new THREE.Frustum();
const _view = new THREE.Matrix4();

/** How far along `from` → `to` (0..1) the line enters the cylinder; Infinity if it does not. */
function entry(from: THREE.Vector3, to: THREE.Vector3, t: Target, top: number): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const fx = from.x - t.x;
  const fz = from.z - t.z;
  const a = dx * dx + dz * dz;
  const b = fx * dx + fz * dz;
  const root = b * b - a * (fx * fx + fz * fz - t.radius * t.radius);
  if (root < 0 || a === 0) return Infinity;
  let start = (-b - Math.sqrt(root)) / a;
  let end = (-b + Math.sqrt(root)) / a;
  const dy = to.y - from.y;
  if (dy !== 0) {
    const atBottom = (t.bottom - from.y) / dy;
    const atTop = (top - from.y) / dy;
    start = Math.max(start, Math.min(atBottom, atTop));
    end = Math.min(end, Math.max(atBottom, atTop));
  } else if (from.y < t.bottom || from.y > top) {
    return Infinity;
  }
  return start > -1e-6 && start <= Math.min(end, 1) ? Math.max(0, start) : Infinity;
}

export function createScenery(
  ctx: GameContext,
  layout: Layout,
): { objects: THREE.Object3D[]; colliders: Collider[]; scenery: ScenerySystem } {
  const props = layout.props.map((p) => bringToLife(ctx, p));
  const colliders = props.flatMap((p) => p.colliders);
  for (const p of props) for (const c of p.colliders) c.ram = (speed, dx, dz) => ram(p, speed, dx, dz);
  ctx.colliders.push(...colliders);

  const models = sceneryModels(ctx.assets);
  const puffs = createPuffs();
  const debris = createDebris(ctx);
  const foot = new Footprint();
  const wrecks = createWrecks(ctx, props, models);
  const ruins = createRuins(ctx, props, models, puffs, debris);
  const wires = createWires(layout.spans.map(([a, b]) => [props[a], props[b]]), ctx.sampleGround);

  // --- What each model draws ---------------------------------------------------------

  const batches: Batch[] = [];
  // A stump keeps the matrix its tree or post had while it stood.
  const stumps = new Map(props.filter((p) => p.spec.snap?.cut).map((p) => [p, p.matrix.clone()]));
  const addBatch = (name: string, kind: string, shows: (p: LiveProp) => boolean, matrixOf: (p: LiveProp) => THREE.Matrix4, opacityOf: (p: LiveProp) => number): void => {
    const geometry = models.get(name);
    if (!geometry) return;
    batches.push(
      createBatch({
        name, geometry, look: STANDING, shows,
        members: props.filter((p) => p.kind === kind),
        attributes: { aFx: 2 },
        write: (p, n, mesh, { aFx }) => {
          mesh.setMatrixAt(n, matrixOf(p));
          aFx.setXY(n, opacityOf(p), p.spec.sway ?? 0);
        },
      }),
    );
  };
  for (const kind of new Set(props.map((p) => p.kind))) {
    if (kind === 'rocks') continue; // drawn by rocks.ts
    addBatch(kind, kind, (p) => p.phase !== 'gone' && p.phase !== 'broken', (p) => p.matrix, (p) => p.opacity);
    // A tree is modelled without its stump; the foot of a post shows only once it is broken.
    addBatch(`${kind}-stump`, kind, (p) => !p.spec.snap?.stays || p.phase !== 'stands', (p) => stumps.get(p)!, () => 1);
  }
  batches.push(...wrecks.batches, ...ruins.batches);

  const objects: THREE.Object3D[] = [...batches.map((b) => b.mesh), wires.mesh, puffs.mesh, ...debris.objects];
  ctx.scene.add(...objects);

  // --- Breaking ------------------------------------------------------------------------

  /** Leaves or dust off the middle of it, sparks where a tank was hit. */
  function shed(p: LiveProp, x: number, y: number, z: number): void {
    const high = p.spec.height * p.scale;
    if (p.spec.puff === 'leaf') puffs.leaves(p.x, p.y + high * 0.7, p.z, p.spec.hit * p.scale, p.tint);
    else if (p.spec.puff === 'spark') puffs.sparks(x, y, z);
    else puffs.dust(p.x, p.y + high * 0.5, p.z, p.spec.hit * p.scale);
  }

  function clear(p: LiveProp): void {
    for (const c of p.colliders) {
      const i = ctx.colliders.indexOf(c);
      if (i >= 0) ctx.colliders.splice(i, 1);
    }
    p.colliders = [];
    p.targets = [];
  }

  /** Break it: hit at (x, z) along (dx, dz) at `speed`, thrown up at `lift`. */
  function smash(p: LiveProp, x: number, z: number, dx: number, dz: number, speed: number, lift: number): void {
    const { how, bits } = p.spec.breaks!;
    const high = p.spec.height * p.scale;
    if (how === 'collapses') {
      ruins.strike(p, x, z, dx, dz, speed);
      return;
    }
    clear(p);
    if (how === 'falls') {
      fell(ctx, p, dx, dz, 0.6 + speed * 0.3);
      if (bits) debris.fling(bits, p.x, p.y + 0.4, p.z, 0.2, dx, dz, speed * 0.6, p.tint);
      return;
    }
    wrecks.wreck(p, dx, dz, speed * 0.6, lift);
    debris.fling(bits ?? 'car', p.x, p.y + high * 0.5, p.z, p.spec.hit * p.scale * 0.5, dx, dz, speed, p.tint);
    if (bits !== 'bike') puffs.cloud(p.x, p.y + high * 0.3, p.z, p.spec.hit * p.scale * 0.6, 4);
  }

  function ram(p: LiveProp, speed: number, dx: number, dz: number): number | null {
    const { breaks } = p.spec;
    if (speed < CRAWL) return null;
    if (breaks && speed >= (p.phase === 'broken' ? CRAWL : breaks.from)) {
      // Where the tank's nose is.
      const reach = Math.min(TANK_REACH, Math.hypot(p.x - foot.x, p.z - foot.z));
      if (p.phase === 'stands') shed(p, p.x, p.y, p.z);
      smash(p, foot.x + dx * reach, foot.z + dz * reach, dx, dz, speed, 0);
      return breaks.costs * (p.spec.snap ? Math.min(1, p.scale) : 1);
    }
    if (p.sinceNudge > NUDGE_EVERY) {
      p.sinceNudge = 0;
      const { kick } = p.spec.swing;
      p.speedX += dx * kick * 0.5;
      p.speedZ += dz * kick * 0.5;
      if (breaks?.rolls) {
        p.rollX = dx * speed * 1.2;
        p.rollZ = dz * speed * 1.2;
      }
      if (p.spec.puff !== 'spark') shed(p, p.x, p.y, p.z);
      else if (speed > SPARKS_FROM) puffs.sparks(foot.x + dx * 2, foot.y + 0.9, foot.z + dz * 2);
    }
    return null;
  }

  /** A shell that flies along `path` hits it at `at`. */
  function react(p: LiveProp, path: THREE.Vector3, at: THREE.Vector3): void {
    const len = Math.hypot(path.x, path.z) || 1;
    const x = path.x / len;
    const z = path.z / len;
    shed(p, at.x, at.y, at.z);
    if (p.spec.breaks) {
      smash(p, at.x, at.z, x, z, SHELL_PUSH, SHELL_LIFT);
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

  function hitTest(from: THREE.Vector3, to: THREE.Vector3): number | null {
    let first = Infinity;
    let struck: LiveProp | null = null;
    for (const prop of props) {
      if (prop.targets.length === 0) continue;
      // The matrix carries its lean, so what lies flat lets shells pass over it.
      const top = prop.y + prop.spec.height * prop.matrix.elements[5];
      for (const target of prop.targets) {
        const at = entry(from, to, target, top);
        if (at >= first) continue;
        first = at;
        struck = prop;
      }
    }
    if (!struck) return null;
    react(struck, _path.subVectors(to, from), _at.lerpVectors(from, to, first));
    return first;
  }

  // --- The tank on top of things ---------------------------------------------------------

  /** The tank leans soft props away from itself, the more the closer it is. */
  function press(p: LiveProp, dt: number): void {
    const dx = p.x - foot.x;
    const dz = p.z - foot.z;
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

  function stand(p: LiveProp, dt: number): void {
    p.sinceNudge += dt;
    if (p.spec.soft) {
      press(p, dt);
    } else if (p.spec.solid.length === 0 && p.spec.breaks && foot.load(p.x, p.z) > 0) {
      smash(p, p.x, p.z, foot.moveX, foot.moveZ, Math.min(foot.speed, 6), 0);
      return;
    }
    roll(ctx, p, dt);
    swing(p, dt);
  }

  function land(p: LiveProp): void {
    const reach = p.spec.height * p.scale * 0.7 * Math.sin(p.rest);
    const x = p.x + p.fallX * reach;
    const z = p.z + p.fallZ * reach;
    puffs.dust(x, p.y + 0.2, z, 1.4 * p.scale);
    if (p.spec.puff === 'leaf') puffs.leaves(x, p.y + 0.8, z, 1.4 * p.scale, p.tint);
  }

  // --- Drawing -----------------------------------------------------------------------

  const { camera } = ctx;

  /** In view, or close enough outside it to cast a shadow into it. */
  function inView(p: LiveProp): boolean {
    const h = p.spec.height * p.scale;
    _sphere.center.set(p.x, p.y + h * 0.5, p.z);
    _sphere.radius = h + p.spec.room * p.scale;
    return _frustum.intersectsSphere(_sphere);
  }

  const update: ScenerySystem['update'] = (dt, tank) => {
    WIND.time.value += dt;
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const { x, y, z } = tank.position;
    TANK_SPOT.value.set(x, y + TANK_MIDDLE, z);
    foot.follow(tank, dt);

    for (const p of props) {
      if (p.phase === 'stands') stand(p, dt);
      else if ((p.phase === 'falls' || p.phase === 'lies') && topple(p, dt)) land(p);
    }
    wrecks.update(dt, foot);
    ruins.update(dt, foot);
    for (const p of props) if (p.dirty) writeMatrix(p);
    wires.update(dt);
    for (const b of batches) b.fill(inView);
    for (const p of props) p.dirty = false;
    puffs.update(dt);
    debris.update(dt);
  };

  return { objects, colliders, scenery: { update, hitTest, dust: puffs.dust } };
}
