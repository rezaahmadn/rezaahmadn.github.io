/**
 * debris.ts — small loose pieces that fly off what breaks, tumble over the ground, lie
 * there for a while and then shrink away. A fixed pool: the oldest piece is used again.
 * Two draw calls, one for boxes and one for wheels, and none while nothing lies around.
 */

import * as THREE from 'three';
import type { GameContext } from '../../types';
import type { BitsKind } from './catalog';
import { moveBody, newBody, type Body } from './rigid';

const BOXES = 90;
const WHEELS = 10;
const LIES = 7;
const SHRINKS = 0.6;

interface Bit {
  /** Full size: x is the long side, y the thin one. */
  size: readonly [number, number, number];
  color: THREE.Color;
  /** Takes the paint of the thing it came off. */
  painted?: boolean;
  count: number;
}

const c = (hex: number): THREE.Color => new THREE.Color(hex);
const GLASS: Bit = { size: [0.16, 0.03, 0.12], color: c(0x9cc3cf), count: 5 };
const PLANK: Bit = { size: [0.75, 0.05, 0.12], color: c(0xa06c3a), count: 5 };
const CRUMB: Bit = { size: [0.2, 0.14, 0.16], color: c(0xb3a896), count: 5 };

const BITS: Record<BitsKind, { wheels: number; bits: readonly Bit[] }> = {
  car: {
    wheels: 1,
    bits: [
      { size: [0.6, 0.05, 0.4], color: c(0xffffff), painted: true, count: 4 },
      { size: [0.7, 0.08, 0.1], color: c(0x2a2a2c), count: 2 },
      { size: [0.2, 0.05, 0.14], color: c(0x7d4b31), count: 4 },
      GLASS,
    ],
  },
  cart: {
    wheels: 1,
    bits: [PLANK, { size: [0.4, 0.04, 0.28], color: c(0xffffff), painted: true, count: 3 }, { size: [0.5, 0.04, 0.05], color: c(0x55555a), count: 3 }],
  },
  bike: {
    wheels: 0,
    bits: [{ size: [0.3, 0.04, 0.16], color: c(0xffffff), painted: true, count: 2 }, { size: [0.4, 0.04, 0.04], color: c(0x6a6a70), count: 3 }],
  },
  stall: {
    wheels: 0,
    bits: [{ ...PLANK, count: 8 }, { size: [0.5, 0.03, 0.4], color: c(0xffffff), painted: true, count: 3 }, { size: [0.13, 0.1, 0.13], color: c(0xe8e2d2), count: 5 }],
  },
  house: {
    wheels: 0,
    bits: [
      { size: [0.36, 0.06, 0.28], color: c(0xa9603f), count: 9 },
      { size: [0.24, 0.12, 0.12], color: c(0xa8583c), count: 5 },
      { size: [0.4, 0.14, 0.3], color: c(0xffffff), painted: true, count: 4 },
    ],
  },
  concrete: { wheels: 0, bits: [CRUMB] },
};

export interface Debris {
  objects: THREE.InstancedMesh[];
  /** Pieces of `kind` fly from around (x, y, z), carried along (dx, dz) at `speed`. */
  fling(kind: BitsKind, x: number, y: number, z: number, spread: number, dx: number, dz: number, speed: number, tint: readonly [number, number, number]): void;
  update(dt: number): void;
}

interface Piece {
  body: Body;
  size: THREE.Vector3;
  age: number;
}

const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _color = new THREE.Color();

export function createDebris(ctx: GameContext): Debris {
  const pool = (geometry: THREE.BufferGeometry, name: string, count: number) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), count);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.count = 0;
    for (let i = 0; i < count; i++) mesh.setColorAt(i, _color.set(0x2a2826));
    const pieces: Piece[] = Array.from({ length: count }, () => ({ body: newBody(), size: new THREE.Vector3(), age: Infinity }));
    return { mesh, pieces, next: 0 };
  };
  const boxes = pool(new THREE.BoxGeometry(1, 1, 1), 'debris', BOXES);
  const wheels = pool(new THREE.CylinderGeometry(0.5, 0.5, 1, 9), 'debris-wheels', WHEELS);
  const pools = [boxes, wheels];

  // Purely visual, so Math.random is fine here.
  const wide = (r: number): number => (Math.random() * 2 - 1) * r;

  function launch(p: Piece, sx: number, sy: number, sz: number, x: number, y: number, z: number, spread: number, dx: number, dz: number, speed: number): void {
    const { body } = p;
    p.size.set(sx, sy, sz);
    p.age = 0;
    body.half.copy(p.size).multiplyScalar(0.5);
    const [ox, oz] = [wide(spread), wide(spread)];
    body.pos.set(x + ox, y + wide(spread * 0.4), z + oz);
    const carry = speed * (0.35 + Math.random() * 0.6);
    body.speed.set(dx * carry + ox * 1.6 + wide(0.9), 1.6 + Math.random() * 2.6, dz * carry + oz * 1.6 + wide(0.9));
    body.spin.set(wide(9), wide(5), wide(9));
    body.turn.setFromAxisAngle(_axis.set(wide(1), wide(1), wide(1)).normalize(), wide(Math.PI));
    body.asleep = false;
    body.still = 0;
  }

  let ground = 0;
  const floor = (): number => ground;

  return {
    objects: [boxes.mesh, wheels.mesh],
    fling(kind, x, y, z, spread, dx, dz, speed, tint) {
      const { bits, wheels: n } = BITS[kind];
      for (const { size, color, painted, count } of bits) {
        _color.copy(color);
        if (painted) _color.setRGB(tint[0], tint[1], tint[2]);
        for (let i = 0; i < count; i++) {
          const s = 0.7 + Math.random() * 0.6;
          launch(boxes.pieces[boxes.next], size[0] * s, size[1], size[2] * s, x, y, z, spread, dx, dz, speed);
          boxes.mesh.setColorAt(boxes.next, _color);
          boxes.next = (boxes.next + 1) % BOXES;
        }
      }
      boxes.mesh.instanceColor!.needsUpdate = true;
      for (let i = 0; i < n; i++) {
        launch(wheels.pieces[wheels.next], 0.42, 0.15, 0.42, x, y, z, spread, dx, dz, speed * 1.5);
        wheels.next = (wheels.next + 1) % WHEELS;
      }
    },
    update(dt) {
      for (const { mesh, pieces } of pools) {
        let last = -1;
        let moved = false;
        for (let i = 0; i < pieces.length; i++) {
          const p = pieces[i];
          if (p.age === Infinity) continue;
          p.age += dt;
          const shrinking = p.age > LIES;
          if (!p.body.asleep || shrinking) {
            if (!p.body.asleep) {
              ground = ctx.sampleGround(p.body.pos.x, p.body.pos.z).height;
              moveBody(p.body, dt, floor);
            }
            const left = shrinking ? Math.max(0, 1 - (p.age - LIES) / SHRINKS) : 1;
            mesh.setMatrixAt(i, _m.compose(p.body.pos, p.body.turn, _s.copy(p.size).multiplyScalar(left)));
            moved = true;
            if (left === 0) p.age = Infinity;
          }
          last = i;
        }
        mesh.count = last + 1;
        mesh.visible = last >= 0;
        if (moved) mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
