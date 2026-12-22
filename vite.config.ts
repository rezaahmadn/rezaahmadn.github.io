import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // Tests that build many worlds take seconds here and up to a minute on GitHub's machines.
  test: { testTimeout: 240_000, hookTimeout: 240_000, setupFiles: './tests/setup.ts' },
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        resume: new URL('./index.html', import.meta.url).pathname,
        game: new URL('./game.html', import.meta.url).pathname,
        classic: new URL('./classic.html', import.meta.url).pathname,
      },
    },
  },
});
