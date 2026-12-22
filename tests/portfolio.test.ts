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

  it('lists on the résumé page the projects of the résumé PDF: work, then personal', () => {
    const { work, personal } = getClassicProjects();
    expect(work.map((p) => p.id)).toEqual([
      'jwallet-mobile',
      'jwallet-miniapp',
      'jwallet-backend',
      'easyidrbot',
      'adx-asia-2026',
      'adx-asia',
    ]);
    expect(personal.map((p) => p.id)).toEqual(['kikitori', 'dumb-dumb-man']);
  });

  it('shows in the game everything the résumé page lists, and more', () => {
    const { work, personal } = getClassicProjects();
    const gameIds = getGameProjects().map((p) => p.id);
    expect(gameIds).toEqual(expect.arrayContaining([...work, ...personal].map((p) => p.id)));
    expect(gameIds).toEqual(expect.arrayContaining(['trayfold', 'slice', 'pour']));
  });

  it('does not list the withdrawn MCP bridge projects anywhere', () => {
    const ids = getProjects().map((p) => p.id);
    expect(ids).not.toContain('godot-mcp-bridge');
    expect(ids).not.toContain('aseprite-mcp-bridge');
  });
});
