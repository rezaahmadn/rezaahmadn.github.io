import { describe, it, expect } from 'vitest';
import {
  MAX_GAME_PROJECTS,
  getClassicProjects,
  getGameProjects,
  getProjects,
} from '../src/data/projects';

describe('portfolio project lists', () => {
  it('every featured project has a public url', () => {
    const featured = getProjects().filter((p) => p.featured);
    expect(featured.length).toBeGreaterThan(0);
    for (const p of featured) {
      expect(p.url, p.id).toBeDefined();
      expect(() => new URL(p.url as string), p.id).not.toThrow();
    }
  });

  it('keeps the game map at or under the 12-building limit', () => {
    expect(MAX_GAME_PROJECTS).toBe(12);
    expect(getGameProjects().length).toBeLessThanOrEqual(MAX_GAME_PROJECTS);
  });

  it('leaves gameHidden projects off the map', () => {
    const gameIds = new Set(getGameProjects().map((p) => p.id));
    for (const p of getProjects()) {
      expect(gameIds.has(p.id), p.id).toBe(!p.gameHidden);
    }
  });

  it('lists featured projects first on the classic page, without duplicates or hidden ones', () => {
    const { featured, others } = getClassicProjects();
    expect(featured.every((p) => p.featured)).toBe(true);
    expect(others.some((p) => p.featured)).toBe(false);

    const ids = [...featured, ...others].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);

    const expected = getProjects()
      .filter((p) => !p.classicHidden)
      .map((p) => p.id);
    expect([...ids].sort()).toEqual([...expected].sort());
  });

  it('features J-Wallet Mobile, kikitori and dumb-dumb-man in that order', () => {
    expect(getClassicProjects().featured.map((p) => p.id)).toEqual([
      'jwallet-mobile',
      'kikitori',
      'dumb-dumb-man',
    ]);
  });

  it('does not list the withdrawn MCP bridge projects anywhere', () => {
    const ids = getProjects().map((p) => p.id);
    expect(ids).not.toContain('godot-mcp-bridge');
    expect(ids).not.toContain('aseprite-mcp-bridge');
  });
});
