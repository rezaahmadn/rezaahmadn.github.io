/**
 * wires.ts — the cables that sag between neighbouring power poles, all in one mesh.
 * They are flat ribbons turned toward the camera, which never rotates.
 *
 * A span between standing poles is a curve, drawn again while a pole swings. Once one of
 * its poles falls, its cables are ropes: they follow the pole, tear off its arm if they
 * get too tight, and lie down on the ground.
 */

import * as THREE from 'three';
import { CAMERA_OFFSET } from '../../config';
import type { GameContext } from '../../types';

/** What a cable needs to know about the pole that holds it. */
export interface WirePole {
  matrix: THREE.Matrix4;
  dirty: boolean;
  phase: string;
  /** Its swing, which a tight cable adds to. */
  speedX: number;
  speedZ: number;
}

/** Insulators on the crossarm of the power-pole model, in its own frame. */
const INSULATORS = [-0.52, -0.2, 0.5].map((z) => new THREE.Vector3(0.09, 5.36, z));
const SEGMENTS = 8;
const POINTS = SEGMENTS + 1;
const SAG = 0.055;
const HALF_WIDTH = 0.022;

/** A cable is this much longer than the curve it hung in, and tears when stretched past the second. */
const SLACK = 1.01;
const TEARS = 1.05;
const GRAVITY = 9;
const PASSES = 6;
/** Pull of a tearing cable on the pole that still stands (radians/s). */
const TUG = 0.35;
/** Above the ground, so the ribbon does not sink into it. */
const LIES = 0.04;
/** Seconds after the last change until a rope is left alone. */
const AWAKE = 5;

const VIEW = new THREE.Vector3(CAMERA_OFFSET.x, CAMERA_OFFSET.y, CAMERA_OFFSET.z).normalize();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();
const _side = new THREE.Vector3();

/** The cables of one span after a pole has fallen. */
interface Ropes {
  span: number;
  /** x, y, z of every point of every cable, now and one step ago. */
  now: Float32Array;
  before: Float32Array;
  /** Length of one segment of each cable. */
  link: number[];
  /** Which poles still hold on. */
  held: [boolean, boolean];
  left: number;
}

export function createWires(
  spans: ReadonlyArray<readonly [WirePole, WirePole]>,
  sampleGround: GameContext['sampleGround'],
): { mesh: THREE.Mesh; update(dt: number): void } {
  const perCable = POINTS * 2;
  const perSpan = perCable * INSULATORS.length;
  const position = new THREE.BufferAttribute(new Float32Array(spans.length * perSpan * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  const index: number[] = [];
  for (let c = 0; c < spans.length * INSULATORS.length; c++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const v = c * perCable + s * 2;
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
  }

  function ends(span: number, cable: number): void {
    _a.copy(INSULATORS[cable]).applyMatrix4(spans[span][0].matrix);
    _b.copy(INSULATORS[cable]).applyMatrix4(spans[span][1].matrix);
  }

  /** Point `s` of the hanging curve between _a and _b. */
  function curve(s: number, out: THREE.Vector3): THREE.Vector3 {
    const t = s / SEGMENTS;
    out.lerpVectors(_a, _b, t);
    out.y -= _a.distanceTo(_b) * SAG * 4 * t * (1 - t);
    return out;
  }

  function hang(span: number): void {
    let v = span * perSpan;
    for (let c = 0; c < INSULATORS.length; c++) {
      ends(span, c);
      _side.subVectors(_b, _a).cross(VIEW).setLength(HALF_WIDTH);
      for (let s = 0; s < POINTS; s++) {
        curve(s, _p);
        position.setXYZ(v++, _p.x + _side.x, _p.y + _side.y, _p.z + _side.z);
        position.setXYZ(v++, _p.x - _side.x, _p.y - _side.y, _p.z - _side.z);
      }
    }
  }

  const loose: Ropes[] = [];
  const isLoose = spans.map(() => false);

  /** From the curve it last hung in: the pole has only just begun to fall. */
  function loosen(span: number): void {
    const size = INSULATORS.length * POINTS * 3;
    const r: Ropes = { span, now: new Float32Array(size), before: new Float32Array(size), link: [], held: [true, true], left: AWAKE };
    for (let c = 0; c < INSULATORS.length; c++) {
      ends(span, c);
      let length = 0;
      for (let s = 0; s < POINTS; s++) {
        curve(s, _p).toArray(r.now, (c * POINTS + s) * 3);
        if (s > 0) length += _p.distanceTo(_side);
        _side.copy(_p);
      }
      r.link.push((length * SLACK) / SEGMENTS);
    }
    r.before.set(r.now);
    loose.push(r);
    isLoose[span] = true;
  }

  /** Let go at the pole that falls, or at the first one if both do. */
  function tear(r: Ropes): void {
    const poles = spans[r.span];
    const end = poles[0].phase === 'stands' ? 1 : 0;
    r.held[end] = false;
    const other = poles[1 - end];
    if (other.phase !== 'stands') return;
    const pull = _b.sub(_a).multiplyScalar(end === 1 ? 1 : -1);
    const flat = Math.hypot(pull.x, pull.z) || 1;
    other.speedX += (pull.x / flat) * TUG;
    other.speedZ += (pull.z / flat) * TUG;
  }

  function pin(r: Ropes, cable: number): void {
    ends(r.span, cable);
    if (r.held[0]) _a.toArray(r.now, cable * POINTS * 3);
    if (r.held[1]) _b.toArray(r.now, (cable * POINTS + SEGMENTS) * 3);
  }

  function swingRopes(r: Ropes, dt: number): void {
    const { now, before, link, held } = r;
    if (spans[r.span][0].dirty || spans[r.span][1].dirty) r.left = AWAKE;
    r.left -= dt;
    if (held[0] && held[1]) {
      ends(r.span, 1);
      if (_a.distanceTo(_b) > link[1] * SEGMENTS * TEARS) tear(r);
    }
    const fall = GRAVITY * dt * dt;
    for (let i = 0; i < now.length; i += 3) {
      const y = sampleGround(now[i], now[i + 2]).height + LIES;
      const lies = now[i + 1] <= y + 0.01;
      const keep = lies ? 0.6 : 0.985;
      for (let k = 0; k < 3; k++) {
        const at = now[i + k];
        now[i + k] += (at - before[i + k]) * keep - (k === 1 ? fall : 0);
        before[i + k] = at;
      }
      if (now[i + 1] < y) now[i + 1] = y;
    }
    for (let c = 0; c < INSULATORS.length; c++) {
      pin(r, c);
      for (let pass = 0; pass < PASSES; pass++) {
        for (let s = 0; s < SEGMENTS; s++) {
          const i = (c * POINTS + s) * 3;
          const dx = now[i + 3] - now[i];
          const dy = now[i + 4] - now[i + 1];
          const dz = now[i + 5] - now[i + 2];
          const d = Math.hypot(dx, dy, dz);
          if (d <= link[c]) continue; // a rope pulls, it does not push
          const fix = (d - link[c]) / d;
          const first = s === 0 && held[0] ? 0 : s === SEGMENTS - 1 && held[1] ? 1 : 0.5;
          now[i] += dx * fix * first;
          now[i + 1] += dy * fix * first;
          now[i + 2] += dz * fix * first;
          now[i + 3] -= dx * fix * (1 - first);
          now[i + 4] -= dy * fix * (1 - first);
          now[i + 5] -= dz * fix * (1 - first);
        }
      }
    }
    draw(r);
  }

  function draw({ span, now }: Ropes): void {
    let v = span * perSpan;
    for (let c = 0; c < INSULATORS.length; c++) {
      for (let s = 0; s < POINTS; s++) {
        const i = (c * POINTS + s) * 3;
        const from = (c * POINTS + Math.max(0, s - 1)) * 3;
        const to = (c * POINTS + Math.min(SEGMENTS, s + 1)) * 3;
        _side.set(now[to] - now[from], now[to + 1] - now[from + 1], now[to + 2] - now[from + 2]).cross(VIEW);
        if (_side.lengthSq() < 1e-10) _side.set(1, 0, 0);
        _side.setLength(HALF_WIDTH);
        position.setXYZ(v++, now[i] + _side.x, now[i + 1] + _side.y, now[i + 2] + _side.z);
        position.setXYZ(v++, now[i] - _side.x, now[i + 1] - _side.y, now[i + 2] - _side.z);
      }
    }
  }

  for (let i = 0; i < spans.length; i++) hang(i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x23262b, side: THREE.DoubleSide }));
  mesh.name = 'power-lines';
  mesh.visible = spans.length > 0;
  mesh.frustumCulled = false;

  return {
    mesh,
    update(dt) {
      for (let i = 0; i < spans.length; i++) {
        const [a, b] = spans[i];
        if (isLoose[i] || (!a.dirty && !b.dirty)) continue;
        if (a.phase !== 'stands' || b.phase !== 'stands') loosen(i);
        else hang(i);
        position.needsUpdate = true;
      }
      for (const r of loose) {
        if (r.left <= 0 && !spans[r.span][0].dirty && !spans[r.span][1].dirty) continue;
        swingRopes(r, dt);
        position.needsUpdate = true;
      }
    },
  };
}
