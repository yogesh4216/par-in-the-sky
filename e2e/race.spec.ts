import { devices, expect, test } from '@playwright/test';
import { expectSamePlayback, fastRaces, FROM_DISK, listenForErrors, open, phase, savedDay } from './helpers.ts';
import { Hand } from './player.ts';

test('a whole race with a real mouse, from disk', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  await open(page, FROM_DISK);
  const hand = new Hand(page);
  await hand.start();
  const flicks = await hand.play(1);
  await expect(page.locator('.card h1')).toContainText('You came');
  expect(flicks).toBeGreaterThan(9);

  const day = (await savedDay(page))!;
  expect(day.sample).toBe(false);
  expect(day.races).toHaveLength(1);
  expectSamePlayback(day.races[0]!);
  await expect(page.locator('.card')).toContainText(`${(day.races[0]!.end / 120).toFixed(1)} s`);
  await expect(page.locator('.card')).toContainText(day.races[0]!.name);

  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Next player' }).click();
  await expect(page.locator('.lane')).toBeVisible();
  await expect(page.locator('.legend')).toContainText('1 player from today');
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  const { defaultBrowserType: _, ...phone } = devices['iPhone 13'];
  test.use(phone);

  test('a whole race with a finger, from the web', async ({ page }) => {
    const errors = listenForErrors(page);
    await open(page, './');
    await expect(page.locator('.side')).toBeHidden();
    const hand = new Hand(page);
    await hand.start();
    await hand.play(2);
    await expect(page.locator('.card h1')).toContainText('You came');
    const day = (await savedDay(page))!;
    expect(day.sample).toBe(true);
    expectSamePlayback(day.races[0]!);
    // The whole card fits, so nobody has to find out that it scrolls.
    expect(await page.locator('.card').evaluate((card) => card.scrollHeight - card.clientHeight)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});

test('an upright touch screen: the map and the list lie above the game, and everything fits', { tag: '@everywhere' }, async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 1920 });
  await open(page, './');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const [side, stage] = [(await page.locator('.side').boundingBox())!, (await page.locator('.stage').boundingBox())!];
  expect([side.x, side.y, side.width]).toEqual([0, 0, 1080]);
  expect([stage.x, stage.y, stage.width, stage.y + stage.height]).toEqual([0, side.height, 1080, 1920]);
  expect(await page.locator('.side').evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
  expect(await page.locator('.side .times tr').count()).toBeGreaterThanOrEqual(5);
  await expect(page.getByRole('button', { name: 'Staff' })).toBeInViewport({ ratio: 1 });
});

test('the numbers on the end card keep their distance on every phone', { tag: '@everywhere' }, async ({ page }) => {
  await open(page, './');
  // The slowest robot: a time over 100 seconds needs the most room.
  const slowest = await page.evaluate(() => {
    const { robots } = (window as any).parInTheSky;
    const lastFlick = (i: number): number => robots(i).at(-1)[1];
    return [...Array(239).keys()].reduce((a, b) => (lastFlick(b) > lastFlick(a) ? b : a));
  });
  expect(await fastRaces(page, slowest, 1)).toBe(1);
  await expect(page.locator('.numbers')).toContainText(/1\d\d\.\d s/);
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 740 });
    const gaps = await page.locator('.numbers').evaluate((row) => {
      const words = [...row.children].map((item) => {
        const range = document.createRange();
        range.selectNodeContents(item);
        return range.getBoundingClientRect();
      });
      return words.map((word, i) => Math.round((words[i + 1]?.left ?? row.getBoundingClientRect().right + 15) - word.right));
    });
    expect([width, gaps.every((gap) => gap >= 15), gaps]).toEqual([width, true, gaps]);
  }
});

test('a ball that is still rolling after two minutes is not in', async ({ page }) => {
  await open(page, FROM_DISK);
  await page.evaluate(() => {
    const { game } = (window as any).parInTheSky;
    game.start();
    let done = 0;
    while (game.phase !== 'end') {
      const { race, phase } = game;
      if (phase === 'race' && done === 0 && race.tick === 14_360) {
        race.press();
        done++;
      } else if (phase === 'race' && done === 1 && race.tick === 14_390) {
        race.flick(0, 0.7);
        done++;
      }
      game.touched();
      game.advance(1 / 240);
    }
  });
  // One second more, and this ball would have been a hole in one.
  await expect(page.locator('.card h1')).toHaveText("Time's up on hole 6");
  await expect(page.locator('.numbers')).toHaveText('5holes done0holes with one shot');
  await expect(page.locator('.tip')).toHaveText('You missed only once.');
});

test('goes back to the title by itself: 25 seconds without input in a race, 30 on the end card', { tag: '@everywhere' }, async ({ page }) => {
  await page.clock.install();
  await open(page, FROM_DISK);
  await page.keyboard.press('Enter');
  await page.clock.runFor(3000);
  expect(await phase(page)).toBe('race');
  await page.clock.runFor(23_000);
  expect(await phase(page)).toBe('race');
  await page.clock.runFor(4000);
  expect(await phase(page)).toBe('title');
  const day = (await savedDay(page))!;
  expect(day.races).toHaveLength(0);
  expect(day.left[0]).toBe(1);

  // A race that somebody keeps alive, but never finishes, stops after two minutes.
  await page.keyboard.press('Enter');
  for (let i = 0; i < 13; i++) {
    await page.clock.runFor(10_000);
    await page.mouse.move(300 + i, 300);
  }
  expect(await phase(page)).toBe('end');
  await expect(page.locator('.card h1')).toHaveText("Time's up on hole 6");
  await page.clock.runFor(26_000);
  expect(await phase(page)).toBe('end');
  await page.clock.runFor(5000);
  expect(await phase(page)).toBe('title');
  expect((await savedDay(page))!.races.map((race) => race.end)).toEqual([0]);
});
