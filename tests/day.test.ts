import { describe, expect, it } from 'vitest';
import { DayBook, FILL_IN, newDay, readDay, writeDay, type RobotRecording, type SavedRace } from '../src/day/day.ts';
import { NAME_COUNT, nameFor, robotName } from '../src/day/names.ts';
import { ROBOTS } from '../src/day/robots.ts';
import { COURSE } from '../src/holes/index.ts';
import { playBack, unpack } from '../src/sim/record.ts';
import { count, gap, nth, seconds } from '../src/words.ts';

const robots: RobotRecording[] = Array.from({ length: 239 }, (_, i) => ({ name: `Robot ${i + 1}`, end: 5000 + i * 10, flicks: '' }));
const race = (end: number, course = 'this', name = 'Lucky Otter'): SavedRace => ({ name, at: 1, end, flicks: '', course });
const book = (sample = false, races: SavedRace[] = [], golden: SavedRace | null = null) => new DayBook({ ...newDay(1_767_000_000_000, sample), races, golden }, robots, 'this');

describe('names', () => {
  it('never come back within a day', () => {
    for (const day of [1, 2, 3, 1_767_000_000_000, 1_768_000_123_456]) {
      expect(new Set(Array.from({ length: NAME_COUNT }, (_, n) => nameFor(day, n))).size).toBe(NAME_COUNT);
    }
    expect(NAME_COUNT).toBe(3000);
  });

  it('are two words, and other days start with other names', () => {
    expect(nameFor(5, 0)).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(new Set(Array.from({ length: 50 }, (_, day) => nameFor(day, 0))).size).toBeGreaterThan(40);
  });

  it('of robots differ from each other and from every name of a person', () => {
    const names = Array.from({ length: 600 }, (_, n) => robotName(n));
    expect(new Set(names).size).toBe(600);
    const people = new Set(Array.from({ length: NAME_COUNT }, (_, n) => nameFor(1, n)));
    expect(names.filter((name) => people.has(name))).toEqual([]);
  });

  it('are given out one after the other', () => {
    const today = book();
    const names = Array.from({ length: 500 }, () => today.nextName());
    expect(new Set(names).size).toBe(500);
    expect(today.day.names).toBe(500);
  });
});

describe('the recorded robots', () => {
  it('fit the course of today and play back to the same tick', () => {
    // Empty means: the course changed. Run `npm run robots`.
    expect(ROBOTS).toHaveLength(239);
    for (const robot of ROBOTS) expect(playBack(unpack(robot.flicks), COURSE).end).toBe(robot.end);
  });
});

describe('a day', () => {
  it('starts with 60 grey robots, and every visitor replaces one', () => {
    const today = book();
    expect(today.rivals()).toHaveLength(FILL_IN);
    expect(today.rivals().every((rival) => rival.kind === 'robot' && rival.colour === -1)).toBe(true);
    for (let i = 1; i <= 80; i++) {
      today.add(race(6000 + i));
      const kinds = today.rivals().map((rival) => rival.kind);
      expect(kinds.filter((kind) => kind === 'person')).toHaveLength(i);
      expect(kinds.filter((kind) => kind === 'robot')).toHaveLength(Math.max(0, FILL_IN - i));
    }
  });

  it('keeps robots out of the list of people and out of par', () => {
    const today = book();
    for (const end of [7000, 6000, 9000, 8000]) today.add(race(end));
    expect(today.par).toEqual({ ticks: 6190, byRobots: true });
    today.add(race(6500));
    expect(today.par).toEqual({ ticks: 7000, byRobots: false });
    expect(today.list().map((entry) => [entry.place, entry.end, entry.kind])).toEqual([[1, 6000, 'person'], [2, 6500, 'person'], [3, 7000, 'person'], [4, 8000, 'person'], [5, 9000, 'person']]);
  });

  it('gives equal times the same place, as the end card does', () => {
    const today = book(false, [6500, 7000, 6000, 6500, 7200].map((end) => race(end)));
    expect(today.list().map((entry) => [entry.place, entry.end])).toEqual([[1, 6000], [2, 6500], [2, 6500], [4, 7000], [5, 7200]]);
  });

  it('shows all robots as stand-ins on a sample day, marked as robots', () => {
    const today = book(true, [race(5005)]);
    expect(today.rivals()).toHaveLength(240);
    expect(today.rivals()[0]).toMatchObject({ kind: 'robot', colour: 0 });
    expect(today.list().slice(0, 3).map((entry) => [entry.end, entry.kind])).toEqual([[5000, 'robot'], [5005, 'person'], [5010, 'robot']]);
    expect(today.par.byRobots).toBe(true);
  });

  it('lists every ball of a sample day, also the golden one, so a place in the list is the place on the card', () => {
    const today = book(true, [race(5005)], race(4990, 'this', 'Guest'));
    expect(today.list()).toHaveLength(today.rivals().length);
    expect(today.list().slice(0, 3).map((entry) => [entry.place, entry.end, entry.kind])).toEqual([[1, 4990, 'gold'], [2, 5000, 'robot'], [3, 5005, 'person']]);
  });

  it('knows its last visitor, also after a power cut', () => {
    const today = book();
    expect(today.last).toBe(null);
    today.add(race(6000, 'this', 'Shiny Seal'));
    today.add(race(0, 'this', 'Tidy Yak'));
    today.add(race(5900, 'another', 'Calm Crab'));
    expect(today.last).toBe('Shiny Seal');
    expect(new DayBook(readDay(writeDay(today.day)), robots, 'this').last).toBe('Shiny Seal');
  });

  it('does not race recordings from another course, but keeps them', () => {
    const today = book(false, [race(6000, 'older'), race(6100), race(0)], race(4000, 'older'));
    expect(today.finished.map((one) => one.end)).toEqual([6100]);
    expect(today.golden).toBeNull();
    expect(today.visitors).toBe(3);
    expect(today.day.races).toHaveLength(3);
    expect(today.rivals()).toHaveLength(60);
  });

  it('puts the golden ball on top of all others', () => {
    const today = book(false, [race(6100)], race(4000));
    expect(today.rivals()).toHaveLength(61);
    expect(today.rivals().at(-1)).toMatchObject({ kind: 'gold' });
  });

  it('never shows more than 1,000 balls and the golden one', () => {
    const today = book(false, Array.from({ length: 1200 }, (_, i) => race(6000 + i)), race(4000));
    expect(today.rivals()).toHaveLength(1001);
    expect(today.visitors).toBe(1200);
  });
});

describe('a day file', () => {
  it('gives the same day back', () => {
    const today = book(false, [race(6000), race(0)], race(4000));
    today.nextName();
    today.walkedAway(4);
    today.walkedAway(4);
    const again = readDay(writeDay(today.day));
    expect(again).toEqual({ ...today.day, names: 2 });
    expect(again.left[4]).toBe(2);
  });

  it('says so when a file is something else or damaged', () => {
    expect(() => readDay('hello')).toThrow('This is not a day file.');
    expect(() => readDay('{"races":[]}')).toThrow('This is not a day file.');
    expect(() => readDay('null')).toThrow('This is not a day file.');
    const text = writeDay(book(false, [race(6000)]).day);
    expect(() => readDay(text.replace('"flicks":""', '"flicks":"<b>"'))).toThrow('This day file is damaged.');
    expect(() => readDay(text.replace('"end":6000', '"end":"6000"'))).toThrow('This day file is damaged.');
  });
});

describe('words', () => {
  it('never call a difference 0.0 seconds', () => {
    expect([6000, 6001, 5999, 6012, 6036, 5964].map((end) => gap(6000, end))).toEqual(['less than 0.1 s', 'less than 0.1 s', 'less than 0.1 s', '0.1 s', '0.3 s', '0.3 s']);
  });

  it('name a difference that fits the two times beside it', () => {
    const tenths = (text: string) => Math.round(10 * Number.parseFloat(text));
    const wrong: string[] = [];
    for (let mine = 6000; mine < 6120; mine++) {
      for (let par = 7000; par < 7120; par++) {
        if (tenths(gap(mine, par)) !== tenths(seconds(par)) - tenths(seconds(mine))) wrong.push(`${seconds(mine)} s and ${seconds(par)} s: ${gap(mine, par)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('counts places the English way', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111, 112].map(nth)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th', '112th']);
    expect(seconds(6276)).toBe('52.3');
    expect([count(1, 'player'), count(0, 'player'), count(2, 'match', 'matches')]).toEqual(['1 player', '0 players', '2 matches']);
  });
});
