import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { fastRaces, FROM_DISK, listenForErrors, open } from './helpers.ts';

test('the booth file is under 2 MB and asks the network for nothing', { tag: '@everywhere' }, async ({ page }) => {
  expect(statSync(join(import.meta.dirname, '../dist/index.html')).size).toBeLessThan(2_000_000);
  const asked: string[] = [];
  page.on('request', (request) => {
    if (!/^(file|data|blob):/.test(request.url())) asked.push(request.url());
  });
  await open(page, FROM_DISK);
  expect(await fastRaces(page, 0, 1)).toBe(1);
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => document.fonts.check('400 30px "Lilita One"'))).toBe(true);
});

test('the self-test passes in this browser', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  await page.goto(`${FROM_DISK}?selftest`);
  await expect(page.locator('table')).toHaveAttribute('data-pass', 'true');
  await expect(page.locator('h1')).toHaveText('This browser is exact');
  expect(errors).toEqual([]);
});
