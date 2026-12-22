import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
/** All sheets in cascade order, without comments. */
const css = [...read('../src/style.css').matchAll(/@import '\.\/(.*?)'/g)]
  .map(([, path]) => read(`../src/${path}`))
  .join('\n')
  .replace(/\/\*.*?\*\//gs, '');

/** The declarations of the first rule with exactly this selector. */
function rule(selector: string): Map<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = css.match(new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`))?.[1];
  if (body === undefined) throw new Error(`no rule for ${selector}`);
  return new Map(
    body
      .split(';')
      .map((d) => d.split(/:(.*)/s))
      .filter((d) => d.length > 1)
      .map(([k, v]) => [k.trim(), v.trim()]),
  );
}

const vars = rule(':root');

function color(selector: string): string {
  const value = rule(selector).get('color') ?? '';
  const name = value.match(/^var\((--[\w-]+)\)$/)?.[1];
  return name ? (vars.get(name) ?? '') : value;
}

function luminance(hex: string): number {
  const digits = hex.replace(/^#/, '');
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  expect(full, hex).toMatch(/^[\da-f]{6}$/i);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('card styles', () => {
  it.each([
    ['.popup-card h2', '--green'],
    ['.report .blurb', '--green'],
    ['.tech', '--green'],
    ['.clue', '--cream'],
  ])('%s has a contrast of at least 4.5:1 on %s', (selector, face) => {
    expect(contrast(color(selector), vars.get(face) ?? '')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the buttons in reach however long the text is', () => {
    const actions = rule('.report .actions');
    expect(actions.get('position')).toBe('sticky');
    expect(actions.get('bottom')).toBe('0');
    expect(rule('.popup-content').get('overflow-y')).toBe('auto');
  });
});

describe('classic page styles', () => {
  it('has no text on the page smaller than 16px', () => {
    const sheet = read('../src/styles/classic.css').split('@media print')[0];
    const sizes = [...sheet.matchAll(/font-size: ([\d.]+)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(5);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  });

  it.each(['.c-when', '.c-locked', '.c-project .c-tech'])('%s has a contrast of at least 4.5:1', (selector) => {
    expect(contrast(color(selector), vars.get('--cream') ?? '')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('HUD styles', () => {
  it('stands on solid plates, so it reads over the brightest ground', () => {
    expect(rule('.plate').get('background')).toBe('var(--face)');
    expect([...css.matchAll(/--face: ([^;]+);/g)].map(([, face]) => face).join()).not.toMatch(/rgba|transparent/);
  });

  it.each([
    ['.classic-link', '--blue'],
    ['.seed.copied', '--cream'],
  ])('%s has a contrast of at least 4.5:1', (selector, face) => {
    const all = [...css.matchAll(new RegExp(`${selector.replace(/\./g, '\\.')} \\{[^}]*?[^-]color: var\\((--[\\w-]+)\\)`, 'g'))];
    expect(all.length).toBeGreaterThan(0);
    for (const [, name] of all) {
      expect(contrast(vars.get(name) ?? '', vars.get(face) ?? '')).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('plates', () => {
  it.each([
    ['cream', '--navy', '--cream'],
    ['green', '--white', '--green'],
    ['blue', '--white', '--blue'],
    ['red', '--white', '--red'],
    ['yellow', '--navy', '--yellow'],
    ['stone', '--navy-soft', '--stone'],
  ])('text on %s has a contrast of at least 4.5:1', (_name, ink, face) => {
    expect(contrast(vars.get(ink) ?? '', vars.get(face) ?? '')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('start screen, wipe and radio', () => {
  it.each([
    ['.progress-text', '--yellow'],
    ['.progress-text', '--stone'],
    ['.load-links a', '--cream'],
    ['.commander-name', '--cream'],
    ['.bubble .dots .hint', '--cream'],
  ])('%s on %s has a contrast of at least 4.5:1', (selector, face) => {
    expect(contrast(color(selector), vars.get(face) ?? '')).toBeGreaterThanOrEqual(4.5);
  });

  it('the stage card reads on the curtains', () => {
    const curtain = rule('.curtain').get('background') ?? '';
    expect(contrast(color('.stage-card'), curtain)).toBeGreaterThanOrEqual(4.5);
  });

  it('text still to be typed keeps its place, so the box does not grow', () => {
    const { visibility, display } = Object.fromEntries(rule('.untyped'));
    expect([visibility, display]).toEqual(['hidden', undefined]);
  });
});
