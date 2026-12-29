import { expect, test, type Page } from '@playwright/test';
import { BEGINNER, TYPICAL } from '../src/robots/golfer.ts';
import { expectSamePlayback, FROM_DISK, listenForErrors, open, phase, savedDay } from './helpers.ts';
import { Hand } from './player.ts';

/** `MINUTES=60 npm run e2e -- all-day`: like at a booth, one visitor after the other, at normal speed, with the second screen open. */
const MINUTES = Number(process.env.MINUTES ?? 0);

const until = (page: Page, wanted: string) => expect.poll(() => phase(page), { timeout: 45_000 }).toBe(wanted);

test(`${MINUTES} minutes at normal speed, one visitor after the other`, { tag: '@everywhere' }, async ({ page, context }) => {
  test.skip(MINUTES === 0, 'Only when asked for: MINUTES=60 npm run e2e -- all-day');
  test.setTimeout((MINUTES + 8) * 60_000);
  const errors = listenForErrors(page);
  await open(page, FROM_DISK);
  const [board] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Second screen' }).click()]);
  const boardErrors = listenForErrors(board);
  await page.bringToFront();

  const hand = new Hand(page);
  const last = Date.now() + MINUTES * 60_000;
  let finished = 0;
  let left = 0;
  for (let visitor = 0; Date.now() < last; visitor++) {
    if ((await phase(page)) === 'title') await hand.start();
    else await expect.poll(() => phase(page), { timeout: 8000 }).toBe('race');
    // Every sixth visitor walks away in the middle of the race.
    const leaves = visitor % 6 === 4;
    await hand.play(500 + visitor, visitor % 3 === 0 ? BEGINNER : TYPICAL, (seen) => leaves && seen.ball.hole >= 2);
    if (leaves) {
      await until(page, 'title');
      left++;
      continue;
    }
    await until(page, 'end');
    finished++;
    // Some race again, some make room for the next one, and some just go.
    if (visitor % 3 === 0) await page.getByRole('button', { name: 'Race again' }).click();
    else if (visitor % 3 === 1) await page.getByRole('button', { name: 'Next player' }).click();
    else await until(page, 'title');
  }
  if ((await phase(page)) !== 'title') await until(page, 'title');

  const day = (await savedDay(page))!;
  expect(day.races).toHaveLength(finished);
  expect(day.left.reduce((sum, n) => sum + n, 0)).toBeGreaterThanOrEqual(left);
  for (const race of day.races) if (race.end > 0) expectSamePlayback(race);
  await expect(board.locator('.people')).toHaveText(`${finished} ${finished === 1 ? 'player' : 'players'} today`);
  console.log(`${finished} visitors finished and ${left} walked away`);
  expect([errors, boardErrors]).toEqual([[], []]);
});
