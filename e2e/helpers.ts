import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { Day, SavedRace } from '../src/day/day.ts';
import { COURSE } from '../src/holes/index.ts';
import { playBack, unpack } from '../src/sim/record.ts';

/** The booth file, opened from disk like on the computer of a booth. */
export const FROM_DISK = pathToFileURL(join(import.meta.dirname, '../dist/index.html')).href;

/** Collects everything the page complains about. */
export function listenForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Firefox repairs a small mistake inside the font file Lilita One, and says so.
    if (message.text().includes('downloadable font: glyf')) return;
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  return errors;
}

/** The saved day as it lies in the browser's database, not as the page remembers it. */
export const savedDay = async (page: Page): Promise<Day | null> => {
  await page.waitForFunction(() => (window as any).parInTheSky?.store);
  return page.evaluate(() => (window as any).parInTheSky.store.load());
};

export const phase = (page: Page): Promise<string> => page.evaluate(() => (window as any).parInTheSky.game.phase);

export async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await page.waitForFunction(() => (window as any).parInTheSky?.game?.phase === 'title');
}

/** The staff panel opens the way the staff opens it: by holding S. */
export async function openStaff(page: Page): Promise<void> {
  await page.keyboard.down('s');
  await page.waitForTimeout(2300);
  await page.keyboard.up('s');
  await expect(page.locator('.staff')).toBeVisible();
}

/** Plays a stored race again, outside the browser, and expects the same last tick. */
export function expectSamePlayback(race: SavedRace): void {
  expect(playBack(unpack(race.flicks), COURSE).end).toBe(race.end);
}

/** Somebody starts a race, never swipes, and the two minutes run out. */
export const letTimeRunOut = (page: Page): Promise<void> => page.evaluate(() => {
  const { game } = (window as any).parInTheSky;
  if (game.phase !== 'title') game.toTitle();
  game.start();
  while (game.phase !== 'end') {
    game.touched();
    game.advance(1 / 60);
  }
});

/**
 * Runs whole races through the page as fast as the computer can, with the flicks of recorded robots:
 * title, countdown, race, end card, title. Everything but the hand on the ball is the real page.
 */
export const fastRaces = (page: Page, from: number, races: number): Promise<number> => page.evaluate(([from, races]) => {
  const { game, robots } = (window as any).parInTheSky;
  let played = 0;
  for (let i = from; i < from + races; i++) {
    const flicks = robots(i);
    if (game.phase !== 'title') game.toTitle();
    game.start();
    let next = 0;
    let pressed = false;
    for (let half = 0; half < 60_000 && game.phase !== 'end'; half++) {
      const { race, phase } = game;
      const flick = flicks[next];
      if (phase === 'race' && flick) {
        if (!pressed && race.tick === flick[0]) {
          race.press();
          pressed = true;
        } else if (pressed && race.tick === flick[1]) {
          race.flick(flick[2], flick[3]);
          pressed = false;
          next++;
        }
      }
      game.touched();
      game.advance(1 / 240);
      if (half % 240 === 0) game.draw(half / 240);
    }
    if (game.phase === 'end') played++;
    for (let i = 0; i < 40; i++) game.advance(1 / 60);
  }
  return played;
}, [from, races] as const);
