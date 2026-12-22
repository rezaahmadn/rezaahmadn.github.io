import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // Tests that build many worlds take seconds, more on a busy machine.
  test: { testTimeout: 30_000 },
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
