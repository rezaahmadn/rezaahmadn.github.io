import { describe, it, expect } from 'vitest';
import { getGameSites, type Site } from '../src/data/sites';
import { buildReport } from '../src/ui/report';

/** Lower-case words of a text, accents and punctuation removed. */
const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g) ?? [];

/** Words that carry meaning in a clue, not "the", "that" or "marked". */
const FILLER = new Set(['that', 'only', 'with', 'marked', 'every', 'over', 'under', 'going', 'still']);
const keywords = (text: string): string[] => words(text).filter((w) => w.length >= 4 && !FILLER.has(w));

const sitesWithPlace = getGameSites().flatMap((site) => (site.place ? [{ site, place: site.place }] : []));

describe('radio lines point at the building the player sees', () => {
  it.each(sitesWithPlace.map(({ site, place }) => [site.id, site, place] as const))('%s', (_id, site, place) => {
    const line = site.radioLine ?? '';
    const spoken = new Set(words(line));

    const missing = words(place.name).filter((w) => !spoken.has(w));
    expect(missing, `line does not say "${place.name}"`).toEqual([]);

    const named = place.clues.filter((c) => keywords(c.thing).some((w) => spoken.has(w)));
    expect(named.length, 'line mentions no clue').toBeGreaterThan(0);

    expect(line.endsWith('Over.')).toBe(true);
    // Longer lines cover half a phone screen.
    expect(line.length).toBeLessThanOrEqual(210);
  });
});

describe('field report', () => {
  const base: Site = {
    id: 'x',
    kind: 'project',
    title: 'A project',
    blurb: 'What it is.',
    tech: ['TypeScript'],
    building: 'wrecked-building',
  };

  it('names the building and lists its clues in order, numbered from 1', () => {
    for (const { site, place } of sitesWithPlace) {
      const report = buildReport(site);
      expect(report.place, site.id).toBe(place.name);
      expect(report.clues, site.id).toEqual(
        place.clues.map((c, i) => ({ number: i + 1, thing: c.thing, meaning: c.meaning })),
      );
      expect(report.pictureAlt, site.id).toContain(place.name);
      for (const c of place.clues) expect(report.pictureAlt, site.id).toContain(c.thing);
      expect(report.title).toBe(site.title);
      expect(report.blurb).toBe(site.blurb);
    }
  });

  it('still makes a sensible report for a site on a scenery building', () => {
    const report = buildReport(base);
    expect(report.place).toBe('');
    expect(report.clues).toEqual([]);
    expect(report.pictureAlt).toContain('A project');
  });

  it('says what a project is built with, in one sentence', () => {
    expect(buildReport({ ...base, tech: ['React', 'TypeScript'] }).tech).toEqual({
      kind: 'built',
      text: 'Built with React, TypeScript',
    });
    expect(buildReport({ ...base, tech: [] }).tech).toEqual({ kind: 'none' });
  });

  it('shows labelled chips as steps in their order', () => {
    const workshop = sitesWithPlace.find(({ site }) => site.id === 'ai-workshop');
    expect(workshop && buildReport(workshop.site).tech).toEqual({
      kind: 'steps',
      label: 'Build loop',
      steps: ['spec', 'plan', 'implement', 'verify', 'ship'],
    });
  });

  it('does not say the commander is "built with" anything', () => {
    const hq = sitesWithPlace.find(({ site }) => site.id === 'commander-hq');
    expect(hq && buildReport(hq.site).tech).toEqual({ kind: 'none' });
  });

  it('links in a new tab, except mailto', () => {
    expect(buildReport({ ...base, url: 'https://example.com' }).action).toEqual({
      kind: 'link',
      label: 'Visit website',
      icon: 'right',
      href: 'https://example.com',
      newTab: true,
    });
    expect(buildReport({ ...base, url: 'mailto:a@b.co', ctaLabel: 'Write' }).action).toEqual({
      kind: 'link',
      label: 'Write',
      icon: 'mail',
      href: 'mailto:a@b.co',
      newTab: false,
    });
  });

  it('says on the button where a project leads, short enough for a small phone', () => {
    const labels = new Map(
      getGameSites().flatMap((site) => {
        const { action } = buildReport(site);
        return site.kind === 'project' && action.kind === 'link' ? [[site.id, action.label] as const] : [];
      }),
    );
    expect(Object.fromEntries(labels)).toEqual({
      'jwallet-mobile': 'Open Google Play',
      'jwallet-miniapp': 'Open in Telegram',
      easyidrbot: 'Open in Telegram',
      'adx-asia': 'Visit website',
      'commander-hq': 'View LinkedIn',
      kikitori: 'Visit website',
      trayfold: 'View on GitHub',
      'dumb-dumb-man': 'Play the game',
      slice: 'View on GitHub',
      pour: 'View on GitHub',
      benteng: 'Play the game',
    });
    for (const label of labels.values()) expect(label.length, label).toBeLessThanOrEqual(17);
  });

  it('leaves arrows and letters to the icons, and keeps the words', () => {
    const labels = getGameSites().flatMap((site) => {
      const { action } = buildReport(site);
      return action.kind === 'none' ? [] : [action.label];
    });
    for (const label of labels) expect(label).toMatch(/^[\w(][\w (),]*$/);
    expect(labels).toEqual(
      expect.arrayContaining(['Visit website', 'Open Resume (PDF)', 'Open a channel', 'Classified, no public link']),
    );
  });

  it('marks a project without a link classified, and a landmark not', () => {
    expect(buildReport(base).action.kind).toBe('classified');
    expect(buildReport({ ...base, kind: 'landmark' }).action.kind).toBe('none');
  });
});
