import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { getGameSites } from '../src/data/sites';
import type { PoiSpot } from '../src/types';
import { createPOIs } from '../src/world/poi';
import { flatContext } from './helpers/fakeContext';

const DT = 1 / 60;

describe('a rammed project building', () => {
  // Labels and signs are painted on canvases, which stay blank here.
  beforeAll(() => {
    vi.stubGlobal('window', { innerWidth: 1500, innerHeight: 950 });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
  });
  afterAll(() => vi.unstubAllGlobals());

  function build() {
    const ctx = flatContext(1);
    ctx.renderer = { getDrawingBufferSize: (v: THREE.Vector2) => v.set(1500, 950) } as unknown as THREE.WebGLRenderer;
    const spots: PoiSpot[] = getGameSites().map((site, i) => ({ site, position: new THREE.Vector3(i * 20, 0.5, 0), yaw: 0 }));
    const puffs: number[] = [];
    const poi = createPOIs(ctx, spots, undefined, undefined, undefined, (x) => puffs.push(x));
    const tank = new THREE.Vector3(0, 0.5, 500);
    /** Farthest any building gets from its place while time passes. */
    const watch = (seconds: number): number => {
      let far = 0;
      for (let t = 0; t < seconds; t += DT) {
        poi.update(DT, tank);
        for (const p of poi.pois) far = Math.max(far, Math.hypot(p.mesh.position.x - p.position.x, p.mesh.position.z - p.position.z));
      }
      return far;
    };
    return { ctx, poi, puffs, watch };
  }

  it('holds, sheds dust, shivers a little and stands where it stood', () => {
    const { ctx, poi, puffs, watch } = build();
    const before = [...ctx.colliders];
    expect(before).toHaveLength(poi.pois.length);
    for (const c of before) expect(c.ram!(6, 0, -1)).toBeNull();
    expect(ctx.colliders).toEqual(before);
    expect(puffs.length).toBeGreaterThanOrEqual(before.length);
    const far = watch(0.4);
    expect(far).toBeGreaterThan(0.02);
    expect(far).toBeLessThan(0.15);
    watch(0.3);
    expect(watch(0.2)).toBeCloseTo(0);
    expect(ctx.bumps).toHaveLength(0);
  });

  it('does not mind a tank that leans on it', () => {
    const { ctx, puffs, watch } = build();
    for (const c of ctx.colliders) expect(c.ram!(0.4, 0, -1)).toBeNull();
    expect(puffs).toHaveLength(0);
    expect(watch(0.3)).toBeCloseTo(0);
  });
});
