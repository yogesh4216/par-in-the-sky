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
  // Nobody touched the ball on the first five holes. They are over, but not done.
  await expect(page.locator('.numbers')).toHaveText('0holes done0holes with one shot');
  await expect(page.locator('.tip')).toHaveText('You missed only once.');
});

test('somebody who only taps the ball for two minutes is told to swipe', async ({ page }) => {
  await open(page, FROM_DISK);
  const box = (await page.locator('canvas.course').boundingBox())!;
  await page.evaluate(() => (window as any).parInTheSky.game.start());
  let taps = 0;
  while ((await phase(page)) !== 'end') {
    // Two seconds later. Where does the ball lie now?
    const ball: [number, number] | null = await page.evaluate(() => {
      const { game } = (window as any).parInTheSky;
      for (let i = 0; i < 120; i++) game.advance(1 / 60);
      return game.phase === 'race' && game.race.me.mode === 'rolling' && !game.stage.sliding ? game.stage.place(game.race.me) : null;
    });
    if (!ball) continue;
    await page.mouse.click(box.x + ball[0], box.y + ball[1]);
    taps++;
  }
  expect(taps).toBeGreaterThan(40);
  await expect(page.locator('.card h1')).toHaveText("Time's up on hole 6");
  await expect(page.locator('.numbers')).toHaveText('0holes done0holes with one shot');
  await expect(page.locator('.tip')).toHaveText('Tip: swipe your ball to the flag. A tap does not move it.');
  // A visitor without a finished race leaves no ball, so all robots stay. The note has to say that, too.
  await expect(page.locator('.side .note')).toHaveText('1 player so far. 60 robots fill the course, and every player who finishes replaces one.');
});

const SCREENS = [['a computer', 1280, 760], ['a phone, where the course goes up', 390, 844]] as const;

for (const [screen, width, height] of SCREENS) test(`on ${screen}, the name of the ball ahead is always above that ball, and never covers the ball of the visitor`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await open(page, FROM_DISK);
  const seen = await page.evaluate(() => {
    const { game } = (window as any).parInTheSky;
    game.start();
    while (game.phase !== 'race') game.advance(1 / 60);
    // Everybody waits on hole 3 from now on. The visitor has shot once and is behind one single ball.
    const { race, stage } = game;
    race.advance = () => {};
    race.shots = 1;
    stage.jumpTo(2);
    for (const { playback } of race.runners) playback.ball.hole = 0;
    const ahead = race.runners[0].playback.ball;
    // Writes down where the page paints the two balls and the box behind the name: left, top, right, bottom.
    type Box = readonly [number, number, number, number];
    const pen = CanvasRenderingContext2D.prototype as any;
    const { drawImage, roundRect } = pen;
    const look = (row: number, away: number, mine: number, height: number) => {
      Object.assign(ahead, { hole: 2, x: 420, y: row, mode: height > 0 ? 'air' : 'rolling', z: height });
      Object.assign(race.me, { hole: 2, x: 420 - away, y: 310, mode: mine > 0 ? 'air' : 'rolling', z: mine });
      const [aheadX] = stage.place(ahead);
      const [myX] = stage.place(race.me);
      const near = (left: number, width: number, x: number) => Math.abs(left + width / 2 - x) < 0.5;
      let ball: Box | null = null;
      let own: Box | null = null;
      let name: Box | null = null;
      pen.drawImage = function (...a: any[]) {
        const box: Box = [a[1], a[2], a[1] + a[3], a[2] + a[4]];
        if (a.length === 5 && near(a[1], a[3], aheadX)) ball = box;
        if (a.length === 5 && near(a[1], a[3], myX)) own = box;
        return drawImage.apply(this, a);
      };
      pen.roundRect = function (...a: any[]) {
        if (near(a[0], a[2], aheadX)) name = [a[0], a[1], a[0] + a[2], a[1] + a[3]];
        return roundRect.apply(this, a);
      };
      // The page looks for the ball ahead only in every fourth picture.
      for (let i = 0; i < 8; i++) {
        name = null;
        game.advance(1 / 60);
        game.draw(1);
      }
      Object.assign(pen, { drawImage, roundRect });
      return { row, away, mine, height, ball: ball as Box | null, own: own as Box | null, name: name as Box | null };
    };
    const heights = [0, 30, 60, 104];
    return [300, 325].flatMap((row) => [250, 90, 60, 30].flatMap((away) => heights.flatMap((mine) => heights.map((height) => look(row, away, mine, height)))));
  });
  for (const { row, away, mine, height, ball, own, name } of seen) {
    const when = `row ${row}, ${away} behind, own ball ${mine} high, ball ahead ${height} high`;
    expect([when, ball !== null, own !== null]).toEqual([when, true, true]);
    if (away === 250) expect([when, name !== null]).toEqual([when, true]);
    if (!name) continue;
    // The lower edge of the name is above the upper edge of its ball, and not far away.
    expect([when, name[3] < ball![1], name[3] > ball![1] - 20]).toEqual([when, true, true]);
    // The middle of the visitor's ball, half as wide as the whole picture of it, stays free.
    const [left, top, right, bottom] = own!;
    const [w, h] = [(right - left) / 4, (bottom - top) / 4];
    const covered = name[0] < right - w && name[2] > left + w && name[1] < bottom - h && name[3] > top + h;
    expect([when, covered]).toEqual([when, false]);
  }
});

for (const [screen, width, height] of SCREENS) test(`on ${screen}, the light behind a jumping ball ends in the ball, and a name at the edge can be read`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await open(page, FROM_DISK);
  const { light, ball, names } = await page.evaluate(() => {
    const { game } = (window as any).parInTheSky;
    game.start();
    while (game.phase !== 'race') game.advance(1 / 60);
    const { race, stage } = game;
    race.advance = () => {};
    race.shots = 1;
    stage.jumpTo(2);
    for (const { playback } of race.runners) playback.ball.hole = 0;
    const pen = CanvasRenderingContext2D.prototype as any;
    const { drawImage, lineTo, roundRect } = pen;

    let light: number[] = [];
    let ball: number[] = [];
    for (let i = 0; i < 10; i++) stage.trace(Object.assign(race.me, { hole: 2, mode: 'air', x: 420 + i * 8, y: 310, z: 60 + i * 4 }));
    const [myX] = stage.place(race.me);
    pen.lineTo = function (...a: number[]) {
      if (String(this.strokeStyle).startsWith('rgba(255, 238, 160')) light = a;
      return lineTo.apply(this, a);
    };
    pen.drawImage = function (...a: any[]) {
      if (a.length === 5 && Math.abs(a[1] + a[3] / 2 - myX) < 0.5) ball = [a[1] + a[3] / 2, a[2] + a[4] / 2];
      return drawImage.apply(this, a);
    };
    game.draw(1);
    Object.assign(pen, { drawImage, lineTo });

    // One ball at each side of the land, and one behind the cup.
    Object.assign(race.me, { x: 0, y: 600, mode: 'rolling', z: 0 });
    const names = [[420, 60], [420, 570], [980, 310]].map(([x, y]) => {
      Object.assign(race.runners[0].playback.ball, { hole: 2, x, y, mode: 'rolling', z: 0 });
      let name: string | null = null;
      pen.roundRect = function (...a: any[]) {
        if (this.canvas === stage.canvas && a[4] === 6) name = a[0] >= 0 && a[0] + a[2] <= stage.width ? 'inside' : 'cut off';
        return roundRect.apply(this, a);
      };
      // The page looks for the ball ahead only in every fourth picture.
      for (let i = 0; i < 8; i++) {
        game.advance(1 / 60);
        game.draw(1);
      }
      Object.assign(pen, { roundRect });
      return name;
    });
    return { light, ball, names };
  });
  expect(Math.hypot(light[0]! - ball[0]!, light[1]! - ball[1]!)).toBeLessThan(1);
  expect(names).toEqual(['inside', 'inside', 'inside']);
});

for (const [screen, width, height] of SCREENS) test(`on ${screen}, the light shows the last 0.4 seconds of the ball, and nothing from before a fall`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await open(page, FROM_DISK);
  const seen = await page.evaluate(() => {
    const { game, robots } = (window as any).parInTheSky;
    const { stage } = game;
    const pen = CanvasRenderingContext2D.prototype as any;
    const { moveTo, lineTo } = pen;
    // Both ends of every line of the light in one picture, the oldest one first.
    let light: number[][] = [];
    let from: number[] = [];
    pen.moveTo = function (...a: number[]) {
      from = a;
      return moveTo.apply(this, a);
    };
    pen.lineTo = function (...a: number[]) {
      if (String(this.strokeStyle).startsWith('rgba(255, 238, 160')) light.push(from, a);
      return lineTo.apply(this, a);
    };

    // A robot that often falls plays a whole race. `way` has the place of its ball at every tick since it came to the hole, or back from a fall.
    const flicks = robots(3);
    let way: { x: number; y: number; z: number }[] = [];
    // Ticks since a hand has held the ball.
    let free = 0;
    let [next, pressed, before, hole, tick] = [0, false, 'rolling', 0, 0];
    let [last, right] = ['the start', true];
    let [falls, rolling] = [0, 0];
    const wrong: string[] = [];
    game.start();
    for (let half = 0; half < 60_000 && game.phase !== 'end'; half++) {
      const { race } = game;
      const flick = flicks[next];
      if (game.phase === 'race' && flick) {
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
      const { me } = game.race;
      if (!me) break;
      const back = before === 'falling' && me.mode === 'rolling';
      if (back) falls++;
      if (back || me.hole !== hole) [way, free, last, right] = [[], 0, back ? 'a fall' : 'a new hole', true];
      [before, hole] = [me.mode, me.hole];
      if (game.race.tick !== tick) {
        tick = game.race.tick;
        way.push({ x: me.x, y: me.y, z: me.z });
        free = me.held ? 0 : free + 1;
      }
      if (half % 4 > 0) continue;

      // Somebody turns the phone, or makes the window smaller, also while the ball rolls.
      if (half % 1000 === 0) {
        const less = (half / 1000) % 2 === 0 ? 0 : 90;
        stage.resize(innerWidth - less, innerHeight - less, { left: 4, top: 86, width: innerWidth - less - 8, height: innerHeight - less - 100 });
        [last, right] = ['a new size of the picture', true];
      }
      light = [];
      game.draw(half / 240);
      const places = way.map(({ x, y, z }) => [stage.frame.x(x, y), stage.frame.y(x, y) - z * 0.62 * stage.frame.scale]);
      const away = ([x, y]: number[], places: number[][]) => Math.round(Math.min(...places.map(([px, py]) => Math.hypot(x! - px!, y! - py!))));
      const aside = Math.max(0, ...light.map((end) => away(end, places)));
      // A ball that has rolled for half a second has a light that begins where the ball was 0.4 seconds ago, give or take 2 ticks.
      const old = free > 60 && (me.mode === 'rolling' || me.mode === 'air') ? places.slice(-49, -44) : [];
      const late = old.length > 0 ? away(light[0] ?? [0, 0], old) : 0;
      if (old.length > 0 && away(old[0]!, places.slice(-1)) > 20) rolling++;
      // One line for each moment, not for each picture.
      const answer = aside > 1 ? `the light is ${aside} pixels away from the way of the ball` : late > 1 ? `the light begins ${late} pixels away from where the ball was 0.4 seconds ago` : '';
      if (right && answer) wrong.push(`hole ${hole + 1}, tick ${tick}, after ${last}: ${answer}`);
      right = !answer;
    }
    return { falls, rolling, wrong };
  });
  expect(seen.wrong).toEqual([]);
  expect(seen.falls).toBeGreaterThan(5);
  expect(seen.rolling).toBeGreaterThan(200);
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
