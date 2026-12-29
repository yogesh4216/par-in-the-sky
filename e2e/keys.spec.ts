import { expect, test } from '@playwright/test';
import { expectSamePlayback, FROM_DISK, listenForErrors, open, phase, savedDay } from './helpers.ts';

test('two holes and more with the keyboard only', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  await open(page, FROM_DISK);
  await page.keyboard.press('Enter');
  await expect.poll(() => phase(page)).toBe('race');

  const state = () => page.evaluate(() => {
    const { race, stage } = (window as any).parInTheSky.game;
    const { me } = race;
    return { hole: me.hole, rests: me.mode === 'rolling' && me.vx === 0 && me.vy === 0 && !stage.sliding, x: me.x, y: me.y, shots: race.shots };
  });
  // Hole 1 is straight: only the space bar. Hole 2 has a corner: first turn the aim to the right, then shoot.
  const started = Date.now();
  let shots = 0;
  while ((await state()).hole < 2 && Date.now() - started < 34_000) {
    const now = await state();
    if (!now.rests) {
      await page.waitForTimeout(60);
      continue;
    }
    const corner = now.hole === 1 && now.x < 560;
    if (corner) {
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(650);
      await page.keyboard.up('ArrowRight');
    }
    await page.keyboard.down(' ');
    await page.waitForTimeout(now.hole === 0 ? 700 : 620);
    await page.keyboard.up(' ');
    shots++;
    await expect.poll(async () => (await state()).shots, { timeout: 2000 }).toBe(shots);
  }
  expect((await state()).hole).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('a race that starts with the keyboard can go on with the mouse, and its recording is right', async ({ page }) => {
  await open(page, FROM_DISK);
  await page.keyboard.press(' ');
  await expect.poll(() => phase(page)).toBe('race');
  await page.keyboard.down(' ');
  await page.waitForTimeout(400);
  await page.keyboard.up(' ');
  // Lets a recorded robot finish the race, so that keys and other flicks are in one recording.
  const done = await page.evaluate(() => {
    const { game, robots } = (window as any).parInTheSky;
    const course = robots(3);
    for (let i = 0; i < 40_000 && game.phase === 'race'; i++) {
      const { me } = game.race;
      if (me.mode === 'rolling' && !me.held && me.vx === 0 && me.vy === 0 && i % 60 === 0) {
        game.race.press();
        game.advance(1 / 60);
        const flick = course[i % course.length];
        game.race.flick(flick[2], flick[3]);
      }
      game.touched();
      game.advance(1 / 120);
    }
    return game.phase;
  });
  expect(done).toBe('end');
  const day = (await savedDay(page))!;
  expect(day.races).toHaveLength(1);
  if (day.races[0]!.end > 0) expectSamePlayback(day.races[0]!);
});
