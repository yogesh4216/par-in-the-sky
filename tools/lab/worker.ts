import { parentPort, workerData } from 'node:worker_threads';
import { learnCourse, robotRace, type Skill } from '../../src/robots/golfer.ts';
import { seededRandom } from '../../src/robots/random.ts';
import { newBall } from '../../src/sim/ball.ts';
import { pack, playBack, unpack } from '../../src/sim/record.ts';
import type { Course } from '../../src/sim/types.ts';

export const LIMIT = 2400;

export type Job =
  | { readonly kind: 'races'; readonly skill: Skill; readonly seeds: readonly number[] }
  | { readonly kind: 'hole'; readonly hole: number; readonly skill: Skill; readonly seeds: readonly number[] };

/** One hole of one race. */
export interface Played {
  readonly ticks: number;
  readonly flicks: number;
  readonly falls: number;
  readonly movedOn: boolean;
}

export interface RaceResult {
  readonly end: number;
  readonly holes: readonly Played[];
}

export interface HoleResult extends Played {
  /** Where the ball came to rest or was stopped, and where it fell. */
  readonly stops: readonly (readonly [number, number])[];
  readonly drops: readonly (readonly [number, number])[];
}

export type Answer =
  | { readonly kind: 'races'; readonly results: readonly RaceResult[] }
  | { readonly kind: 'hole'; readonly results: readonly HoleResult[] };

function run(course: Course, job: Job): Answer {
  const known = learnCourse(course);

  if (job.kind === 'races') {
    const results = job.seeds.map((seed): RaceResult => {
      const falls = course.map(() => 0);
      const { ball, flicks } = robotRace(known, seed, job.skill, {
        watch: (now, _, events) => {
          for (const event of events) if (event.kind === 'fall') falls[now.hole]! += 1;
        },
      });
      // Every lab run also checks the recordings: packed, unpacked and played back, a race must end on the same tick.
      if (playBack(unpack(pack(flicks)), course).end !== ball.end) throw new Error(`Race ${seed} does not play back to the same tick.`);
      const holes = ball.splits.map((split, hole): Played => {
        const start = hole === 0 ? 0 : ball.splits[hole - 1]! + 84;
        return {
          ticks: split - start,
          flicks: flicks.filter((f) => f[1] >= start && f[1] <= split).length,
          falls: falls[hole]!,
          movedOn: split - start >= LIMIT,
        };
      });
      return { end: ball.end, holes };
    });
    return { kind: 'races', results };
  }

  const [x, y] = course[job.hole]!.tee;
  const results = job.seeds.map((seed): HoleResult => {
    // Start at any moment, so a moving gate stands anywhere.
    const from = Math.floor(seededRandom(seed + 77)() * 6000);
    const ball = { ...newBall(course), hole: job.hole, x, y, spotX: x, spotY: y, start: from };
    const stops: [number, number][] = [];
    const drops: [number, number][] = [];
    let moving = false;
    const race = robotRace(known, seed, job.skill, {
      ball, from, onlyHole: job.hole,
      watch: (now, _, events) => {
        for (const event of events) if (event.kind === 'fall') drops.push([Math.round(event.x), Math.round(event.y)]);
        const rolls = now.mode === 'rolling' && !now.held && now.vx * now.vx + now.vy * now.vy > 0;
        if (moving && !rolls && now.mode === 'rolling') stops.push([Math.round(now.x), Math.round(now.y)]);
        moving = rolls;
      },
    });
    const ticks = ball.splits.at(-1)! - from;
    if (!Number.isFinite(ticks)) throw new Error(`Robot ${seed} never finished hole ${job.hole + 1}.`);
    return { ticks, flicks: race.flicks.length, falls: ball.falls, movedOn: ticks >= LIMIT, stops, drops };
  });
  return { kind: 'hole', results };
}

if (parentPort) {
  const { course, jobs } = workerData as { course: Course; jobs: Job[] };
  for (const job of jobs) parentPort.postMessage(run(course, job));
}
