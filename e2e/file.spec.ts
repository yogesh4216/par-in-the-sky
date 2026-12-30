import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { fastRaces, FROM_DISK, listenForErrors, open, savedDay } from './helpers.ts';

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

test('the booth file carries the licence of its fonts', () => {
  const file = readFileSync(join(import.meta.dirname, '../dist/index.html'), 'utf8');
  for (const words of ['Juan Montoreano', 'The Barlow Project Authors', 'SIL OPEN FONT LICENSE Version 1.1', 'TERMINATION', 'DISCLAIMER']) expect(file).toContain(words);
});

test('the web page gives out the booth file, and that file starts with an empty day', async ({ page, context }) => {
  await open(page, './');
  await expect(page.locator('.legend')).toContainText('239 robots, in place of visitors');
  await page.getByRole('button', { name: 'Staff' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download the booth file' }).click()]);
  expect(download.suggestedFilename()).toBe('par-in-the-sky.html');
  const folder = mkdtempSync(join(tmpdir(), 'par-'));
  try {
    const file = join(folder, 'par-in-the-sky.html');
    await download.saveAs(file);
    const booth = await context.newPage();
    await open(booth, pathToFileURL(file).href);
    await expect(booth.locator('.legend')).not.toContainText('visitors');
    expect(await fastRaces(booth, 0, 1)).toBe(1);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('the self-test passes in this browser', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  await page.goto(`${FROM_DISK}?selftest`);
  await expect(page.locator('table')).toHaveAttribute('data-pass', 'true');
  await expect(page.locator('h1')).toHaveText('This browser is exact');
  expect(errors).toEqual([]);
});

test('the sample day and the empty day of a booth are saved apart', async ({ page }) => {
  const legend = page.locator('.legend');
  await open(page, './');
  await expect(legend).toContainText('239 robots, in place of visitors');
  await open(page, './?booth');
  await expect(legend).not.toContainText('visitors');
  expect(await fastRaces(page, 0, 1)).toBe(1);
  // The race ends and is written to the disk a few milliseconds later.
  await expect.poll(async () => (await savedDay(page))?.races.length).toBe(1);
  await open(page, './');
  await expect(legend).toContainText('239 robots, in place of visitors');
  await expect(legend).not.toContainText('from today');
  await open(page, './?booth');
  await expect(legend).toContainText('1 player from today');
});
