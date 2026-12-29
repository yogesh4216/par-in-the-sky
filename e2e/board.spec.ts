import { expect, test, type Page } from '@playwright/test';
import { fastRaces, FROM_DISK, listenForErrors, open } from './helpers.ts';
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
    await hand.play(address === FROM_DISK ? 5 : 6, undefined, (seen) => seen.ball.hole >= 2);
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

    await hand.play(7);
    const end = await page.evaluate(() => (window as any).parInTheSky.game.race.me.end as number);
    expect(end).toBeGreaterThan(0);
    await expect.poll(async () => (await boardBall(board))?.end).toBe(end);
    await expect(board.locator('.last')).toContainText(nowName!);
    expect([errors, boardErrors]).toEqual([[], []]);
  });
}

test('nothing on the second screen is smaller than 28 pixels on a 1920 × 1080 screen', async ({ page, context }) => {
  await open(page, FROM_DISK);
  await fastRaces(page, 40, 12);
  const [board] = await Promise.all([context.waitForEvent('page'), page.evaluate(() => {
    const link = document.querySelectorAll<HTMLButtonElement>('.side button')[0]!;
    link.click();
  })]);
  await board.setViewportSize({ width: 1920, height: 1080 });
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
});
