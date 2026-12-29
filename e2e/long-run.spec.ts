import { expect, test } from '@playwright/test';
import { expectSamePlayback, fastRaces, FROM_DISK, listenForErrors, open, savedDay } from './helpers.ts';

/** `RACES=200 npm run e2e -- long-run` for the long version. */
const RACES = Number(process.env.RACES ?? 25);

test(`${RACES} races in a row without an error, and memory does not grow`, async ({ page }) => {
  test.setTimeout(30_000 + RACES * 6000);
  const errors = listenForErrors(page);
  await open(page, FROM_DISK);
  const session = await page.context().newCDPSession(page);
  const memory = async () => {
    await session.send('HeapProfiler.collectGarbage');
    return (await page.evaluate(() => (performance as any).memory.usedJSHeapSize as number)) / 1e6;
  };
  let played = await fastRaces(page, 0, 5);
  const before = await memory();
  while (played < RACES) played += await fastRaces(page, played, Math.min(5, RACES - played));
  const after = await memory();
  const day = (await savedDay(page))!;
  expect(day.races).toHaveLength(RACES);
  for (const race of day.races) expectSamePlayback(race);
  expect(new Set(day.races.map((race) => race.name)).size).toBe(RACES);
  expect(errors).toEqual([]);
  console.log(`memory ${before.toFixed(1)} MB after 5 races, ${after.toFixed(1)} MB after ${RACES}`);
  expect(((after - before) / Math.max(1, RACES - 5)) * 100).toBeLessThan(RACES >= 100 ? 1 : 8);
});
