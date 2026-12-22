/**
 * ruins.ts — houses and gateways that come apart.
 *
 * A broken one is drawn from its pieces. All pieces of a model are one mesh whose
 * vertices know their piece, and a small texture holds where each piece is now, one row
 * per ruin. So a collapse costs one draw call per kind, and there is no last frame in
 * which falling pieces are exchanged for a heap: they stay where they come to rest.
 *
 * A house takes two steps. First the walls that were hit fall and the roof sags toward
 * the hole. Then the rest comes down on a heap that rises out of the floor. The heap and
 * what lies on it is a bump for the tank, which presses it down.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Bump, GameContext } from '../../types';
import { buildKit } from '../buildings/kit';
import { createBatch, type Batch } from './batch';
import type { Debris } from './debris';
import type { Footprint } from './footprint';
import { HEAP, HOUSE_NAMES, housePieces, type HouseName, type Role } from './houses';
import { sceneryMaterials, unpack } from './models';
import type { LiveProp } from './prop';
import type { Puffs } from './puffs';
import { moveBody, newBody, type Body } from './rigid';

/** Pieces a model may have; three texels of a row each. */
const MAX_PIECES = 40;
/** Walls and posts this close to a hit fall at once. */
const HOLE = 1.25;
const SAG = 0.085;
/** The heap lies hidden this far under the floor of a house that still stands. */
const BURIED = HEAP + 0.3;
const RISE_FROM = 0.12;
const RISE_SECONDS = 0.75;
/** How much lower the tank can press the heap. */
const HEAP_GIVES = 0.4;
/** The tracks sink into loose rubble: this share of its height carries them, over a little more ground. */
const FIRM = 0.7;
const WIDER = 1.35;
/** Colliders shrink by this much after the first step, so the tank has to drive on into the house. */
const DEEPER = 0.75;

const poses = { value: null as THREE.DataTexture | null };
const LOOK = sceneryMaterials(
  {
    name: 'ruin',
    uniforms: { uPoses: poses },
    head: /* glsl */ `
attribute float aPiece;
attribute float aRow;
attribute float aStands;
uniform highp sampler2D uPoses;
`,
    body: /* glsl */ `
vOpacity = 1.0;
vPlant = 0.0;
vClears = aStands;
ivec2 texel = ivec2(int(aPiece + 0.5) * 3, int(aRow + 0.5));
vec4 local = vec4(transformed, 1.0);
transformed = vec3(
  dot(texelFetch(uPoses, texel, 0), local),
  dot(texelFetch(uPoses, texel + ivec2(1, 0), 0), local),
  dot(texelFetch(uPoses, texel + ivec2(2, 0), 0), local));
`,
  },
  true,
);

interface Part {
  role: Role;
  middle: THREE.Vector3;
  /** Turns its box, which lies along a roof slope for example, into the frame of the model. */
  frame: THREE.Quaternion;
  half: THREE.Vector3;
}

interface Model {
  geometry: THREE.BufferGeometry;
  parts: Part[];
  /** Radii and height of the heap; none for a gateway. */
  heap: { x: number; z: number; rx: number; rz: number } | null;
}

interface Piece {
  part: Part;
  body: Body;
  /** Where it stands while the house does. */
  home: THREE.Vector3;
  homeTurn: THREE.Quaternion;
  /** Where the first hit moves it. */
  slackPos: THREE.Vector3;
  slackTurn: THREE.Quaternion;
  /** Seconds until it falls; Infinity while it holds. */
  delay: number;
  falls: boolean;
  /** Pieces lie on each other, so each rests a little higher than the ground says. */
  lift: number;
}

interface Ruin {
  p: LiveProp;
  model: Model;
  row: number;
  step: 1 | 2;
  pieces: Piece[];
  /** Seconds since the last step. */
  time: number;
  /** Direction and speed of the hit. */
  dirX: number;
  dirZ: number;
  push: number;
  dusted: number;
  /** How much of the heap is there, and how much the tank has pressed it. */
  risen: number;
  pressed: number;
  slopeX: number;
  slopeZ: number;
  bumps: Bump[];
  busy: boolean;
}

export interface Ruins {
  batches: Batch[];
  /**
   * Hit it at (x, z) along (dx, dz) at `speed`. Returns false if it is already down.
   * After the first of two steps smaller colliders replace the old ones.
   */
  strike(p: LiveProp, x: number, z: number, dx: number, dz: number, speed: number): boolean;
  update(dt: number, foot: Footprint): void;
}

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _tilt = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

// --- Models ------------------------------------------------------------------------

/** Tightest box around the points among those tilted about X or Z. */
function fitBox(geometry: THREE.BufferGeometry): Omit<Part, 'role'> {
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  let best = { volume: Infinity, frame: new THREE.Quaternion(), middle: new THREE.Vector3(), half: new THREE.Vector3() };
  const pos = geometry.getAttribute('position');
  for (const axis of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]) {
    for (let deg = -60; deg <= 60; deg += 3) {
      const frame = new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(deg));
      const back = frame.clone().invert();
      box.makeEmpty();
      for (let i = 0; i < pos.count; i++) box.expandByPoint(_v.fromBufferAttribute(pos, i).applyQuaternion(back));
      box.getSize(size);
      const volume = (size.x + 0.05) * (size.y + 0.05) * (size.z + 0.05);
      // Upright unless a tilt is clearly tighter.
      if (volume * (deg === 0 ? 0.97 : 1) >= best.volume) continue;
      best = { volume, frame, middle: box.getCenter(new THREE.Vector3()).applyQuaternion(frame), half: size.clone().multiplyScalar(0.5) };
    }
  }
  return best;
}

/** Merge pieces into one geometry, each in the frame of its own box. */
function assemble(pieces: ReadonlyArray<{ role: Role; geometry: THREE.BufferGeometry }>, heap: Model['heap']): Model {
  const parts: Part[] = [];
  const geometries = pieces.map(({ role, geometry }, i) => {
    const part = { role, ...fitBox(geometry) };
    parts.push(part);
    geometry.applyMatrix4(_m.compose(part.middle, part.frame, _one).invert());
    const { count } = geometry.getAttribute('position');
    geometry.setAttribute('aPiece', new THREE.BufferAttribute(new Float32Array(count).fill(i), 1));
    return geometry;
  });
  return { geometry: mergeGeometries(geometries), parts, heap };
}

function houseModel(name: HouseName): Model {
  const pieces = housePieces(name).map(({ role, kit }) => {
    const { object } = buildKit(kit);
    object.updateMatrixWorld(true);
    return { role, geometry: unpack(object.children[0] as THREE.Mesh) };
  });
  const model = assemble(pieces, null);
  const mound = model.parts.find((q) => q.role === 'heap')!;
  model.heap = { x: mound.middle.x, z: mound.middle.z, rx: mound.half.x, rz: mound.half.z };
  return model;
}

/** The gateway's own model cut into its two pillars, the beam and the footing. */
function gateModel(whole: THREE.BufferGeometry): Model {
  const pos = whole.getAttribute('position');
  const color = whole.getAttribute('color');
  const lists: number[][] = [[], [], [], []];
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const y = Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
    lists[y < 0.08 ? 0 : x < -1.6 ? 1 : x > 1.6 ? 2 : 3].push(i, i + 1, i + 2);
  }
  const pick = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, list: number[]): THREE.BufferAttribute => {
    const out = new THREE.BufferAttribute(new Float32Array(list.length * attribute.itemSize), attribute.itemSize);
    list.forEach((from, to) => {
      for (let k = 0; k < attribute.itemSize; k++) out.setComponent(to, k, attribute.getComponent(from, k));
    });
    return out;
  };
  const roles: Role[] = ['base', 'post', 'post', 'roof'];
  const pieces = lists.map((list, i) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', pick(pos, list));
    geometry.setAttribute('color', pick(color, list));
    geometry.computeVertexNormals();
    return { role: roles[i], geometry };
  });
  return assemble(pieces.filter((q) => q.geometry.getAttribute('position').count > 0), null);
}

// --- Ruins -------------------------------------------------------------------------

export function createRuins(
  ctx: GameContext,
  props: readonly LiveProp[],
  models: ReadonlyMap<string, THREE.BufferGeometry>,
  puffs: Puffs,
  debris: Debris,
): Ruins {
  const isHouse = (kind: string): kind is HouseName => (HOUSE_NAMES as string[]).includes(kind);
  const breakable = props.filter((p) => p.spec.breaks?.how === 'collapses' && (isHouse(p.kind) || models.has(p.kind)));
  const rows = new Map(breakable.map((p, i) => [p, i]));
  const data = new Float32Array(MAX_PIECES * 3 * 4 * Math.max(1, breakable.length));
  const texture = new THREE.DataTexture(data, MAX_PIECES * 3, Math.max(1, breakable.length), THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  poses.value = texture;

  const parts = new Map<string, Model>();
  const batches: Batch[] = [];
  for (const kind of new Set(breakable.map((p) => p.kind))) {
    const model = isHouse(kind) ? houseModel(kind) : gateModel(models.get(kind)!);
    parts.set(kind, model);
    batches.push(
      createBatch({
        name: `${kind}-ruin`,
        geometry: model.geometry,
        look: LOOK,
        members: breakable.filter((p) => p.kind === kind),
        attributes: { aRow: 1, aStands: 1 },
        shows: (p) => p.phase === 'broken',
        write: (p, n, mesh, { aRow, aStands }) => {
          mesh.setMatrixAt(n, _m.identity());
          aRow.setX(n, rows.get(p)!);
          aStands.setX(n, p.targets.length > 0 ? 1 : 0);
        },
      }),
    );
  }

  const ruins: Ruin[] = [];
  // Purely visual, so Math.random is fine here.
  const wide = (r: number): number => (Math.random() * 2 - 1) * r;

  function open(p: LiveProp): Ruin {
    const model = parts.get(p.kind)!;
    const pieces = model.parts.map((part): Piece => {
      const home = part.middle.clone().applyQuaternion(p.base).add(_v.set(p.x, p.y, p.z));
      const homeTurn = p.base.clone().multiply(part.frame);
      const body = newBody();
      body.pos.copy(home);
      body.turn.copy(homeTurn);
      body.half.copy(part.half);
      return {
        part, body, home, homeTurn,
        slackPos: new THREE.Vector3(), slackTurn: new THREE.Quaternion(),
        delay: Infinity, falls: false, lift: Math.random() * 0.16,
      };
    });
    const at = (dx: number, dz: number): number => ctx.sampleGround(p.x + dx, p.z + dz).height;
    const ruin: Ruin = {
      p, model, row: rows.get(p)!, step: 1, pieces,
      time: 0, dirX: 0, dirZ: 0, push: 0, dusted: 0, risen: 0, pressed: 0,
      slopeX: (at(2, 0) - at(-2, 0)) / 4,
      slopeZ: (at(0, 2) - at(0, -2)) / 4,
      bumps: [], busy: true,
    };
    ruins.push(ruin);
    return ruin;
  }

  // --- The two steps ---------------------------------------------------------------

  function release(piece: Piece, delay: number): void {
    piece.delay = Math.min(piece.delay, delay);
  }

  /** The walls around the hit fall, everything else gives a little. */
  function crack(r: Ruin, x: number, z: number): void {
    const { p } = r;
    let nearest: Piece | null = null;
    let least = Infinity;
    for (const piece of r.pieces) {
      const { role } = piece.part;
      if (role === 'base' || role === 'heap') continue;
      const d = Math.hypot(piece.home.x - x, piece.home.z - z);
      if (role === 'wall' && piece.home.y - p.y < 1.4 && d < least) {
        least = d;
        nearest = piece;
      }
      if (role !== 'roof' && d < HOLE) release(piece, wide(0.04) + 0.04);
    }
    if (nearest) release(nearest, 0);

    // The roof turns about its far edge, down toward the hole.
    const toX = x - p.x;
    const toZ = z - p.z;
    const len = Math.hypot(toX, toZ) || 1;
    const nx = toX / len;
    const nz = toZ / len;
    _tilt.setFromAxisAngle(_v.set(nz, 0, -nx), SAG);
    for (const piece of r.pieces) {
      const { part, home, slackPos, slackTurn } = piece;
      const drop = Math.max(0, (home.x - p.x) * nx + (home.z - p.z) * nz + 1.6) * Math.sin(SAG) + 0.03;
      if (part.role === 'roof' || home.y - p.y > 1.9) {
        slackPos.set(r.dirX * 0.16 + wide(0.03), -drop, r.dirZ * 0.16 + wide(0.03));
        slackTurn.copy(_tilt).multiply(_q.setFromAxisAngle(UP, wide(0.03)));
      } else if (part.role === 'wall' || part.role === 'post') {
        // Buckles under the roof instead of coming through it.
        slackPos.set(r.dirX * 0.05, -drop - 0.08, r.dirZ * 0.05);
        slackTurn.setFromAxisAngle(_v.set(r.dirZ, 0, -r.dirX), 0.02 + Math.random() * 0.05);
      }
    }
  }

  /** Everything that still stands comes down, the hit side first. */
  function bringDown(r: Ruin): void {
    const { p } = r;
    for (const piece of r.pieces) {
      const { role } = piece.part;
      if (role === 'base' || role === 'heap') continue;
      const along = (piece.home.x - p.x) * r.dirX + (piece.home.z - p.z) * r.dirZ;
      release(piece, Math.max(0, 0.12 + along * 0.05) + (role === 'roof' ? 0.05 : 0) + Math.random() * 0.08);
    }
    const { heap } = r.model;
    const cos = Math.cos(p.yaw);
    const sin = Math.sin(p.yaw);
    if (heap) {
      const longX = heap.rx >= heap.rz;
      const long = Math.max(heap.rx, heap.rz);
      for (const side of [-1, 1]) {
        const x = heap.x + (longX ? side * long * 0.42 : 0);
        const z = heap.z + (longX ? 0 : side * long * 0.42);
        r.bumps.push({ x: p.x + x * cos + z * sin, z: p.z + z * cos - x * sin, radius: Math.min(heap.rx, heap.rz) * WIDER, height: 0.02 });
      }
      ctx.bumps.push(...r.bumps);
    }
  }

  function launch(r: Ruin, piece: Piece): void {
    const { p, push: speed } = r;
    const { body, part } = piece;
    let ox = piece.home.x - p.x;
    let oz = piece.home.z - p.z;
    const len = Math.hypot(ox, oz) || 1;
    ox /= len;
    oz /= len;
    piece.falls = true;
    body.asleep = false;
    if (part.role === 'roof') {
      body.speed.set(r.dirX * speed * 0.18 + ox * 0.5, -0.4, r.dirZ * speed * 0.18 + oz * 0.5);
      body.spin.set(wide(0.9), wide(0.5), wide(0.9));
      return;
    }
    // Walls tip over their foot, along the push and away from the middle.
    const tx = r.dirX + ox * 0.7;
    const tz = r.dirZ + oz * 0.7;
    const tip = 1.1 + Math.random() * 0.9 + speed * 0.15;
    body.speed.set(tx * tip * 0.8, 0.2, tz * tip * 0.8);
    body.spin.set(tz * tip, wide(0.6), -tx * tip);
  }

  // --- Every frame -------------------------------------------------------------------

  let current!: Ruin;
  let step!: Footprint;
  let lift = 0;
  /** Ground, heap and the tank's own deck under one ruin. */
  function floor(x: number, z: number, y: number): number {
    const { p, slopeX, slopeZ, model, risen, pressed } = current;
    const dx = x - p.x;
    const dz = z - p.z;
    let h = p.y + dx * slopeX + dz * slopeZ + lift;
    const { heap } = model;
    if (heap && risen > 0) {
      const cos = Math.cos(p.yaw);
      const sin = Math.sin(p.yaw);
      const u = (dx * cos - dz * sin - heap.x) / heap.rx;
      const v = (dz * cos + dx * sin - heap.z) / heap.rz;
      h += HEAP * risen * (1 - HEAP_GIVES * pressed) * Math.max(0, 1 - u * u - v * v);
    }
    const deck = step.deck(x, z);
    return y > deck - 0.4 ? Math.max(h, deck) : h;
  }

  function writePose(r: Ruin, i: number): void {
    const { body } = r.pieces[i];
    const e = _m.compose(body.pos, body.turn, _one).elements;
    let at = (r.row * MAX_PIECES + i) * 12;
    for (let row = 0; row < 3; row++) {
      data[at++] = e[row];
      data[at++] = e[row + 4];
      data[at++] = e[row + 8];
      data[at++] = e[row + 12];
    }
  }

  /** The tank lays flat what it stands on. Returns whether the piece moved. */
  function flatten(piece: Piece, dt: number, foot: Footprint): boolean {
    const { body } = piece;
    const load = foot.load(body.pos.x, body.pos.z);
    if (load <= 0) return false;
    const { x, y, z } = body.half;
    const thin = Math.min(x, y, z);
    _v.set(thin === x ? 1 : 0, thin === y && thin !== x ? 1 : 0, thin === z && thin !== x && thin !== y ? 1 : 0).applyQuaternion(body.turn);
    if (_v.y < 0) _v.negate();
    lift = 0;
    const rests = floor(body.pos.x, body.pos.z, -1e3) + thin + piece.lift * 0.4;
    const ease = 1 - Math.exp(-7 * load * dt);
    if (_v.y > 0.995 && body.pos.y - rests < 0.02) return false;
    _tilt.setFromUnitVectors(_v, UP);
    _q.identity().slerp(_tilt, ease);
    body.turn.premultiply(_q).normalize();
    if (body.pos.y > rests) body.pos.y += (rests - body.pos.y) * ease;
    body.asleep = true;
    return true;
  }

  function setBumps(r: Ruin): void {
    for (const bump of r.bumps) bump.height = Math.max(0.02, FIRM * HEAP * r.risen * (1 - HEAP_GIVES * r.pressed));
  }

  function advance(r: Ruin, dt: number, foot: Footprint): boolean {
    current = r;
    const { p } = r;
    const near = foot.near(p.x, p.z, 4.5);
    if (!r.busy && !near) return false;
    r.time += dt;
    let moved = false;
    let falling = false;
    const settle = r.time < 1.2 && r.step === 1 ? 1 - Math.exp(-9 * r.time) * Math.cos(13 * r.time) : -1;

    if (r.step === 2 && r.model.heap && r.risen < 1) {
      const t = THREE.MathUtils.clamp((r.time - RISE_FROM) / RISE_SECONDS, 0, 1);
      r.risen = t * t * (3 - 2 * t);
      falling = moved = true;
    }
    if (near && r.risen === 1 && r.pressed < 1) {
      let load = 0;
      for (const b of r.bumps) load = Math.max(load, foot.load(b.x, b.z));
      if (load > 0) {
        r.pressed = Math.min(1, r.pressed + load * dt * 0.5);
        moved = true;
      }
    }

    for (let i = 0; i < r.pieces.length; i++) {
      const piece = r.pieces[i];
      const { body, part } = piece;
      if (part.role === 'heap') {
        if (!moved) continue;
        body.pos.y = piece.home.y - BURIED * (1 - r.risen) - HEAP * HEAP_GIVES * r.pressed;
        writePose(r, i);
        continue;
      }
      if (part.role === 'base') continue;
      if (!piece.falls) {
        if (settle >= 0) {
          body.pos.copy(piece.home).addScaledVector(piece.slackPos, settle);
          body.turn.identity().slerp(piece.slackTurn, Math.min(1, settle)).multiply(piece.homeTurn);
          writePose(r, i);
          moved = falling = true;
        }
        piece.delay -= dt;
        if (piece.delay > 0) {
          if (piece.delay < Infinity) falling = true;
          continue;
        }
        launch(r, piece);
      }
      if (near && body.asleep) {
        if (!flatten(piece, dt, foot)) continue;
      } else if (!body.asleep) {
        lift = piece.lift;
        moveBody(body, dt, floor);
        falling = true;
      } else continue;
      writePose(r, i);
      moved = true;
    }

    // Dust again when the roof lands.
    if (r.step === 2 && r.dusted < 2 && r.time > 0.3 + r.dusted * 0.3) {
      r.dusted++;
      for (const side of [-1, 1]) puffs.cloud(p.x - r.dirZ * side * 1.4, p.y + 0.4, p.z + r.dirX * side * 1.4, 1.5, p.spec.airy ? 4 : 9);
    }
    if (moved) setBumps(r);
    r.busy = falling;
    return moved;
  }

  function strike(p: LiveProp, x: number, z: number, dx: number, dz: number, speed: number): boolean {
    const known = ruins.find((q) => q.p === p);
    if (known?.step === 2) return false;
    const r = known ?? open(p);
    const last = !!known || (p.spec.breaks!.steps ?? 1) === 1;
    r.step = last ? 2 : 1;
    r.time = 0;
    r.dirX = dx;
    r.dirZ = dz;
    r.busy = true;
    r.push = Math.min(speed, 6);

    const high = p.spec.height * p.scale;
    puffs.cloud(x, p.y + 1, z, 0.9);
    debris.fling(p.spec.breaks!.bits ?? 'house', x, p.y + 1.3, z, 0.7, dx, dz, Math.min(speed, 5), p.tint);
    if (last) {
      bringDown(r);
      if (!p.spec.airy) puffs.cloud(p.x, p.y + high * 0.5, p.z, 1.7);
      debris.fling(p.spec.breaks!.bits ?? 'house', p.x, p.y + high * 0.8, p.z, 1.5, dx, dz, 1.5, p.tint);
    } else {
      crack(r, x, z);
    }

    p.dirty = true;
    if (!known) {
      p.phase = 'broken';
      for (let i = 0; i < r.pieces.length; i++) {
        if (r.pieces[i].part.role === 'heap') r.pieces[i].body.pos.y -= BURIED;
        writePose(r, i);
      }
      texture.needsUpdate = true;
    }

    for (const c of p.colliders) {
      const i = ctx.colliders.indexOf(c);
      if (i >= 0) ctx.colliders.splice(i, 1);
    }
    if (last) {
      p.colliders = [];
      p.targets = [];
    } else {
      p.colliders = p.colliders.map((c) => ({ ...c, radius: Math.max(0.4, c.radius - DEEPER) }));
      ctx.colliders.push(...p.colliders);
    }
    return true;
  }

  return {
    batches,
    strike,
    update(dt, foot) {
      step = foot;
      let moved = false;
      for (const r of ruins) moved = advance(r, dt, foot) || moved;
      if (moved) texture.needsUpdate = true;
    },
  };
}
