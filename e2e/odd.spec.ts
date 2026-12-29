import { expect, test, type Page } from '@playwright/test';
import { FROM_DISK, listenForErrors, open, phase } from './helpers.ts';
import { Hand } from './player.ts';

/** Starts a race and returns where the ball lies on the screen. */
async function atTee(page: Page): Promise<{ hand: Hand; x: number; y: number }> {
  await open(page, FROM_DISK);
  const hand = new Hand(page);
  await hand.start();
  const [x, y] = await page.evaluate(() => {
    const { game } = (window as any).parInTheSky;
    const box = game.stage.canvas.getBoundingClientRect();
    const [x, y] = game.stage.place(game.race.me);
    return [x + box.left, y + box.top];
  }) as [number, number];
  return { hand, x, y };
}
const shots = (page: Page) => page.evaluate(() => (window as any).parInTheSky.game.race.shots as number);
const held = (page: Page) => page.evaluate(() => (window as any).parInTheSky.game.race.me.held as boolean);

test('nothing is shot by a press, a slow drag, a press beside the ball, a double click or a resized window', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  const { x, y } = await atTee(page);

  await page.mouse.click(x, y);
  await page.waitForTimeout(1800);
  expect([await shots(page), await held(page)]).toEqual([0, false]);

  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 40; i++) {
    await page.mouse.move(x + i * 2, y);
    await page.waitForTimeout(30);
  }
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect([await shots(page), await held(page)]).toEqual([0, false]);

  await page.mouse.move(x + 140, y);
  await page.mouse.down();
  await page.mouse.move(x + 300, y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect(await shots(page)).toBe(0);

  await page.mouse.dblclick(x, y);
  await page.waitForTimeout(1800);
  expect([await shots(page), await held(page)]).toEqual([0, false]);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(50);
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.waitForTimeout(200);
  await page.mouse.move(x + 200, y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect([await shots(page), await held(page)]).toEqual([0, false]);
  expect(errors).toEqual([]);
});

test('one shot each: a flick that leaves the window, a click and then a move, two flicks one after the other', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  const { hand, x, y } = await atTee(page);

  // Backwards out of the window: the ball falls and comes back to the same place.
  await hand.flick(x, y, -1, 0, 2.5, 60);
  await page.waitForTimeout(100);
  expect(await shots(page)).toBe(1);
  await page.waitForFunction(() => {
    const { me } = (window as any).parInTheSky.game.race;
    return me.mode === 'rolling' && me.vx === 0 && me.vy === 0;
  });

  // Trackpads: click the ball, then move without holding.
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
  for (let i = 1; i <= 10; i++) await page.mouse.move(x - i * 14, y);
  await page.waitForTimeout(100);
  expect(await shots(page)).toBe(2);
  await page.waitForFunction(() => {
    const { me } = (window as any).parInTheSky.game.race;
    return me.mode === 'rolling' && me.vx === 0 && me.vy === 0;
  });

  await hand.flick(x, y, -1, 0, 2.5, 60, 20);
  await hand.flick(x, y, -1, 0, 2.5, 60, 20);
  await page.waitForTimeout(100);
  expect(await shots(page)).toBe(3);
  expect(errors).toEqual([]);
});

test('the start needs a swipe to the flag: a press, a slow drag and a swipe the other way start nothing', { tag: '@everywhere' }, async ({ page }) => {
  const errors = listenForErrors(page);
  await open(page, FROM_DISK);
  const box = (await page.locator('.lane').boundingBox())!;
  const [x, y] = [box.x + 50, box.y + 46];
  const swipe = async (way: 1 | -1, steps: number, pause: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(x + (way * i * 60) / steps, y);
      await page.waitForTimeout(pause);
    }
    await page.mouse.up();
    await page.waitForTimeout(600);
  };

  await page.mouse.click(x, y);
  await page.waitForTimeout(2000);
  expect(await phase(page)).toBe('title');
  await swipe(1, 30, 40);
  expect(await phase(page)).toBe('title');
  await swipe(-1, 4, 10);
  expect(await phase(page)).toBe('title');
  await swipe(1, 4, 10);
  expect(await phase(page)).toBe('count');
  expect(errors).toEqual([]);
});

test('dragging never selects text, and a right click opens nothing', { tag: '@everywhere' }, async ({ page }) => {
  const { x, y } = await atTee(page);
  await page.evaluate(() => {
    (window as any).menus = 0;
    window.addEventListener('contextmenu', (event) => { if (!event.defaultPrevented) (window as any).menus++; });
  });
  await page.mouse.move(x, y - 200);
  await page.mouse.down();
  await page.mouse.move(x + 500, y + 100, { steps: 12 });
  await page.mouse.up();
  await page.mouse.click(x, y, { button: 'right' });
  expect(await page.evaluate(() => [String(getSelection()), (window as any).menus])).toEqual(['', 0]);
  expect(await shots(page)).toBe(0);
});
