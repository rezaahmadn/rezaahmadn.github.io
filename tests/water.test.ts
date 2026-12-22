import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createWater } from '../src/world/water';
import { LAKE_CENTER, LAKE_REACH, RIPPLE_MAX, RIPPLE_SPLASH_AMP, WATER_LEVEL } from '../src/config';

const RADIUS = 10;
/** A round lake, 2 deep in the middle, in ground that rises 0.2 per unit. */
const bowl = (x: number, z: number): number =>
  WATER_LEVEL + 0.2 * (Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z) - RADIUS);

function lake() {
  const scene = new THREE.Scene();
  const water = createWater(scene, bowl);
  const sheet = scene.getObjectByName('water') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const { uniforms } = sheet.material;
  /** The rings the shader draws. */
  const rings = (): THREE.Vector4[] => uniforms.ripples.value.slice(0, uniforms.rippleCount.value);
  return { water, sheet, uniforms, rings };
}

describe('the lake', () => {
  it('lies flat at the water level over the whole lake', () => {
    const { sheet } = lake();
    const box = new THREE.Box3().setFromObject(sheet);
    expect(box.min.y).toBeCloseTo(WATER_LEVEL);
    expect(box.max.y).toBeCloseTo(WATER_LEVEL);
    expect(box.min.x).toBeCloseTo(LAKE_CENTER.x - LAKE_REACH);
    expect(box.max.z).toBeCloseTo(LAKE_CENTER.z + LAKE_REACH);
  });

  it('knows how deep it is and how far the shore', () => {
    const { data, width, height } = lake().uniforms.bedMap.value.image;
    /** Depth and distance to the shore this far east of the middle, as shares of their full scale. */
    const at = (east: number): [number, number] => {
      const t = (Math.floor(height / 2) * width + Math.floor(((east + LAKE_REACH) / (2 * LAKE_REACH)) * width)) * 2;
      return [data[t], data[t + 1]];
    };
    expect(at(RADIUS + 1)).toEqual([0, 0]);
    expect(at(0)[0]).toBeGreaterThan(at(5)[0]);
    expect(at(5)[0]).toBeGreaterThan(at(9)[0]);
    expect(at(9)[0]).toBeGreaterThan(0);
    // The shore is 4 and 2 units away.
    expect(at(6)[1] / at(8)[1]).toBeCloseTo(2, 0);
  });

  it('spreads a ring from where it is stirred, for a few seconds', () => {
    const { water, rings } = lake();
    expect(rings()).toHaveLength(0);
    water.addRipple(-25, -18, RIPPLE_SPLASH_AMP);
    water.update(0.5);
    expect(rings().map((r) => r.toArray())).toEqual([[-25, -18, RIPPLE_SPLASH_AMP, 0.5]]);
    for (let i = 0; i < 60 * 5; i++) water.update(1 / 60);
    expect(rings()).toHaveLength(0);
  });

  it('gives up its oldest rings when there are too many', () => {
    const { water, rings } = lake();
    for (let i = 0; i < 3 * RIPPLE_MAX; i++) {
      water.addRipple(i, 0, 1);
      water.update(1 / 60);
    }
    const kept = rings().map((r) => r.x).sort((a, b) => a - b);
    expect(kept).toEqual(Array.from({ length: RIPPLE_MAX }, (_, i) => 2 * RIPPLE_MAX + i));
  });
});
