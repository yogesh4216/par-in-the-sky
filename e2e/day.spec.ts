import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, test, type Page } from '@playwright/test';
import { expectSamePlayback, fastRaces, FROM_DISK, letTimeRunOut, listenForErrors, open, savedDay } from './helpers.ts';

/** The staff panel opens the way the staff opens it: by holding S. */
async function openStaff(page: Page): Promise<void> {
  await page.keyboard.down('s');
  await page.waitForTimeout(2300);
  await page.keyboard.up('s');
  await expect(page.locator('.staff')).toBeVisible();
}

test('every finished race is stored, and a reload in the middle of a race loses only that race', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  await open(page, FROM_DISK);
  expect(await fastRaces(page, 0, 3)).toBe(3);
  await page.evaluate(() => (window as any).parInTheSky.game.start());
  await page.waitForTimeout(2500);
  await page.reload();
  await page.waitForFunction(() => (window as any).parInTheSky?.game?.phase === 'title');
  const day = (await savedDay(page))!;
  expect(day.races).toHaveLength(3);
  for (const race of day.races) expectSamePlayback(race);
  expect(new Set(day.races.map((race) => race.name)).size).toBe(3);
  await expect(page.locator('.legend')).toContainText('3 players from today');
  expect(errors).toEqual([]);
});

test('a killed browser loses nothing that was finished', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'par-'));
  try {
    const first = await chromium.launchPersistentContext(folder);
    const page = await first.newPage();
    await open(page, FROM_DISK);
    expect(await fastRaces(page, 10, 4)).toBe(4);
    await expect.poll(async () => (await savedDay(page))!.races.length).toBe(4);
    await page.evaluate(() => (window as any).parInTheSky.game.start());
    // No goodbye, no closing of files: like a power cut. The brackets keep pkill from finding itself.
    execSync(`pkill -9 -f -- '[-]-user-data-dir=${folder}'`);
    await first.close().catch(() => {});

    const second = await chromium.launchPersistentContext(folder);
    const again = await second.newPage();
    await open(again, FROM_DISK);
    const day = (await savedDay(again))!;
    expect(day.races).toHaveLength(4);
    for (const race of day.races) expectSamePlayback(race);
    await second.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('a new day asks first, keeps the old one, and a day file brings the same day back', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  await open(page, FROM_DISK);
  await fastRaces(page, 20, 2);
  await page.evaluate(() => (window as any).parInTheSky.game.toTitle());
  const before = (await savedDay(page))!;

  await openStaff(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save day file' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^par-in-the-sky-\d{4}-\d\d-\d\d\.day\.json$/);
  const file = await download.path();
  expect(readFileSync(file, 'utf8')).toContain('"game":"par-in-the-sky"');

  await page.getByRole('button', { name: 'New day' }).click();
  await expect(page.locator('.staff')).toContainText('Really? The balls of 2 players leave the course.');
  expect((await savedDay(page))!.races).toHaveLength(2);
  await page.getByRole('button', { name: 'No' }).click();
  expect((await savedDay(page))!.races).toHaveLength(2);
  await page.getByRole('button', { name: 'New day' }).click();
  await page.getByRole('button', { name: 'Yes, start a new day' }).click();
  await expect(page.locator('.staff')).toBeHidden();
  await expect.poll(async () => (await savedDay(page))!.races.length).toBe(0);

  await openStaff(page);
  await page.getByRole('button', { name: 'Back to the day before (2 players)' }).click();
  await page.getByRole('button', { name: 'Yes, go back' }).click();
  await expect.poll(async () => (await savedDay(page))!.races.length).toBe(2);

  await openStaff(page);
  await page.getByRole('button', { name: 'New day' }).click();
  await page.getByRole('button', { name: 'Yes, start a new day' }).click();
  await expect.poll(async () => (await savedDay(page))!.races.length).toBe(0);
  await openStaff(page);
  await page.locator('.staff input[type=file]').setInputFiles(file);
  await expect.poll(async () => savedDay(page)).toEqual(before);

  await page.locator('.staff input[type=file]').setInputFiles({ name: 'holiday.json', mimeType: 'application/json', buffer: Buffer.from('{"photos":[]}') });
  await expect(page.locator('.staff .trouble')).toHaveText('This is not a day file.');
  expect(await savedDay(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('before a new day, the panel counts the balls on the course: only players who finished have one', async ({ page }) => {
  await open(page, FROM_DISK);
  const ask = async () => {
    await page.evaluate(() => (window as any).parInTheSky.game.toTitle());
    await openStaff(page);
    await page.getByRole('button', { name: 'New day' }).click();
    const question = await page.locator('.staff .ask p').textContent();
    await page.getByRole('button', { name: 'Close' }).click();
    return question;
  };
  await letTimeRunOut(page);
  expect(await ask()).toBe('Really? The course starts again.');
  await fastRaces(page, 0, 1);
  expect(await ask()).toBe('Really? The ball of 1 player leaves the course.');
  await fastRaces(page, 1, 2);
  expect(await ask()).toBe('Really? The balls of 3 players leave the course.');
  expect((await savedDay(page))!.races).toHaveLength(4);
});

test('the golden ball: recorded by the staff, raced by everybody, and the card says who won', async ({ page }) => {
  await open(page, FROM_DISK);
  await openStaff(page);
  const name = page.getByLabel('Name on the golden ball');
  await name.fill('Team');
  // The panel is painted again while somebody types, for example because the second screen has just come up.
  const old = await name.elementHandle();
  await page.evaluate(() => (window as any).parInTheSky.game.changed());
  await page.waitForFunction((input) => !input!.isConnected, old);
  await page.keyboard.type(' Captain');
  await page.getByRole('button', { name: 'Record it' }).click();
  await expect(page.locator('.goal')).toContainText('Team Captain');
  // Robot 3 is fast, robot 1 is slower.
  const ends = await page.evaluate(() => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, (window as any).parInTheSky.robots(n).at(-1)[1]] as const));
  const [fast, , slow] = [...ends].sort((a, b) => a[1] - b[1]).filter((_, i) => i === 0 || i === 4 || i === 9).map(([n]) => n) as [number, number, number];
  const middle = [...ends].sort((a, b) => a[1] - b[1])[4]![0];
  await fastRaces(page, middle, 1);
  await expect(page.locator('.card h1')).toHaveText('The golden ball is ready');
  let day = (await savedDay(page))!;
  expect(day.races).toHaveLength(0);
  expect(day.golden!.name).toBe('Team Captain');

  await fastRaces(page, fast, 1);
  await expect(page.locator('.golden')).toContainText('You beat Team Captain by');
  await fastRaces(page, slow, 1);
  await expect(page.locator('.golden')).toContainText('Team Captain was');
  await fastRaces(page, middle, 1);
  await expect(page.locator('.golden')).toHaveText('You and Team Captain needed exactly the same time!');
  day = (await savedDay(page))!;
  expect(day.races).toHaveLength(3);
});

test('whoever is right in the middle of the day has made par', async ({ page }) => {
  await open(page, FROM_DISK);
  const byTime = await page.evaluate(() => [0, 1, 2, 3, 4].sort((a, b) => (window as any).parInTheSky.robots(a).at(-1)[1] - (window as any).parInTheSky.robots(b).at(-1)[1]));
  const [first, second, middle, fourth, fifth] = byTime as [number, number, number, number, number];
  for (const robot of [fourth, first, fifth, second]) await fastRaces(page, robot, 1);
  await expect(page.locator('.card')).toContainText('the middle time of the robots');
  await fastRaces(page, middle, 1);
  await expect(page.locator('.numbers')).toContainText('Par!right in the middle');
  await expect(page.locator('.card')).toContainText("today's middle time");
});

test('the numbers on the end card add up: your time, par, and the time between them', async ({ page }) => {
  await open(page, FROM_DISK);
  // Four races against the par of the robots, then two against the middle time of the day.
  for (const robot of [40, 3, 17, 52, 9, 33]) {
    await fastRaces(page, robot, 1);
    const [mine, apart] = (await page.locator('.numbers b').allTextContents()).map((text) => Number.parseFloat(text)) as [number, number];
    const par = Number.parseFloat((await page.locator('.card').getByText('Par is').textContent())!.slice('Par is '.length));
    expect([robot, mine, par, apart.toFixed(1)]).toEqual([robot, mine, par, Math.abs(mine - par).toFixed(1)]);
  }
});

test('the card, the list and the saved day agree on every place, also when two times are equal', async ({ page }) => {
  await open(page, FROM_DISK);
  // After 60 players no robot is left. The four after them play races that were there before, so their times are there twice.
  await fastRaces(page, 0, 60);
  for (const robot of [7, 23, 41, 58]) {
    await fastRaces(page, robot, 1);
    const ends = (await savedDay(page))!.races.map((race) => race.end);
    const place = 1 + ends.filter((end) => end < ends.at(-1)!).length;
    expect(ends.filter((end) => end === ends.at(-1))).toHaveLength(2);
    await expect(page.locator('.card h1')).toHaveText(new RegExp(`^You came ${place}\\D+ of ${ends.length} balls$`));
    await expect(page.locator('.side .mine td').first()).toHaveText(String(place));
  }
});

test('the day film plays all balls and ends with the list', async ({ page }) => {
  await open(page, FROM_DISK);
  await fastRaces(page, 30, 2);
  await page.evaluate(() => {
    const { game } = (window as any).parInTheSky;
    game.playFilm();
    for (let i = 0; i < 8000 && document.querySelector<HTMLElement>('.card')!.hidden; i++) game.advance(1 / 60);
    game.draw(1);
  });
  await expect(page.locator('.card h1')).toHaveText('That was today');
  await expect(page.locator('.goal')).toHaveText(/^2 players and 58 robots\. Par was \d\d\.\d s, the middle time of the robots\.$/);
  await expect(page.locator('.card .times tr')).toHaveCount(2);
});

test('sound off stays off after a reload', { tag: '@everywhere' }, async ({ page }) => {
  await open(page, FROM_DISK);
  await page.getByRole('button', { name: 'Sound: on' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sound: off' })).toBeVisible();
});
