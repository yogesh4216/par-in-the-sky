import { startPlayback, stepPlayback } from '../sim/record.ts';
import type { Ball, Course, Flick, SimEvent } from '../sim/types.ts';

const HOLED_TICKS = 84;
const LIMIT = 2400;

/** One flick with everything needed to play it again. */
export interface Shot {
  readonly hole: number;
  readonly holeStart: number;
  readonly tick: number;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly power: number;
}

/** What happened on one hole of a race. */
export interface HoleFacts {
  readonly ticks: number;
  readonly flicks: number;
  readonly falls: readonly (readonly [x: number, y: number])[];
  readonly movedOn: boolean;
  readonly inOne: boolean;
}

export interface RaceFacts {
  readonly ball: Ball;
  readonly shots: readonly Shot[];
  readonly holes: readonly HoleFacts[];
}

/** Plays a recording again and writes down what happened. A recording is all we store, so every number comes from here. */
export function raceFacts(flicks: readonly Flick[], course: Course): RaceFacts {
  const playback = startPlayback(flicks, course);
  const { ball } = playback;
  const shots: Shot[] = [];
  const falls: [number, number][][] = course.map(() => []);
  const events: SimEvent[] = [];
  for (let t = 0; t < 30_000 && ball.mode !== 'done'; t++) {
    const next = flicks[playback.next];
    if (next && next[1] === t && next[3] >= 0 && ball.held) shots.push({ hole: ball.hole, holeStart: ball.start, tick: t, x: ball.x, y: ball.y, angle: next[2], power: next[3] });
    events.length = 0;
    const hole = ball.hole;
    stepPlayback(playback, t, course, events);
    for (const event of events) if (event.kind === 'fall') falls[hole]!.push([Math.round(event.x), Math.round(event.y)]);
  }
  const holes = ball.splits.map((split, hole): HoleFacts => {
    const start = hole === 0 ? 0 : ball.splits[hole - 1]! + HOLED_TICKS;
    const count = shots.filter((shot) => shot.hole === hole).length;
    const movedOn = split - start >= LIMIT;
    return { ticks: split - start, flicks: count, falls: falls[hole]!, movedOn, inOne: count === 1 && !movedOn };
  });
  return { ball, shots, holes };
}
