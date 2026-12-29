import { join } from 'node:path';
import { defineConfig } from 'vite';

/** Serves the game and the studio from one address. Nothing reloads while the film is made. */
export default defineConfig({
  root: join(import.meta.dirname, '..'),
  cacheDir: join(import.meta.dirname, '../node_modules/.vite-film'),
  server: { host: '127.0.0.1', port: 4190, strictPort: true, hmr: false, watch: null },
});
