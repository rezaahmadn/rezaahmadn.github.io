import { describe, it, expect } from 'vitest';
import { getGameProjects } from '../src/data/projects';

/** The generic ambience models: a project shouldn't look like scenery. */
const AMBIENCE = new Set(['wrecked-building', 'low-poly-house']);

describe('game projects', () => {
  it('gives every game-visible project its own building, none of them ambience', () => {
    const buildings = getGameProjects().map((p) => p.building);
    expect(new Set(buildings).size).toBe(buildings.length);
    for (const b of buildings) expect(AMBIENCE.has(b as string), String(b)).toBe(false);
  });
});
