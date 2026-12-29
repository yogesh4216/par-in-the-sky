import { expect, test } from '@playwright/test';
import type { Day } from '../src/day/day.ts';
import { ROBOTS } from '../src/day/robots.ts';
import { COURSE_VERSION } from '../src/holes/index.ts';
import { FROM_DISK, open } from './helpers.ts';

/** A day with this many visitors, played by the recorded robots. */
const dayWith = (visitors: number): Day => ({
  began: 1, sample: false, golden: null, names: visitors, left: Array.from({ length: 9 }, () => 0),
  races: Array.from({ length: visitors }, (_, i) => {
    const { end, flicks } = ROBOTS[i % ROBOTS.length]!;
    return { name: `Ball ${i}`, at: i, end, flicks, course: COURSE_VERSION };
  }),
});

test('300 balls need less than 8 milliseconds of work in 95% of all pictures, in a race and in the day film', async ({ page }) => {
  await open(page, FROM_DISK);
  const [race, film] = await page.evaluate(async (day) => {
    const { game } = (window as any).parInTheSky;
    await game.changeDay(day);
    // The page draws by itself, too. Here every picture is made by hand, and the browser gets time to show it.
    game.draw = () => {};
    const { draw } = Object.getPrototypeOf(game);
    const measure = async (): Promise<{ balls: number; slow: number }> => {
      const times: number[] = [];
      for (let i = 0; i < 240; i++) {
        await new Promise(requestAnimationFrame);
        const began = performance.now();
        game.touched();
        // Four times normal speed, so that the balls get around.
        for (let j = 0; j < 4; j++) game.advance(1 / 60);
        draw.call(game, i / 60);
        times.push(performance.now() - began);
      }
      times.sort((a, b) => a - b);
      return { balls: game.race.runners.length, slow: times[Math.floor(times.length * 0.95)]! };
    };
    game.start();
    const race = await measure();
    game.playFilm();
    return [race, await measure()] as const;
  }, dayWith(300));
  console.log(`95% of the pictures need less than ${race.slow.toFixed(1)} ms in a race and ${film.slow.toFixed(1)} ms in the day film`);
  expect([race.balls, film.balls]).toEqual([300, 300]);
  expect(race.slow).toBeLessThan(8);
  expect(film.slow).toBeLessThan(8);
});
