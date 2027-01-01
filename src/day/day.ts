import type { Rival } from '../game/race.ts';
import { unpack } from '../sim/record.ts';
import { nameFor } from './names.ts';

/** A finished race as it is stored. The flicks are the whole race: everything else can be worked out from them. */
export interface SavedRace {
  readonly name: string;
  /** Time of day in milliseconds. */
  readonly at: number;
  /** Race tick of the last cup. 0 for a race that the two minute limit stopped. */
  readonly end: number;
  readonly flicks: string;
  /** Version of the course it was played on. */
  readonly course: string;
}

export interface Day {
  /** Milliseconds. Also the seed for the names. */
  readonly began: number;
  /** A sample day is for looking at the game without a booth: robots stand in for visitors. */
  readonly sample: boolean;
  readonly races: readonly SavedRace[];
  readonly golden: SavedRace | null;
  /** Names given out so far, so that a name never comes back within a day. */
  readonly names: number;
  /** How many people walked away on each hole. */
  readonly left: readonly number[];
}

export interface RobotRecording {
  readonly name: string;
  readonly end: number;
  readonly flicks: string;
}

export const newDay = (began: number, sample: boolean, holes = 9): Day => ({ began, sample, races: [], golden: null, names: 0, left: Array.from({ length: holes }, () => 0) });

/** An empty day starts with this many robots. Every visitor who finishes replaces one. */
export const FILL_IN = 60;
/** The course never shows more balls than this. */
export const MOST_BALLS = 1000;
/** Before this many people have finished, the robots set par. */
export const PEOPLE_FOR_PAR = 5;

export interface Entry {
  readonly place: number;
  readonly name: string;
  readonly end: number;
  readonly kind: Rival['kind'];
}

const colourOf = (n: number) => n % 6;

/** Today: who has played, who races along, and what the lists say. */
export class DayBook {
  #day: Day;
  readonly #robots: readonly RobotRecording[];
  readonly #course: string;
  readonly #rivals = new Map<SavedRace | RobotRecording, Rival>();

  constructor(day: Day, robots: readonly RobotRecording[], course: string) {
    this.#day = day;
    this.#robots = robots;
    this.#course = course;
  }

  get day(): Day {
    return this.#day;
  }

  replace(day: Day): void {
    this.#day = day;
    this.#rivals.clear();
  }

  /** Races of today that fit this course and were played to the end, in the order they were played. */
  get finished(): readonly SavedRace[] {
    return this.#day.races.filter((race) => race.end > 0 && race.course === this.#course);
  }

  /** Everybody who played today, also those whose two minutes ran out. */
  get visitors(): number {
    return this.#day.races.length;
  }

  /** The name of the last visitor who finished. */
  get last(): string | null {
    return this.finished.at(-1)?.name ?? null;
  }

  /** The robots that race today: all of them on a sample day, otherwise only as many as the day still needs. */
  get robots(): readonly RobotRecording[] {
    return this.#day.sample ? this.#robots : this.#robots.slice(0, Math.max(0, FILL_IN - this.finished.length));
  }

  get golden(): SavedRace | null {
    const { golden } = this.#day;
    return golden?.course === this.#course ? golden : null;
  }

  /** All balls for the next race. The golden ball comes last, so it is drawn on top. */
  rivals(): Rival[] {
    const people = this.finished.slice(-MOST_BALLS);
    const list = [
      ...this.robots.map((robot, i) => this.#rival(robot, 'robot', this.#day.sample ? colourOf(i) : -1)),
      ...people.map((race, i) => this.#rival(race, 'person', colourOf(i))),
    ].slice(-MOST_BALLS);
    if (this.golden) list.push(this.#rival(this.golden, 'gold', 0));
    return list;
  }

  #rival(recording: SavedRace | RobotRecording, kind: Rival['kind'], colour: number): Rival {
    let rival = this.#rivals.get(recording);
    if (!rival) {
      rival = { name: recording.name, kind, colour, flicks: unpack(recording.flicks), end: recording.end };
      this.#rivals.set(recording, rival);
    }
    return rival;
  }

  nextName(): string {
    const name = nameFor(this.#day.began, this.#day.names);
    this.#day = { ...this.#day, names: this.#day.names + 1 };
    return name;
  }

  add(race: SavedRace): void {
    this.#day = { ...this.#day, races: [...this.#day.races, race] };
  }

  setGolden(golden: SavedRace | null): void {
    this.#day = { ...this.#day, golden };
  }

  walkedAway(hole: number): void {
    this.#day = { ...this.#day, left: this.#day.left.map((n, i) => (i === hole ? n + 1 : n)) };
  }

  /** Par is the middle time of today's visitors. Until enough people have played, robots set it. */
  get par(): { readonly ticks: number; readonly byRobots: boolean } {
    const people = this.finished.map((race) => race.end);
    const byRobots = this.#day.sample || people.length < PEOPLE_FOR_PAR;
    const times = byRobots ? this.#robots.map((robot) => robot.end) : people;
    return { ticks: [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? 0, byRobots };
  }

  /** The list of today's times: today's players. A sample day lists every ball of the course, so the place in the list is the place on the card. */
  list(): Entry[] {
    const entries = (races: readonly (SavedRace | RobotRecording)[], kind: Rival['kind']) => races.map(({ name, end }) => ({ name, end, kind }));
    const others = this.#day.sample ? [...entries(this.#robots, 'robot'), ...entries(this.golden ? [this.golden] : [], 'gold')] : [];
    const sorted = [...entries(this.finished, 'person'), ...others].sort((a, b) => a.end - b.end);
    let place = 1;
    return sorted.map((entry, i) => {
      if (i > 0 && entry.end > sorted[i - 1]!.end) place = i + 1;
      return { place, ...entry };
    });
  }
}

/** Reads a day file. Throws with a sentence for the staff when it is not one. */
export function readDay(text: string, holes = 9): Day {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This is not a day file.');
  }
  const day = (raw ?? {}) as Partial<Day> & { game?: string };
  const race = (one: unknown): one is SavedRace => {
    const { name, at, end, flicks, course } = (one ?? {}) as Partial<SavedRace>;
    return typeof name === 'string' && name.length <= 40 && Number.isFinite(at) && Number.isFinite(end) && typeof flicks === 'string' && /^[0-9a-z,;-]*$/.test(flicks) && typeof course === 'string';
  };
  if (day.game !== 'par-in-the-sky' || !Number.isFinite(day.began) || !Array.isArray(day.races)) throw new Error('This is not a day file.');
  if (!day.races.every(race) || (day.golden && !race(day.golden))) throw new Error('This day file is damaged.');
  const left = Array.isArray(day.left) && day.left.length === holes && day.left.every(Number.isFinite) ? day.left : newDay(0, false, holes).left;
  return {
    began: day.began!, sample: day.sample === true, golden: day.golden ?? null, left,
    races: day.races.map(({ name, at, end, flicks, course }) => ({ name, at, end, flicks, course })),
    names: Number.isFinite(day.names) ? Math.max(day.names!, day.races.length) : day.races.length,
  };
}

export const writeDay = (day: Day): string => JSON.stringify({ game: 'par-in-the-sky', ...day });
