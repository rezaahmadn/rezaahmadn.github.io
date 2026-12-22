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
      expect(report.kicker, site.id).toContain(place.name);
      expect(report.clues, site.id).toEqual(
        place.clues.map((c, i) => ({ number: i + 1, thing: c.thing, meaning: c.meaning })),
      );
      expect(report.portraitAlt, site.id).toContain(place.name);
      for (const c of place.clues) expect(report.portraitAlt, site.id).toContain(c.thing);
      expect(report.title).toBe(site.title);
      expect(report.blurb).toBe(site.blurb);
      expect(report.chips).toEqual(site.tech);
    }
  });

  it('still makes a sensible report for a site on a scenery building', () => {
    const report = buildReport(base);
    expect(report.kicker).toBe('Field report');
    expect(report.clues).toEqual([]);
    expect(report.portraitAlt).toContain('A project');
    expect(report.chipsLabel).toBe('Armament');
  });

  it('links in a new tab, except mailto', () => {
    expect(buildReport({ ...base, url: 'https://example.com' }).action).toEqual({
      kind: 'link',
      label: 'Deploy to project →',
      href: 'https://example.com',
      newTab: true,
    });
    expect(buildReport({ ...base, url: 'mailto:a@b.co', ctaLabel: 'Write' }).action).toEqual({
      kind: 'link',
      label: 'Write',
      href: 'mailto:a@b.co',
      newTab: false,
    });
  });

  it('marks a project without a link classified, and a landmark not', () => {
    expect(buildReport(base).action.kind).toBe('classified');
    expect(buildReport({ ...base, kind: 'landmark' }).action.kind).toBe('none');
  });
});
