import { expect, test, type Page } from '@playwright/test';
import { PRO } from '../src/robots/golfer.ts';
import { fastRaces, FROM_DISK, letTimeRunOut, listenForErrors, open, phase } from './helpers.ts';
import { Hand } from './player.ts';

const boardBall = (board: Page) => board.evaluate(() => {
  const { race } = (window as any).parInTheSky.board;
  return race.me && { tick: race.tick, end: race.me.end, hole: race.me.hole, runners: race.runners.length, acts: race.acts.length };
});

for (const [name, address] of [['two windows of a file on disk', FROM_DISK], ['two windows of the web page', './']] as const) {
  test(`${name}: the second screen shows a race live, without any network`, { tag: '@everywhere' }, async ({ page, context, browserName }) => {
    test.slow();
    const errors = listenForErrors(page);
    await open(page, address);
    const [board] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Second screen' }).click()]);
    const boardErrors = listenForErrors(board);
    await board.setViewportSize({ width: 1920, height: 1080 });
    await context.setOffline(true);
    // With the second screen open, the player's window shows only the course.
    await expect(page.locator('.side')).toBeHidden();
    await page.bringToFront();

    const hand = new Hand(page);
    await hand.start();
    // A good hand: with two large windows GitHub's Mac is slow, and the game stops a race after two minutes.
    await hand.play(address === FROM_DISK ? 5 : 6, PRO, (seen) => seen.ball.hole >= 2);
    const [game, seen] = await Promise.all([page.evaluate(() => (window as any).parInTheSky.game.race.tick as number), boardBall(board)]);
    expect(seen!.hole).toBeGreaterThanOrEqual(1);
    expect(game - seen!.tick).toBeLessThan(180);
    const nowName = await board.locator('.now b').textContent();
    expect(nowName).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    await expect(board.locator('.tag')).toHaveText(nowName!);

    // Close the board in the middle of the race and open it again: it catches up. Only the web page needs the network for that,
    // but the test version of WebKit cannot open files either while it is offline.
    if (address !== FROM_DISK || browserName === 'webkit') await context.setOffline(false);
    await board.reload();
    await context.setOffline(true);
    await expect.poll(async () => (await boardBall(board))?.hole ?? -1).toBeGreaterThanOrEqual(2);

    await hand.play(7, PRO);
    // From the day, not from the page: when all balls have finished, the page already shows the next ones.
    const end = await page.evaluate(() => (window as any).parInTheSky.game.book.day.races.at(-1).end as number);
    expect(end).toBeGreaterThan(0);
    await expect.poll(async () => (await boardBall(board))?.end).toBe(end);
    await expect(board.locator('.last')).toContainText(nowName!);
    expect([errors, boardErrors]).toEqual([[], []]);
  });
}

test('somebody whose time runs out counts as a player, too, and all screens say the same number', async ({ page, context }) => {
  await open(page, FROM_DISK);
  const [board] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Second screen' }).click()]);
  await letTimeRunOut(page);
  await expect(page.locator('.card h1')).toHaveText("Time's up on hole 6");
  await fastRaces(page, 0, 1);
  await expect(page.locator('.side .note')).toContainText('2 players so far.');
  await expect(board.locator('.people')).toHaveText('2 players today');
  await expect(page.locator('.card')).toContainText("Among today's 2 players you are 1st.");
  await expect(board.locator('.last')).toContainText(', 1st of 2, ');
});

test('the second screen gives the last player the place that the list shows', async ({ page, context }) => {
  await open(page, FROM_DISK);
  const [board] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Second screen' }).click()]);
  // Three visitors, and the last one is the slowest. On the course there are 57 robots, too, but the list counts people only.
  const bySpeed = await page.evaluate(() => [0, 1, 2].sort((a, b) => (window as any).parInTheSky.robots(a).at(-1)[1] - (window as any).parInTheSky.robots(b).at(-1)[1]));
  for (const [i, robot] of bySpeed.entries()) {
    await fastRaces(page, robot, 1);
    const name = await page.locator('.card strong').textContent();
    await expect(board.locator('.last')).toHaveText(new RegExp(`^Last player: ${name}, ${['1st', '2nd', '3rd'][i]} of ${i + 1}, \\d+\\.\\d s$`));
    await expect(board.locator('.times tr', { hasText: name! }).locator('td').first()).toHaveText(String(i + 1));
  }
});

test('when the course starts again without the player, the second screen invites the next one', async ({ page, context }) => {
  await open(page, FROM_DISK);
  const [board] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Second screen' }).click()]);
  // Before the second screen is ready, it would not hear of the race.
  await expect(board.locator('.people')).toHaveText('Be the first today!');
  // A slow visitor: the last ball of the course comes in while the end card is still there.
  await fastRaces(page, 126, 1);
  const name = (await page.locator('.card strong').textContent())!;
  await expect(board.locator('.now')).toContainText(name);
  await expect(board.locator('.now .clock')).toHaveText('85.6 s');
  await expect(board.locator('.invite')).toBeHidden();
  const bottom = await board.evaluate(() => {
    const { board } = (window as any).parInTheSky;
    for (let i = 0; i < 7200 && board.race.me; i++) board.advance(1 / 60, performance.now());
    return [board.race.me, ...['.now', '.invite'].map((place) => (document.querySelector(place) as HTMLElement).hidden)];
  });
  expect(await phase(page)).toBe('end');
  expect(bottom).toEqual([null, true, false]);
  await expect(board.locator('.last')).toHaveText(`Last player: ${name}, 1st of 1, 85.6 s`);
});

for (const [name, width, height] of [['lying', 1920, 1080], ['upright', 1080, 1920]] as const) {
  test(`on ${name} Full HD monitors, nothing on the second screen is smaller than 28 pixels, and the holes are large`, { tag: '@everywhere' }, async ({ page, context }) => {
    await open(page, FROM_DISK);
    const [board] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Second screen' }).click()]);
    await board.setViewportSize({ width, height });
    await expect(board.locator('.people')).toHaveText('Be the first today!');
    await board.evaluate(() => document.fonts.ready.then(() => undefined));
    const map = await board.locator('.map').boundingBox();
    await fastRaces(page, 40, 12);
    await expect(board.locator('.people')).toHaveText('12 players today');
    await expect(board.locator('.times tr')).toHaveCount(10);
    await page.evaluate(() => (window as any).parInTheSky.game.start());
    await expect(board.locator('.now')).toBeVisible();
    const small = await board.evaluate(() => {
      const found: string[] = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const element = walk.currentNode.parentElement!;
        if (!walk.currentNode.textContent!.trim() || element.closest('script, noscript, [hidden]')) continue;
        if (parseFloat(getComputedStyle(element).fontSize) < 28) found.push(walk.currentNode.textContent!);
      }
      return found;
    });
    expect(small).toEqual([]);
    expect(await board.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
    const aside = await board.locator('aside').evaluate((element) => element.scrollHeight - element.clientHeight);
    expect(aside).toBeLessThanOrEqual(0);
    // The longest hole is 1130 units long, so it covers at least 340 pixels.
    expect(await board.evaluate(() => (window as any).parInTheSky.board.scale)).toBeGreaterThan(0.3);
    // Nothing that happens during the day moves the course.
    expect(await board.locator('.map').boundingBox()).toEqual(map);
  });
}
