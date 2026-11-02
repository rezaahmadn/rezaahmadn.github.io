/**
 * tank/tank.ts — the player tank (PRD §5.1, §5.2, §5.5-context).
 *
 * Responsibilities:
 *  - Clone the 'tank' GLB, measure its hull bbox and scale so hull length ≈ TANK_LENGTH.
 *  - Drive from InputSystem.drive() (throttle/steer) — forward/reverse + hull yaw, all × dt.
 *  - Terrain follow: y from sampleGround under hull center; pitch/roll from the ground
 *    normal, lerped ~10%/frame.
 *  - Cylinder collision against ctx.colliders with slide-along resolution; clamp to WORLD_BOUND.
 *  - Water rule: while wading, speed × TANK_WATER_SPEED_MULT and spawn wake ripples.
 *  - Turret yaw from InputSystem.turret(); optional roadwheel/sprocket spin while driving.
 *  - getMuzzle(): world position + barrel direction of the 'muzzle' node.
 *  - Barrel recoil on fire (§6.1) and wading wake rings every 0.3 s (§6.3).
 */

import * as THREE from 'three';
import type { GameContext, InputSystem, WaterSystem, TankSystem } from '../types';
import type { FX } from '../fx/explosion';
import {
  TANK_LENGTH,
  TANK_FORWARD_SPEED,
  TANK_REVERSE_SPEED,
  TANK_YAW_SPEED,
  TANK_WATER_SPEED_MULT,
  WATER_LEVEL,
  WORLD_BOUND,
  RIPPLE_TANK_INTERVAL,
  RIPPLE_TANK_AMP,
} from '../config';

// --- Local (non-config) tuning: aesthetic / spec-described, not named in config.ts ---
const NORMAL_LERP = 0.1; // ~10%/frame slope alignment (PRD §5.1)
const WHEEL_SPIN_PER_UNIT = 6; // radians of wheel roll per world unit travelled
const TRACK_CYCLE_K = 2.4; // track-belt loop-slots advanced per world unit travelled
const PIVOT_TRACK_SPEED = 4; // per-track belt speed (world u/s) added/subtracted at full steer
const COLLISION_ITERATIONS = 3; // slide-resolution passes per frame
const RADIUS_PADDING = 1.15; // grow footprint radius a touch beyond half-width

// The tank GLB is authored forward = +X (hull long axis on X, tracks split on ±Z,
// barrel runs mantlet→muzzle along +X). The game drives/aims toward −Z at heading 0,
// so the model gets a base yaw that maps its authored +X onto world −Z.
const BASE_YAW = Math.PI / 2;

// Barrel recoil (§6.1): kick back 0.15 world units, ease back over 150 ms.
const RECOIL_DIST = 0.15;
const RECOIL_S = 0.15;
// Visible white wake ring while wading (§6.3), on its own cadence.
const WAKE_INTERVAL = 0.3;

/** Tank parts hidden under the guards: they receive but don't cast shadows. */
const SHADOWLESS_PART = /_link_|roadwheel|sprocket/;

const UP = new THREE.Vector3(0, 1, 0);
// In the 'muzzle' node's local frame the barrel points +Y (the node carries a +90°
// Z rotation; local +Y maps to turret +X, the physical barrel axis).
const MUZZLE_FORWARD = new THREE.Vector3(0, 1, 0);

/**
 * A small, seamlessly-tiling tank-tread texture: dark metal with recessed cleat
 * bars that run ACROSS the track (perpendicular to travel). The track meshes are
 * UV-mapped (in Blender) so U runs along the belt tangent (the link's short local
 * X axis) and V across its width, so scrolling this texture's U-offset makes the
 * tread visibly travel front-to-back along the track.
 */
function makeTreadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#3a3e45'; // dark metal base
    g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#1f2228'; // recessed cleat bar (vertical → spans the track width)
    g.fillRect(0, 0, 7, 16);
    g.fillStyle = '#4b515a'; // cleat highlight edge
    g.fillRect(7, 0, 2, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1); // cleats repeat along the belt (U), single band across width (V)
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; // crisp low-poly cleats
  return t;
}

export function createTank(
  ctx: GameContext,
  input: InputSystem,
  water: WaterSystem,
  fx: FX,
): TankSystem {
  // ----- Build the visual -----
  const object = new THREE.Group();
  object.name = 'tank-rig';

  const model = ctx.assets.clone('tank');
  model.updateMatrixWorld(true);

  // Measure hull length (fall back to the whole tank if 'hull' is missing).
  const hull = model.getObjectByName('hull') ?? model;
  const hullBox = new THREE.Box3().setFromObject(hull);
  const hullSize = hullBox.getSize(new THREE.Vector3());
  const hullLength = Math.max(hullSize.z, hullSize.x, 1e-3);
  const scale = TANK_LENGTH / hullLength;
  model.scale.setScalar(scale);
  // Align the authored +X-forward model with the game's −Z forward.
  model.rotation.y = BASE_YAW;

  // Footprint radius for collision (half-WIDTH of the hull — the minor xz axis —
  // padded, in scaled units). Using the major axis would over-inflate the radius.
  const hullWidth = Math.min(hullSize.x, hullSize.z);
  const tankRadius = 0.5 * Math.max(hullWidth, 1e-3) * scale * RADIUS_PADDING;

  // Enable shadows on the tank meshes (renderer decides whether they're used).
  // The 104 small track links/lugs and the wheels sit under the side guards,
  // whose shadow already covers them — letting them cast too would add ~116
  // shadow-pass draw calls for no visible change.
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = !SHADOWLESS_PART.test(o.name);
      o.receiveShadow = true;
    }
  });

  object.add(model);
  ctx.scene.add(object);

  // ----- Sub-nodes -----
  const turretNode = model.getObjectByName('turret');
  const muzzleNode = model.getObjectByName('muzzle');
  const barrelNode = model.getObjectByName('barrel');
  // The barrel node's local +X runs toward the muzzle; recoil pushes it −X. Cache
  // its base local X and convert the world-space kick into local (unscaled) units.
  const barrelBaseX = barrelNode ? barrelNode.position.x : 0;
  const recoilLocal = RECOIL_DIST / scale;
  // Road wheels + drive sprockets, split by side so each rolls with its own track
  // (so they counter-rotate when pivoting).
  const leftWheels: THREE.Object3D[] = [];
  const rightWheels: THREE.Object3D[] = [];
  model.traverse((o) => {
    const n = o.name.toLowerCase();
    if (n.includes('roadwheel') || n.includes('sprocket')) {
      if (n.includes('left')) leftWheels.push(o);
      else if (n.includes('right')) rightWheels.push(o);
    }
  });

  // Scrolling track belt: every track mesh shares the 'track' material and is
  // UV-mapped (in Blender) so V runs along the belt tangent. Assigning one shared
  // tread texture and scrolling its V-offset with travel makes the belt visibly
  // move; because links on the top vs bottom of the loop face opposite ways, the
  // top scrolls back and the bottom forward — like a real track.
  const trackTex = makeTreadTexture();
  model.traverse((o) => {
    const mat = (o as THREE.Mesh).material;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      if (m.name && m.name.toLowerCase().includes('track')) {
        const sm = m as THREE.MeshStandardMaterial;
        sm.map = trackTex;
        sm.color.set(0xffffff); // show the tread texture at its own tones
        sm.needsUpdate = true;
      }
    }
  });

  // Real belt motion: the 26 link objects per side are identity-parented to
  // 'Node_*' empties that hold each link's loop-slot transform (the tank was
  // built procedurally then exported to GLB, which baked the links but kept the
  // per-slot transforms on the parents). Cycling those node transforms — each
  // steps to the next slot's transform as the tank drives — moves the whole belt
  // around the loop. Link index 0..25 is the loop order; the lug children ride along.
  const collectLinkNodes = (side: 'left' | 'right'): THREE.Object3D[] => {
    const nodes: THREE.Object3D[] = [];
    for (let i = 0; ; i++) {
      const link = model.getObjectByName(`track_${side}_link_${i}`);
      if (!link || !link.parent) break;
      nodes.push(link.parent);
    }
    return nodes;
  };
  const recordRest = (nodes: THREE.Object3D[]) =>
    nodes.map((n) => ({ p: n.position.clone(), q: n.quaternion.clone() }));
  const leftNodes = collectLinkNodes('left');
  const rightNodes = collectLinkNodes('right');
  const leftRest = recordRest(leftNodes);
  const rightRest = recordRest(rightNodes);
  let leftPhase = 0;
  let rightPhase = 0;

  // ----- State -----
  let heading = 0; // hull yaw about Y (radians)
  const smoothNormal = new THREE.Vector3(0, 1, 0);
  let rippleTimer = 0;
  let wakeTimer = 0;
  let recoilTimer = 0; // counts down from RECOIL_S after each shot

  // Place at origin on the ground.
  {
    const g = ctx.sampleGround(0, 0);
    object.position.set(0, g.height, 0);
    smoothNormal.copy(g.normal);
  }

  // Scratch objects (avoid per-frame allocation).
  const qTilt = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const muzzlePos = new THREE.Vector3();
  const muzzleQuat = new THREE.Quaternion();
  const muzzleDir = new THREE.Vector3();
  const nodeScratchP = new THREE.Vector3();
  const nodeScratchQ = new THREE.Quaternion();

  // Shift each link-node one loop-slot along the belt as `phase` advances, reading
  // from the immutable rest transforms so links follow the real track path (incl.
  // the curve over the sprockets). frac interpolates between adjacent slots.
  function cycleBelt(
    nodes: THREE.Object3D[],
    rest: Array<{ p: THREE.Vector3; q: THREE.Quaternion }>,
    phase: number,
  ): void {
    const n = nodes.length;
    if (n === 0) return;
    const shift = ((phase % n) + n) % n;
    const whole = Math.floor(shift);
    const frac = shift - whole;
    for (let i = 0; i < n; i++) {
      const a = (i + whole) % n;
      const b = (a + 1) % n;
      nodeScratchP.copy(rest[a].p).lerp(rest[b].p, frac);
      nodeScratchQ.copy(rest[a].q).slerp(rest[b].q, frac);
      nodes[i].position.copy(nodeScratchP);
      nodes[i].quaternion.copy(nodeScratchQ);
    }
  }

  function resolveCollisions(nx: number, nz: number): { x: number; z: number } {
    let x = nx;
    let z = nz;
    for (let iter = 0; iter < COLLISION_ITERATIONS; iter++) {
      let moved = false;
      for (const c of ctx.colliders) {
        const dx = x - c.x;
        const dz = z - c.z;
        const minDist = c.radius + tankRadius;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          if (d > 1e-4) {
            // Push out along the surface normal → cancels the into-collider component (slide).
            x = c.x + (dx / d) * minDist;
            z = c.z + (dz / d) * minDist;
          } else {
            // Degenerate: dead-center. Nudge out along +X.
            x = c.x + minDist;
            z = c.z;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
    return { x, z };
  }

  function update(dt: number): void {
    const active = !input.paused;

    // --- Drive intent ---
    const drive = active ? input.drive() : { throttle: 0, steer: 0 };
    const throttle = THREE.MathUtils.clamp(drive.throttle, -1, 1);
    const steer = THREE.MathUtils.clamp(drive.steer, -1, 1);

    // --- Water: sample under the current hull centre to decide wading ---
    const hereGround = ctx.sampleGround(object.position.x, object.position.z);
    const depth = WATER_LEVEL - hereGround.height;
    const wading = depth > 0;
    const speedMult = wading ? TANK_WATER_SPEED_MULT : 1;

    // --- Hull yaw ---
    heading -= steer * TANK_YAW_SPEED * dt;

    // --- Forward / reverse translation ---
    const baseSpeed = throttle >= 0 ? TANK_FORWARD_SPEED : TANK_REVERSE_SPEED;
    const travel = throttle * baseSpeed * speedMult * dt; // signed world units this frame

    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    let nx = object.position.x + fwdX * travel;
    let nz = object.position.z + fwdZ * travel;

    // --- Collision slide ---
    ({ x: nx, z: nz } = resolveCollisions(nx, nz));

    // --- World bounds clamp ---
    nx = THREE.MathUtils.clamp(nx, -WORLD_BOUND, WORLD_BOUND);
    nz = THREE.MathUtils.clamp(nz, -WORLD_BOUND, WORLD_BOUND);

    object.position.x = nx;
    object.position.z = nz;

    // --- Terrain follow: height + pitch/roll ---
    const g = ctx.sampleGround(nx, nz);
    object.position.y = g.height;
    smoothNormal.lerp(g.normal, NORMAL_LERP);
    if (smoothNormal.lengthSq() < 1e-6) smoothNormal.copy(UP);
    smoothNormal.normalize();

    qTilt.setFromUnitVectors(UP, smoothNormal);
    qYaw.setFromAxisAngle(UP, heading);
    object.quaternion.copy(qTilt).multiply(qYaw);

    // --- Wake ripples (sim displacement) + wake rings (visible surface, §6.3) ---
    if (wading && Math.abs(travel) > 1e-5) {
      rippleTimer += dt;
      while (rippleTimer >= RIPPLE_TANK_INTERVAL) {
        rippleTimer -= RIPPLE_TANK_INTERVAL;
        water.addRipple(object.position.x, object.position.z, RIPPLE_TANK_AMP);
      }
      wakeTimer += dt;
      while (wakeTimer >= WAKE_INTERVAL) {
        wakeTimer -= WAKE_INTERVAL;
        fx.spawnWakeRing(object.position);
      }
    } else {
      rippleTimer = 0;
      wakeTimer = 0;
    }

    // --- Barrel recoil easing (§6.1): eases from −RECOIL_DIST back to base ---
    if (barrelNode) {
      if (recoilTimer > 0) {
        recoilTimer = Math.max(0, recoilTimer - dt);
        const frac = recoilTimer / RECOIL_S; // 1 at the kick, → 0 as it returns
        barrelNode.position.x = barrelBaseX - recoilLocal * frac;
      } else {
        barrelNode.position.x = barrelBaseX;
      }
    }

    // --- Turret yaw (input.turret() is a per-frame radian delta, per types.ts) ---
    // Negate so ArrowRight/right-drag swings the turret to the viewer's right
    // (inverts keyboard AND touch consistently at the single application point).
    if (turretNode && active) {
      turretNode.rotation.y -= input.turret();
    }

    // --- Per-track belt + wheel motion ---
    // Translation moves both tracks together; steering adds an opposite component
    // per side, so pivoting counter-rotates them: steer right → right track back,
    // left track forward (and while driving, the outer track runs faster than the
    // inner), like a real tank. Wheels roll about local Z (authored forward = +X).
    const turn = steer * PIVOT_TRACK_SPEED * dt;
    const leftAdvance = travel + turn;
    const rightAdvance = travel - turn;
    if (Math.abs(leftAdvance) > 1e-6) {
      for (const w of leftWheels) w.rotation.z += leftAdvance * WHEEL_SPIN_PER_UNIT;
      leftPhase -= leftAdvance * TRACK_CYCLE_K;
      cycleBelt(leftNodes, leftRest, leftPhase);
    }
    if (Math.abs(rightAdvance) > 1e-6) {
      for (const w of rightWheels) w.rotation.z += rightAdvance * WHEEL_SPIN_PER_UNIT;
      rightPhase -= rightAdvance * TRACK_CYCLE_K;
      cycleBelt(rightNodes, rightRest, rightPhase);
    }

    object.updateMatrixWorld(true);
  }

  function getMuzzle(): { position: THREE.Vector3; direction: THREE.Vector3 } {
    object.updateMatrixWorld(true);
    // Called exactly once per shot (from main's fire block), so trigger recoil here.
    recoilTimer = RECOIL_S;
    if (muzzleNode) {
      muzzleNode.getWorldPosition(muzzlePos);
      muzzleNode.getWorldQuaternion(muzzleQuat);
      muzzleDir.copy(MUZZLE_FORWARD).applyQuaternion(muzzleQuat).normalize();
    } else {
      // Fallback: fire from hull centre along hull forward.
      muzzlePos.copy(object.position);
      muzzleDir.set(-Math.sin(heading), 0, -Math.cos(heading)).normalize();
    }
    return {
      position: muzzlePos.clone(),
      direction: muzzleDir.clone(),
    };
  }

  return {
    object,
    position: object.position,
    getMuzzle,
    update,
  };
}
