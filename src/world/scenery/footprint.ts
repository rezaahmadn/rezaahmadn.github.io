/** footprint.ts — the ground the player's tank stands on, seen by what it runs over. */

import * as THREE from 'three';

/** Half the length and width over the tracks, and how soft the edge is. */
const LENGTH = 2.15;
const WIDTH = 1.4;
const EDGE = 0.45;
/** Height of its deck: what falls on the tank lands there. */
const DECK = 1.3;

/** What the scenery needs to know of the tank: `Object3D.position` and `quaternion`. */
export interface Tank {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

const _ahead = new THREE.Vector3();

export class Footprint {
  x = 0;
  y = -1e3;
  z = 0;
  /** Unit vector to its front. */
  aheadX = 0;
  aheadZ = -1;
  /** Speed over the ground, and which way. */
  speed = 0;
  moveX = 0;
  moveZ = -1;
  private placed = false;

  follow(tank: Tank, dt: number): void {
    const { x, y, z } = tank.position;
    _ahead.set(0, 0, -1).applyQuaternion(tank.quaternion);
    const len = Math.hypot(_ahead.x, _ahead.z) || 1;
    this.aheadX = _ahead.x / len;
    this.aheadZ = _ahead.z / len;
    const dx = x - this.x;
    const dz = z - this.z;
    const gone = Math.hypot(dx, dz);
    this.speed = this.placed && dt > 0 ? gone / dt : 0;
    if (gone > 1e-4 && this.placed) {
      this.moveX = dx / gone;
      this.moveZ = dz / gone;
    }
    this.placed = true;
    this.x = x;
    this.y = y;
    this.z = z;
  }

  near(x: number, z: number, reach: number): boolean {
    const r = reach + LENGTH;
    return (x - this.x) ** 2 + (z - this.z) ** 2 < r * r;
  }

  /** How much of the tank's weight is on (x, z): 0 outside, 1 well under it. */
  load(x: number, z: number): number {
    const dx = x - this.x;
    const dz = z - this.z;
    const along = LENGTH - Math.abs(dx * this.aheadX + dz * this.aheadZ);
    const across = WIDTH - Math.abs(dx * this.aheadZ - dz * this.aheadX);
    return THREE.MathUtils.clamp(Math.min(along, across) / EDGE + 0.5, 0, 1);
  }

  /** Height of the deck if (x, z) is over the tank, or -Infinity. */
  deck(x: number, z: number): number {
    return this.load(x, z) > 0.5 ? this.y + DECK : -Infinity;
  }
}
