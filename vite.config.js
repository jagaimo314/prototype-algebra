import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

// Multi-page build. Without this, `vite build` only bundles `index.html` —
// `booth.html` and `game.html` (the actual game) never make it into `dist/`.
// The twelve `test/` harnesses are deliberately left out: they're dev-server-only
// per test/CLAUDE.md, and listing them here would ship debug pages with the demo.
//
// `base` is set for deployment as a subpage at brycewalters.dev/unknown-works/ —
// change this if the deploy path ever moves. Scoped to `command === 'build'` so
// `npm run dev` (and the dev-server launch config) still serves from the root;
// `base` affects dev serving too, and there is no reason the local workflow
// should have to know about the eventual deploy path.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/unknown-works/' : '/',
  build: {
    // oxc is Vite 8's own production default (it moved off esbuild, which now
    // needs a separate install to use as a minifier at all — naming 'esbuild'
    // here breaks the build on this version). Named explicitly so a future
    // Vite upgrade changing that default can't silently ship unminified code.
    minify: 'oxc',
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        booth: fileURLToPath(new URL('./booth.html', import.meta.url)),
        game: fileURLToPath(new URL('./game.html', import.meta.url)),
      },
    },
  },
}));
