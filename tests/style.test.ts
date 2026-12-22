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

describe('field report styles', () => {
  const panel = vars.get('--panel') ?? '';

  it.each([
    '.popup-card h2',
    '.popup-card .blurb',
    '.popup-card .sec-label',
    '.popup-card .footer',
    '.report .kicker',
    '.clue-meaning',
    '.chip',
    '.btn.classified',
  ])('%s has a contrast of at least 4.5:1', (selector) => {
    // The lightest surface any of them sits on.
    expect(contrast(color(selector), panel)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the buttons in reach however long the text is', () => {
    const actions = rule('.report .actions');
    expect(actions.get('position')).toBe('sticky');
    expect(actions.get('bottom')).toBe('0');
    expect(rule('.popup-card').get('overflow-y')).toBe('auto');
  });
});

describe('HUD styles', () => {
  it('stays readable over the brightest ground, dimmed or not', () => {
    const [r, g, b, a] = (vars.get('--hud-back') ?? '').match(/[\d.]+/g)?.map(Number) ?? [];
    const overWhite = [r, g, b].map((c) => Math.round(c * a + 255 * (1 - a)).toString(16).padStart(2, '0')).join('');
    expect(rule('.hud-panel').get('background')).toBe('var(--hud-back)');
    for (const text of ['--ink', '--ink-dim', '--accent', '--accent-2']) {
      expect(contrast(vars.get(text) ?? '', overWhite), text).toBeGreaterThanOrEqual(4.5);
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
