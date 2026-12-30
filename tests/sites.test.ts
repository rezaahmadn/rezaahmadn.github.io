import { describe, it, expect, vi, afterEach } from 'vitest';
import { getGameProjects } from '../src/data/projects';
import { AI_WORKSHOP_TEXT, JAPAN_TEXT, getLandmarks, validateLandmarks, type Landmark } from '../src/data/landmarks';
import { MAX_GAME_SITES, getGameSites } from '../src/data/sites';
import { RESUME_URL } from '../src/data/profile';

/** The generic ambience models: a project shouldn't look like scenery. */
const AMBIENCE = new Set(['wrecked-building', 'low-poly-house']);

describe('game sites', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives every game-visible project its own building, none of them ambience', () => {
    const buildings = getGameProjects().map((p) => p.building);
    expect(new Set(buildings).size).toBe(buildings.length);
    for (const b of buildings) expect(AMBIENCE.has(b as string), String(b)).toBe(false);
  });

  it('never reuses a building across projects and landmarks', () => {
    const buildings = getGameSites().map((s) => s.building);
    expect(new Set(buildings).size).toBe(buildings.length);
  });

  it('fits the map: within MAX_GAME_SITES, every project and landmark once', () => {
    const ids = getGameSites().map((s) => s.id);
    expect(ids.length).toBeLessThanOrEqual(MAX_GAME_SITES);
    expect([...ids].sort()).toEqual([...getGameProjects(), ...getLandmarks()].map((s) => s.id).sort());
  });

  it('puts projects first, then landmarks, then projects that joined after seed links were shared', () => {
    const sites = getGameSites();
    const lastLandmark = sites.map((s) => s.kind).lastIndexOf('landmark');
    const kinds = sites.slice(0, lastLandmark + 1).map((s) => s.kind);
    expect(kinds.lastIndexOf('project')).toBeLessThan(kinds.indexOf('landmark'));
    expect(sites.slice(lastLandmark + 1).map((s) => s.id)).toEqual(['benteng']);
  });

  it('every site has a radio line', () => {
    for (const s of getGameSites()) expect(s.radioLine?.trim().length, s.id).toBeGreaterThan(0);
  });
});

describe('landmarks', () => {
  afterEach(() => vi.restoreAllMocks());

  it('every landmark has a title, popup text and a radio line', () => {
    const landmarks = getLandmarks();
    expect(landmarks.map((l) => l.id)).toEqual(['ai-workshop', 'resume-post-office', 'japan-signpost']);
    for (const l of landmarks) {
      expect(l.title.trim(), l.id).not.toBe('');
      expect(l.text.trim(), l.id).not.toBe('');
      expect(l.radioLine.trim(), l.id).not.toBe('');
    }
  });

  it('carries the agreed copy and links', () => {
    const byId = new Map(getLandmarks().map((l) => [l.id, l]));
    expect(byId.get('ai-workshop')?.text).toBe(AI_WORKSHOP_TEXT);
    expect(AI_WORKSHOP_TEXT).toBe(
      'I build with AI coding agents (Claude Code, Codex) every day, with guardrails: I set the requirements and constraints, an agent drafts one plan per phase that I review, a fresh agent follows one plan exactly and stops at the first mismatch, builds and tests are re-run independently, and releases are gated on tests and my own use.',
    );
    expect(byId.get('ai-workshop')?.chips).toEqual(['spec', 'plan', 'implement', 'verify', 'ship']);
    expect(byId.get('resume-post-office')?.url).toBe(RESUME_URL);
    expect(byId.get('japan-signpost')?.text).toBe(JAPAN_TEXT);
    expect(JAPAN_TEXT).toBe('Open to English-speaking roles anywhere in Japan, and to relocating there.');
  });

  it('accepts root-relative and mailto links, rejects empty text or bad links', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const base: Landmark = { id: 'x', title: 'X', text: 'x', radioLine: 'x', building: 'post-office' };
    const result = validateLandmarks([
      { ...base, id: 'rel', url: '/file.pdf' },
      { ...base, id: 'mail', url: 'mailto:a@b.co' },
      { ...base, id: 'bad-url', url: 'not a url' },
      { ...base, id: 'protocol-relative', url: '//evil.example' },
      { ...base, id: 'no-text', text: '  ' },
      { ...base, id: 'no-radio', radioLine: '' },
    ]);
    expect(result.map((l) => l.id)).toEqual(['rel', 'mail']);
    expect(console.error).toHaveBeenCalledTimes(4);
  });
});

describe('hold-fire warning', () => {
  it('covers every building made for Jagad and ADX Asia, and nothing else', () => {
    const warned = getGameSites().flatMap((s) => (s.company ? [`${s.id}: ${s.company}`] : []));
    expect(warned).toEqual([
      'jwallet-mobile: Jagad',
      'jwallet-miniapp: Jagad',
      'jwallet-backend: Jagad',
      'easyidrbot: Jagad',
      'adx-asia-2026: ADX Asia',
      'adx-asia: ADX Asia',
    ]);
  });
});
