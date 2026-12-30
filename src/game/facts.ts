import { startPlayback, stepPlayback } from '../sim/record.ts';
import type { Ball, Course, Flick, SimEvent } from '../sim/types.ts';

const HOLED_TICKS = 84;
const LIMIT = 2400;
/** More ticks than nine holes can take. */
const FOREVER = 30_000;

/** One flick with everything needed to play it again. */
export interface Shot {
  readonly hole: number;
  readonly holeStart: number;
  readonly tick: number;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly power: number;
  /** This flick did not put the ball in. */
  readonly missed: boolean;
  /** Tick in which the hole was over: the ball was in, or the time was up. */
  readonly holeEnd: number;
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

/**
 * Plays a recording again and writes down what happened. A recording is all we store, so every number comes from here.
 * `stop` is the tick in which a race was stopped before the last cup. What the ball would have done later does not count.
 */
export function raceFacts(flicks: readonly Flick[], course: Course, stop = FOREVER): RaceFacts {
  const playback = startPlayback(flicks, course);
  const { ball } = playback;
  const flown: Omit<Shot, 'missed' | 'holeEnd'>[] = [];
  const falls: [number, number][][] = course.map(() => []);
  const events: SimEvent[] = [];
  for (let t = 0; t < stop && ball.mode !== 'done'; t++) {
    const next = flicks[playback.next];
    if (next && next[1] === t && next[3] >= 0 && ball.held) flown.push({ hole: ball.hole, holeStart: ball.start, tick: t, x: ball.x, y: ball.y, angle: next[2], power: next[3] });
    events.length = 0;
    const hole = ball.hole;
    stepPlayback(playback, t, course, events);
    for (const event of events) if (event.kind === 'fall') falls[hole]!.push([Math.round(event.x), Math.round(event.y)]);
  }
  const holes = ball.splits.map((split, hole): HoleFacts => {
    const start = hole === 0 ? 0 : ball.splits[hole - 1]! + HOLED_TICKS;
    const count = flown.filter((shot) => shot.hole === hole).length;
    const movedOn = split - start >= LIMIT;
    return { ticks: split - start, flicks: count, falls: falls[hole]!, movedOn, inOne: count === 1 && !movedOn };
  });
  // The last flick on a hole put the ball in, unless the time was up.
  const shots = flown.map((shot, i): Shot => ({ ...shot, missed: flown[i + 1]?.hole === shot.hole || (holes[shot.hole]?.movedOn ?? true), holeEnd: ball.splits[shot.hole] ?? stop }));
  return { ball, shots, holes };
}
