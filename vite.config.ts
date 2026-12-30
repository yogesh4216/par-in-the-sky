import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The fonts are free, but their licence has to travel with every copy of the game. So it stands at the end of the file. */
const fontLicences: Plugin = {
  name: 'font-licences',
  transformIndexHtml(html) {
    const texts = ['lilita-one', 'barlow', 'barlow-condensed'].map((font) => readFileSync(new URL(`node_modules/@fontsource/${font}/LICENSE`, import.meta.url), 'utf8'));
    const holders = new Set(texts.map((text) => text.split('\n')[0]!.replace(/ Barlow\w*-ThinItalic.*/, '')));
    const terms = new Set(texts.map((text) => text.slice(text.indexOf('This Font Software is licensed')).trim()));
    if (terms.size !== 1) throw new Error('The fonts have different licences now. Look at them before you build.');
    const notice = ['Fonts in this file: Lilita One, Barlow and Barlow Condensed.', [...holders].join('\n'), ...terms].join('\n\n');
    // A comment must not hold two hyphens in a row, and the licence draws lines with them.
    return html.replace(/<\/html>\s*$/, () => `<!--\n${notice.replace(/-{2,}/g, '').replace(/\n{3,}/g, '\n\n')}\n-->\n</html>\n`);
  },
};

export default defineConfig({
  base: './',
  plugins: [fontLicences, viteSingleFile()],
  build: {
    assetsInlineLimit: 100_000_000,
    // One file has nothing to load ahead of time.
    modulePreload: false,
  },
  // The browser tests in e2e belong to Playwright.
  test: { include: ['tests/**/*.test.ts'] },
});
