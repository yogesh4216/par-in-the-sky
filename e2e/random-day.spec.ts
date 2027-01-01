import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import recorded from '../src/robots/recorded-races.json' with { type: 'json' };
import { fastRaces, FROM_DISK, letTimeRunOut, listenForErrors, open } from './helpers.ts';

/** The day as somebody with pencil and paper would keep it. Nothing in this file asks the game for a number. */
interface Paper {
  sample: boolean;
  /** Everybody who played. `end` is 0 when the two minutes ran out. */
  players: { name: string; end: number }[];
  golden: { name: string; end: number } | null;
  walkedAway: number;
}

const ROBOTS = recorded.races.map(({ end }) => end);
const empty = (sample = false): Paper => ({ sample, players: [], golden: null, walkedAway: 0 });
const read = (ticks: number) => (ticks / 120).toFixed(1);
const apart = (one: number, other: number) => (read(one) === read(other) ? 'less than 0.1 s' : `${Math.abs(Number(read(one)) - Number(read(other))).toFixed(1)} s`);
const some = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const nth = (n: number) => `${n}${/1[123]$/.test(String(n)) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
const faster = (ends: readonly number[], mine: number) => 1 + ends.filter((end) => end < mine).length;

/** A day in which visitors and staff do things in any order. Returns every number on any screen that does not fit the paper. */
async function randomDay(page: Page, seed: number, steps: number): Promise<string[]> {
  let state = seed * 7919;
  const dice = (n: number) => (state = (state * 48271) % 2147483647) % n;
  const [board] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Second screen' }).click()]);
  await expect(page.locator('.game')).toHaveClass(/two-screens/);

  let paper = empty();
  let before = null as Paper | null;
  /** The name of the golden ball that the next race becomes. Nobody gets recorded after a guest who has left. */
  let recording = null as string | null;
  const wrong: string[] = [];
  let step = 'start';

  const finished = () => paper.players.filter(({ end }) => end > 0);
  const ends = () => finished().map(({ end }) => end);
  const robots = () => (paper.sample ? ROBOTS : ROBOTS.slice(0, Math.max(0, 60 - ends().length)));
  const listed = () => (paper.sample ? [...ends(), ...ROBOTS, ...(paper.golden ? [paper.golden.end] : [])] : ends());
  const byRobots = () => paper.sample || ends().length < 5;
  const par = () => [...(byRobots() ? ROBOTS : ends())].sort((a, b) => a - b)[Math.floor((byRobots() ? ROBOTS : ends()).length / 2)]!;
  const text = (from: Page, place: string) => from.locator(place).first().evaluate((element) => ((element as HTMLElement).innerText || element.textContent || '').replace(/\s+/g, ' ').trim());
  const says = (where: string, found: string, ...expected: string[]) => {
    for (const part of expected) if (!found.includes(part)) wrong.push(`Day ${seed}, ${step}. ${where} should say "${part}", but says "${found.slice(0, 300)}"`);
  };
  /** The second screen hears of everything by message, so it gets a second to show it. */
  const boardSays = async (place: string, expected: string, look = () => text(board, place)) => {
    for (let i = 0; i < 20 && !(await look()).includes(expected); i++) await board.waitForTimeout(50);
    says(`The second screen (${place})`, await look(), expected);
  };
  const begin = (day: Paper) => {
    // An empty day is not worth keeping.
    if (paper.players.length > 0) before = paper;
    [paper, recording] = [day, null];
  };
  const toTitle = () => page.evaluate(() => (window as any).parInTheSky.game.toTitle());
  const press = (name: string) => page.locator('.staff').getByRole('button', { name }).click();
  /** Opens the staff panel, reads it, does something in it and closes it. */
  const staff = async (act: () => Promise<void>) => {
    await toTitle();
    await page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('.side button')].find(({ textContent }) => textContent === 'Staff')!.click());
    await expect(page.locator('.staff')).toBeVisible();
    says('The staff panel', await text(page, '.staff'), `${some(paper.players.length, 'player')} today${paper.walkedAway ? `, ${paper.walkedAway} walked away in the middle` : ''}.`, ...(paper.golden ? [`${paper.golden.name}: ${read(paper.golden.end)} s.`] : []));
    await act();
    await page.evaluate(() => document.querySelector('dialog')!.close());
  };

  const things: Record<string, () => Promise<void>> = {
    'somebody finishes': async () => {
      const who = dice(ROBOTS.length);
      const end = ROBOTS[who]!;
      await fastRaces(page, who, 1);
      const card = await text(page, '.card');
      if (recording !== null) {
        [paper.golden, recording] = [{ name: recording, end }, null];
        return says('The card', card, 'The golden ball is ready', `${read(end)} s to beat`);
      }
      const rivals = [...robots(), ...ends(), ...(paper.golden ? [paper.golden.end] : [])];
      const bots = robots().length;
      const name = card.match(/Your ball is called ([\w ]+)\./)?.[1] ?? '?';
      paper.players.push({ name, end });
      says('The card', card, `You came ${nth(faster(rivals, end))} of ${rivals.length + 1} balls`, `${read(end)} s your time`, `Par is ${read(par())} s, ${byRobots() ? 'the middle time of the robots' : "today's middle time"}.`,
        read(end) === read(par()) ? 'Par!' : `${apart(end, par())} ${end < par() ? 'faster' : 'slower'} than par`);
      if (bots > 0) says('The card', card, bots === rivals.length ? 'The others are all robots.' : `${bots} of them ${bots === 1 ? 'is a robot' : 'are robots'}.`);
      if (bots > 0 && paper.players.length > 1) says('The card', card, `Among today's ${paper.players.length} players you are ${nth(faster(ends(), end))}.`);
      if (paper.golden) says('The card', card, end === paper.golden.end ? 'exactly the same time' : end < paper.golden.end ? `You beat ${paper.golden.name} by ${apart(end, paper.golden.end)}!` : `${paper.golden.name} was ${apart(end, paper.golden.end)} faster.`);
      says('The list beside the game', (await page.locator('.side .mine td').allTextContents()).join(' '), `${faster(listed(), end)} ${name} ${read(end)}`);
    },
    'two minutes run out': async () => {
      await letTimeRunOut(page);
      if (recording === null) paper.players.push({ name: '', end: 0 });
      recording = null;
      says('The card', await text(page, '.card'), "Time's up on hole 6", '0 holes done');
    },
    'somebody walks away': async () => {
      await page.evaluate(() => {
        const { game } = (window as any).parInTheSky;
        if (game.phase !== 'title') game.toTitle();
        game.start();
        for (let i = 0; i < 3000 && game.phase !== 'title'; i++) game.advance(1 / 60);
      });
      if (recording === null) paper.walkedAway++;
      recording = null;
    },
    'a golden ball gets recorded next': () => staff(async () => {
      if (recording) return;
      recording = `Guest ${dice(100)}`;
      await page.locator('.staff input[type=text]').fill(recording);
      await press('Record');
    }),
    'the golden ball does not get recorded': () => staff(async () => {
      if (!recording) return;
      await press('Do not record it');
      recording = null;
    }),
    'the golden ball goes': () => staff(async () => {
      if (!paper.golden) return;
      await press('Remove it');
      await press('Yes, remove it');
      paper.golden = null;
    }),
    'a new day': () => staff(async () => {
      await press('New day');
      const balls = ends().length;
      says('The question', await text(page, '.staff .ask:has(.danger)'), balls === 0 ? 'The course starts again.' : balls === 1 ? 'The ball of 1 player leaves the course.' : `The balls of ${balls} players leave the course.`);
      await press('Yes, start a new day');
      begin(empty());
    }),
    'the sample day': () => staff(async () => {
      if (paper.sample) return;
      await press('Sample day');
      await press('Yes, show the sample day');
      begin(empty(true));
    }),
    'back to the day before': () => staff(async () => {
      if (!before) return;
      await press(`Back to the day before (${some(before.players.length, 'player')})`);
      await press('Yes, go back');
      begin(structuredClone(before));
    }),
    'the day file, saved and loaded': () => staff(async () => {
      const [file] = await Promise.all([page.waitForEvent('download'), press('Save day file')]);
      await page.locator('.staff input[type=file]').setInputFiles({ name: 'a.day.json', mimeType: 'application/json', buffer: readFileSync(await file.path()) });
      begin(structuredClone(paper));
    }),
    'the power goes, and the page comes back': async () => {
      await page.reload();
      await page.waitForFunction(() => (window as any).parInTheSky?.game?.phase === 'title');
      recording = null;
    },
    'the second screen starts again': async () => {
      await board.reload();
      await board.waitForFunction(() => (window as any).parInTheSky?.board);
    },
    'the day film': async () => {
      await page.evaluate(() => {
        const { game } = (window as any).parInTheSky;
        game.playFilm();
        for (let i = 0; i < 9000 && document.querySelector<HTMLElement>('.card')!.hidden; i++) game.advance(1 / 60);
      });
      says('The card after the film', await text(page, '.card'), `${some(paper.players.length, 'player')}${robots().length ? ` and ${some(robots().length, 'robot')}` : ''}. Par was ${read(par())} s`);
    },
  };

  // Days begin in three ways: empty, with a golden ball, and as a sample day with a golden ball.
  const first = ['the sample day', 'a golden ball gets recorded next', 'somebody finishes'].slice([3, 1, 0][seed % 3]);
  // Most of what happens at a booth is that somebody finishes a race.
  const names = [...Object.keys(things), 'somebody finishes', 'somebody finishes', 'somebody finishes'];
  for (let i = 1; i <= steps; i++) {
    const thing = first.shift() ?? names[dice(names.length)]!;
    step = `step ${i}, ${thing}`;
    await things[thing]!();

    says('The line beside the game', await text(page, '.side .note'), paper.sample ? 'Sample day: 239 robots' : `${some(paper.players.length, 'player')} so far.${robots().length ? ` ${some(robots().length, 'robot')} fill the course` : ''}`);
    const best = listed().sort((a, b) => a - b).slice(0, 10).map(read);
    await boardSays('.people', paper.sample ? 'Sample day: 239 robots' : paper.players.length ? `${some(paper.players.length, 'player')} today` : 'Be the first today!');
    await boardSays('.par', `Par ${read(par())} s`);
    if (best.length > 0) await boardSays('.times', best.join(' '), async () => (await board.locator('.times tr td:last-child').allInnerTexts()).join(' '));
    const last = finished().at(-1);
    await boardSays('.last', last ? `[Last player: ${last.name}, ${nth(faster(listed(), last.end))} of ${paper.sample ? listed().length : paper.players.length}, ${read(last.end)} s]` : '[]', async () => `[${await text(board, '.last')}]`);

    await toTitle();
    const title = await text(page, '.card');
    says('The title', title, recording ? `The next race becomes the golden ball: ${recording}.` : 'Be the fastest!', ...(ends().length ? [`${some(ends().length, 'player')} from today`] : []), ...(paper.golden ? [paper.golden.name] : []));
    if (ends().length === 0 && title.includes('from today')) wrong.push(`Day ${seed}, ${step}. The title speaks of players from today, but nobody has finished.`);
  }
  return wrong;
}

// Other days: DAYS=4,5,6 npx playwright test e2e/random-day.spec.ts
for (const seed of (process.env.DAYS ?? '1,2,3,16').split(',').map(Number)) {
  test(`random day ${seed}: whatever visitors and staff do, every number on every screen fits a count by hand`, async ({ page }) => {
    const errors = listenForErrors(page);
    await open(page, FROM_DISK);
    expect(await randomDay(page, seed, 25)).toEqual([]);
    expect(errors).toEqual([]);
  });
}
