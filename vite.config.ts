import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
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
