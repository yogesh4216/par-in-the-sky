import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: {
    assetsInlineLimit: 100_000_000,
  },
  // The browser tests in e2e belong to Playwright.
  test: { include: ['tests/**/*.test.ts'] },
});