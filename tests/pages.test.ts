import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const root = resolve(__dirname, '..');
const read = (path: string): string => readFileSync(resolve(root, path), 'utf8');

/** Runs the inline script of a page at an address; returns where it sends the visitor. */
function redirect(page: string, url: string): string | null {
  const script = read(page).match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error(`no inline script in ${page}`);
  const { search, hash } = new URL(url);
  let target: string | null = null;
  const location = { search, hash, replace: (to: string) => (target = new URL(to, url).href) };
  new Function('location', 'document', script)(location, { documentElement: { style: {} } });
  return target;
}

const SITE = 'https://rezaahmadn.github.io';

describe('addresses', () => {
  it.each(['?seed=7', '?seed=7&showcase=slice', '?showcase=1', '?spawn=3,-4'])(
    'the main page sends a game link (%s) on to the game',
    (query) => {
      expect(redirect('index.html', `${SITE}/${query}`)).toBe(`${SITE}/game.html${query}`);
    },
  );

  it.each(['', '?utm_source=linkedin', '?reseed=1'])('the main page keeps other visitors (%s)', (query) => {
    expect(redirect('index.html', `${SITE}/${query}`)).toBeNull();
  });

  it('the old résumé address leads to the main page', () => {
    expect(redirect('classic.html', `${SITE}/classic.html`)).toBe(`${SITE}/`);
  });

  it.each([
    ['index.html', '/'],
    ['game.html', '/game.html'],
  ])('%s names its own address and a share picture that exists', (page, path) => {
    const html = read(page);
    expect(html).toContain(`<link rel="canonical" href="${SITE}${path}" />`);
    expect(html).toContain(`<meta property="og:url" content="${SITE}${path}" />`);
    const image = html.match(/property="og:image" content="https:\/\/rezaahmadn\.github\.io\/(.*?)"/)?.[1] ?? '';
    expect(existsSync(resolve(root, 'public', image)), image).toBe(true);
  });
});

describe('the main page', () => {
  it('imports nothing of the game world', () => {
    const seen = new Set<string>();
    const visit = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const [, from] of readFileSync(file, 'utf8').matchAll(/(?:from|import) '([^']+)'/g)) {
        expect(from, `${file} imports a package`).toMatch(/^\./);
        visit(resolve(dirname(file), `${from}.ts`));
      }
    };
    visit(resolve(root, 'src/classic.ts'));
    const folders = new Set([...seen].map((file) => dirname(file).slice(root.length + 1)));
    expect([...folders].sort()).toEqual(['src', 'src/data', 'src/ui']);
  });
});
