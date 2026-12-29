import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { BEGINNER, PRO, STEADY, TYPICAL, type Skill } from '../../src/robots/golfer.ts';
import type { Course } from '../../src/sim/types.ts';
import type { Answer, HoleResult, Job, RaceResult } from './worker.ts';

const SECOND = 120;
const seeds = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
const chunks = <T>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const share = (list: readonly boolean[]) => (list.length ? list.filter(Boolean).length / list.length : 0);
export function quantile(list: readonly number[], q: number): number {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
}

/** How often a time from the first list beats one from the second, over every possible pair. A tie counts half. */
export function winShare(first: readonly number[], second: readonly number[]): number {
  let won = 0;
  for (const a of first) for (const b of second) won += a < b ? 1 : a === b ? 0.5 : 0;
  return won / Math.max(1, first.length * second.length);
}

/** Runs all jobs on worker threads. The answers come back in the order of the jobs. */
async function runJobs(course: Course, jobs: readonly Job[]): Promise<Answer[]> {
  const answers: Answer[] = [];
  const count = Math.min(jobs.length, Math.max(1, availableParallelism()));
  await Promise.all(seeds(0, count).map((lane) => new Promise<void>((resolve, reject) => {
    const mine = jobs.map((job, index) => ({ job, index })).filter(({ index }) => index % count === lane);
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { workerData: { course, jobs: mine.map(({ job }) => job) } });
    let next = 0;
    worker.on('message', (answer: Answer) => { answers[mine[next++]!.index] = answer; });
    worker.on('error', reject);
    worker.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`A lab worker stopped with code ${code}.`))));
  })));
  return answers;
}

export interface Rule {
  readonly id: 'A' | 'B' | 'C' | 'D' | 'E';
  readonly text: string;
  readonly value: string;
  readonly pass: boolean;
}

export interface HoleRow {
  readonly hole: number;
  readonly name: string;
  /** Middle time of typical robots in seconds, and its share of a race. */
  readonly seconds: number;
  readonly share: number;
  readonly fell: number;
  readonly inOne: number;
  /** Share of beginners moved on by the 20 second limit, and of those who fell. */
  readonly beginnersMovedOn: number;
  readonly beginnersFell: number;
}

export interface CourseReport {
  readonly holes: readonly HoleRow[];
  readonly times: readonly { readonly skill: string; readonly races: number; readonly middle: number; readonly slow: number }[];
  readonly rules: readonly Rule[];
  readonly pass: boolean;
}

export interface CourseSizes {
  readonly typical: number;
  readonly beginner: number;
  readonly pro: number;
  readonly steady: number;
}

export const FULL: CourseSizes = { typical: 800, beginner: 1000, pro: 200, steady: 800 };

/** Limits of the course rules, from section 9 of the spec. */
export const LIMITS = { middle: [45, 75], slow: 90, movedOn: 0.05, holeShare: [0.05, 0.25], steadierWins: 0.7 } as const;

const percent = (x: number, digits = 0) => `${(100 * x).toFixed(digits)}%`;

export async function measureCourse(course: Course, seed = 1, sizes: CourseSizes = FULL): Promise<CourseReport> {
  const races = (skill: Skill, count: number, offset: number): Job[] => chunks(seeds(seed * 100_000 + offset, count), 25).map((part) => ({ kind: 'races', skill, seeds: part }));
  const groups: Job[][] = [
    races(PRO, sizes.pro, 0),
    races(TYPICAL, sizes.typical, 20_000),
    races(BEGINNER, sizes.beginner, 40_000),
    races(STEADY, sizes.steady, 60_000),
  ];
  const answers = await runJobs(course, groups.flat());
  let at = 0;
  const [pro, typical, beginner, steady] = groups.map((group) => {
    const part = answers.slice(at, (at += group.length));
    return part.flatMap((answer) => (answer.kind === 'races' ? answer.results : []));
  }) as [RaceResult[], RaceResult[], RaceResult[], RaceResult[]];
  const wins = winShare(steady.map((race) => race.end), typical.map((race) => race.end));

  const holes = course.map((hole, i): HoleRow => {
    const played = typical.map((race) => race.holes[i]!);
    const slow = beginner.map((race) => race.holes[i]!);
    return {
      hole: i + 1,
      name: hole.name,
      seconds: quantile(played.map((p) => p.ticks), 0.5) / SECOND,
      share: sum(played.map((p) => p.ticks)) / sum(typical.map((race) => sum(race.holes.map((p) => p.ticks)))),
      fell: share(played.map((p) => p.falls > 0)),
      inOne: share(played.map((p) => p.flicks === 1 && !p.movedOn)),
      beginnersMovedOn: share(slow.map((p) => p.movedOn)),
      beginnersFell: share(slow.map((p) => p.falls > 0)),
    };
  });
  const times = ([['pro', pro], ['typical', typical], ['beginner', beginner]] as const).map(([skill, list]) => ({
    skill, races: list.length, middle: quantile(list.map((r) => r.end), 0.5) / SECOND, slow: quantile(list.map((r) => r.end), 0.95) / SECOND,
  }));

  const middle = times[1]!.middle;
  const slow = times[1]!.slow;
  const stuck = [...holes].sort((a, b) => b.beginnersMovedOn - a.beginnersMovedOn);
  const failing = stuck.filter((h) => h.beginnersMovedOn > LIMITS.movedOn);
  const shares = [...holes].sort((a, b) => a.share - b.share);
  const least = shares[0]!;
  const most = shares[shares.length - 1]!;
  const rules: Rule[] = [
    { id: 'A', text: 'Typical robots, middle time 45 to 75 s', value: `${middle.toFixed(1)} s`, pass: middle >= LIMITS.middle[0] && middle <= LIMITS.middle[1] },
    { id: 'B', text: 'Typical robots, 95% of races under 90 s', value: `${slow.toFixed(1)} s`, pass: slow < LIMITS.slow },
    {
      id: 'C', text: 'Beginners moved on by the 20 s limit, at most 5% on any hole',
      value: (failing.length ? failing : stuck.slice(0, 1)).map((h) => `hole ${h.hole}: ${percent(h.beginnersMovedOn, 1)}`).join(', '), pass: failing.length === 0,
    },
    { id: 'D', text: 'One hole takes 5 to 25% of a typical race', value: `${percent(least.share)} (hole ${least.hole}) to ${percent(most.share)} (hole ${most.hole})`, pass: least.share >= LIMITS.holeShare[0] && most.share <= LIMITS.holeShare[1] },
    { id: 'E', text: 'Hands with about a third less error win at least 70% of races', value: percent(wins, 1), pass: wins >= LIMITS.steadierWins },
  ];
  return { holes, times, rules, pass: rules.every((rule) => rule.pass) };
}

export interface HoleReport {
  readonly hole: number;
  readonly name: string;
  readonly beginners: { readonly races: number; readonly seconds: number; readonly movedOn: number; readonly fell: number };
  readonly typical: { readonly races: number; readonly seconds: number; readonly movedOn: number; readonly fell: number; readonly inOne: number };
  readonly pass: boolean;
  readonly stops: readonly (readonly [number, number])[];
  readonly drops: readonly (readonly [number, number])[];
}

/** Plays one hole only: beginners decide about rule C, typical robots show whether it is still a hole worth playing. */
export async function measureHole(course: Course, number: number, seed = 1, races = 1000): Promise<HoleReport> {
  const hole = course[number - 1];
  if (!hole) throw new Error(`There is no hole ${number}. The course has holes 1 to ${course.length}.`);
  const jobs = (skill: Skill, count: number, offset: number): Job[] =>
    chunks(seeds(seed * 100_000 + offset, count), 50).map((part) => ({ kind: 'hole', hole: number - 1, skill, seeds: part }));
  const first = jobs(BEGINNER, races, 70_000);
  const answers = await runJobs(course, [...first, ...jobs(TYPICAL, Math.ceil(races / 2), 80_000)]);
  const results = (part: readonly Answer[]) => part.flatMap((answer): readonly HoleResult[] => (answer.kind === 'hole' ? answer.results : []));
  const beginners = results(answers.slice(0, first.length));
  const typical = results(answers.slice(first.length));
  const summary = (list: readonly HoleResult[]) => ({
    races: list.length, seconds: quantile(list.map((r) => r.ticks), 0.5) / SECOND, movedOn: share(list.map((r) => r.movedOn)), fell: share(list.map((r) => r.falls > 0)),
  });
  const slow = summary(beginners);
  return {
    hole: number, name: hole.name, beginners: slow, typical: { ...summary(typical), inOne: share(typical.map((r) => r.flicks === 1 && !r.movedOn)) },
    pass: slow.movedOn <= LIMITS.movedOn, stops: beginners.flatMap((r) => r.stops), drops: beginners.flatMap((r) => r.drops),
  };
}

/** The reports as plain text, for the terminal and for Junie. */
export function describeCourse(report: CourseReport): string {
  const lines = ['Robots, not people. Same seed, same table.', ''];
  for (const t of report.times) lines.push(`${t.skill.padEnd(9)} ${String(t.races).padStart(4)} races   middle ${t.middle.toFixed(1)} s   95% under ${t.slow.toFixed(1)} s`);
  lines.push('', 'Hole           typical: time  share   fell  in one   beginners: moved on   fell');
  for (const h of report.holes) {
    lines.push([
      `${h.hole} ${h.name}`.padEnd(14), `${h.seconds.toFixed(1)} s`.padStart(13), percent(h.share).padStart(6), percent(h.fell).padStart(6), percent(h.inOne).padStart(7),
      percent(h.beginnersMovedOn, 1).padStart(21), percent(h.beginnersFell).padStart(6),
    ].join(' '));
  }
  lines.push('');
  for (const rule of report.rules) lines.push(`${rule.pass ? 'PASS' : 'FAIL'}  ${rule.id}. ${rule.text}: ${rule.value}`);
  lines.push('', report.pass ? 'All five rules pass.' : 'The course does not pass yet.');
  return lines.join('\n');
}

/** Where on the hole something happens most, in squares of 100 units. */
function describePlaces(what: string, places: readonly (readonly [number, number])[]): string {
  const squares = new Map<string, number>();
  for (const [x, y] of places) {
    const name = `x ${Math.floor(x / 100) * 100} to ${Math.floor(x / 100) * 100 + 100}, y ${Math.floor(y / 100) * 100} to ${Math.floor(y / 100) * 100 + 100}`;
    squares.set(name, (squares.get(name) ?? 0) + 1);
  }
  const most = [...squares].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => `${name} (${percent(n / places.length)})`);
  return `${what}: ${most.join('; ') || 'nowhere'}`;
}

export function describeHole(report: HoleReport): string {
  const { beginners, typical } = report;
  return [
    `Hole ${report.hole}, ${report.name}. Robots, not people.`,
    `Beginners (${beginners.races}): moved on by the 20 s limit ${percent(beginners.movedOn, 1)}, middle time ${beginners.seconds.toFixed(1)} s, fell at least once ${percent(beginners.fell)}`,
    `Typical   (${typical.races}): middle time ${typical.seconds.toFixed(1)} s, fell at least once ${percent(typical.fell)}, hole in one ${percent(typical.inOne)}`,
    describePlaces('Beginners fall off here most', report.drops),
    describePlaces('Their balls stop here most', report.stops),
    `${report.pass ? 'PASS' : 'FAIL'}  rule C: at most 5% of beginners are moved on`,
  ].join('\n');
}
