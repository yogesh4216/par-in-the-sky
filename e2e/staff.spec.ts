import { expect, test, type Page } from '@playwright/test';
import { fastRaces, FROM_DISK, letTimeRunOut, open, openStaff, savedDay } from './helpers.ts';

const panel = (page: Page) => page.locator('.staff');
const press = (page: Page, name: string) => panel(page).getByRole('button', { name }).click();
const TWO_WINDOWS = 'The game is open in two windows. Close one of them.';

test('the two sound buttons, beside the game and in the staff panel, always say the same', async ({ page }) => {
  await open(page, FROM_DISK);
  const beside = page.locator('.side').getByRole('button', { name: 'Sound' });
  const inside = panel(page).getByRole('button', { name: 'Sound' });
  await openStaff(page);
  await inside.click();
  await expect(inside).toHaveText('Sound: off');
  await expect(beside).toHaveText('Sound: off');
  await press(page, 'Close');
  await beside.click();
  await expect(beside).toHaveText('Sound: on');
  await openStaff(page);
  await expect(inside).toHaveText('Sound: on');
});

test('the warning about a second open game goes when that game is closed', { tag: '@everywhere' }, async ({ page, context }) => {
  await open(page, './');
  const other = await context.newPage();
  await open(other, './');
  await page.bringToFront();
  await openStaff(page);
  await expect(panel(page)).toContainText(TWO_WINDOWS);
  await other.goto('about:blank');
  await expect(panel(page)).not.toContainText(TWO_WINDOWS);
});

test('the sample day and the booth day are two games, so they do not warn each other', async ({ page, context }) => {
  await open(page, './');
  await open(await context.newPage(), './?booth');
  await page.bringToFront();
  await openStaff(page);
  await expect(panel(page)).toContainText('Sample day.');
  await expect(panel(page)).not.toContainText(TWO_WINDOWS);
});

test('what went wrong with a press in the staff panel stands in the panel, until the panel closes', async ({ page }) => {
  await open(page, FROM_DISK);
  await page.evaluate(() => { window.open = () => null; });
  await openStaff(page);
  await press(page, 'Open the second screen');
  await expect(panel(page)).toContainText('This browser blocks the second window. Please allow it.');
  await panel(page).locator('input[type=file]').setInputFiles({ name: 'holiday.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(panel(page)).toContainText('This is not a day file.');
  await press(page, 'Close');
  await openStaff(page);
  await expect(panel(page)).not.toContainText('This is not a day file.');
  await expect(panel(page)).not.toContainText('blocks the second window');
});

test('when the browser cannot save, the panel says it in our words, and a new day ends the matter', async ({ page }) => {
  await open(page, FROM_DISK);
  const canSave = (yes: boolean) => page.evaluate((yes) => {
    const { store } = (window as any).parInTheSky;
    for (const name of ['update', 'begin']) {
      if (yes) delete store[name];
      else store[name] = () => Promise.reject(new DOMException('Encountered full disk while opening backing store.', 'QuotaExceededError'));
    }
  }, yes);
  const trouble = panel(page).locator('.trouble');
  await canSave(false);
  await openStaff(page);
  await panel(page).locator('input[type=file]').setInputFiles({ name: 'day.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ game: 'par-in-the-sky', began: 1, races: [] })) });
  await expect(trouble).toHaveText('The new day could not be saved in this browser.');
  await page.evaluate(() => (window as any).parInTheSky.game.save());
  await expect(trouble).toHaveText('The last race could not be saved. Save the day file now.');
  await canSave(true);
  await press(page, 'New day');
  await press(page, 'Yes, start a new day');
  await openStaff(page);
  await expect(trouble).toHaveCount(0);
});

test('a question in the staff panel waits for its answer, also when a race ends meanwhile', async ({ page }) => {
  await open(page, FROM_DISK);
  await openStaff(page);
  await press(page, 'New day');
  await page.evaluate(() => (window as any).parInTheSky.game.refresh());
  await page.waitForTimeout(200);
  await expect(panel(page)).toContainText('Really? The course starts again.');
  await press(page, 'Close');
  await openStaff(page);
  await expect(panel(page)).not.toContainText('Really?');
});

test('the keyboard keeps its place in the staff panel when the panel is painted again', async ({ page }) => {
  await open(page, FROM_DISK);
  await openStaff(page);
  const sound = panel(page).getByRole('button', { name: 'Sound' });
  await sound.focus();
  await page.keyboard.press('Enter');
  await expect(sound).toHaveText('Sound: off');
  await expect(sound).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sound).toHaveText('Sound: on');
  await expect(sound).toBeFocused();
});

test('a golden ball that the staff wanted to record can be taken back', async ({ page }) => {
  await open(page, FROM_DISK);
  await openStaff(page);
  await panel(page).getByRole('textbox').fill('Guest');
  await press(page, 'Record it');
  await expect(page.locator('.card')).toContainText('The next race becomes the golden ball: Guest.');
  await openStaff(page);
  await expect(panel(page)).toContainText('The next race becomes the golden ball: Guest.');
  await press(page, 'Do not record it');
  await expect(page.locator('.card')).toContainText('Be the fastest!');
});

test('the golden ball of a guest does not go with a single wrong press', async ({ page }) => {
  await open(page, FROM_DISK);
  await openStaff(page);
  await panel(page).getByRole('textbox').fill('Guest');
  await press(page, 'Record it');
  await fastRaces(page, 3, 1);
  await openStaff(page);
  await press(page, 'Remove it');
  await expect(panel(page)).toContainText('Really? The golden ball of Guest is gone for good.');
  await press(page, 'No');
  await page.reload();
  expect((await savedDay(page))!.golden!.name).toBe('Guest');
  await openStaff(page);
  await press(page, 'Remove it');
  await press(page, 'Yes, remove it');
  await expect(page.locator('.legend')).not.toContainText('Guest');
  expect((await savedDay(page))!.golden).toBe(null);
});

test('a guest who goes away does not leave the golden ball to the next visitor', async ({ page }) => {
  test.slow();
  await open(page, FROM_DISK);
  const card = page.locator('.card');
  const button = (name: string) => page.getByRole('button', { name }).click();
  const PLAN = 'The next race becomes the golden ball: Guest.';
  const plan = async () => {
    await openStaff(page);
    await panel(page).getByRole('textbox').fill('Guest');
    await press(page, 'Record it');
    await expect(card).toContainText(PLAN);
  };
  /** Nobody touches anything until the page goes on by itself. */
  const wait = (phases: string[]) => page.evaluate((phases) => {
    const { game } = (window as any).parInTheSky;
    while (phases.includes(game.phase) && !(game.phase === 'film' && !document.querySelector<HTMLElement>('.card')!.hidden)) game.advance(1 / 60);
  }, phases);
  const film = async () => {
    await openStaff(page);
    await press(page, 'Play the day film');
    await wait(['film']);
    await button('Back to the start');
  };

  // The guest walks away in the middle of the race.
  await plan();
  await page.evaluate(() => (window as any).parInTheSky.game.start());
  await wait(['count', 'race']);
  await expect(card).toContainText('Be the fastest!');
  // Time runs out, and the guest leaves. There is more than one way from that card to the next visitor.
  for (const leave of [() => button('Next player'), () => wait(['end']), film]) {
    await plan();
    await letTimeRunOut(page);
    await leave();
    await expect(card).toContainText('Be the fastest!');
  }
  // But the plan stays for a guest who comes after the film, and for one who tries again.
  await plan();
  await film();
  await expect(card).toContainText(PLAN);
  await letTimeRunOut(page);
  await button('Race again');
  await expect(page.locator('.say')).toHaveText('You are Guest');
  await wait(['count', 'race']);

  await fastRaces(page, 3, 1);
  await expect(card).toContainText('Your ball is called');
  const day = (await savedDay(page))!;
  expect([day.golden, day.races.length]).toEqual([null, 1]);
});
