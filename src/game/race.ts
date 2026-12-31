import { flick, newBall, press, putDown } from '../sim/ball.ts';
import { roundAngle, roundPower } from '../sim/maths.ts';
import { startPlayback, stepPlayback, type Playback } from '../sim/record.ts';
import { step } from '../sim/step.ts';
import type { Ball, Course, Flick, SimEvent } from '../sim/types.ts';

/** Another ball on the course. */
export interface Rival {
  readonly name: string;
  readonly kind: 'person' | 'robot' | 'gold';
  /** Number of its colour. −1 is grey. */
  readonly colour: number;
  readonly flicks: readonly Flick[];
  /** Race tick of its last cup. */
  readonly end: number;
}

export interface Runner extends Rival {
  readonly playback: Playback;
}

export interface Rank {
  readonly place: number;
  /** All balls in the race, the player included. */
  readonly of: number;
  readonly robots: number;
  /** The nearest ball in front of the player on the same hole, also while it jumps. */
  readonly ahead: Runner | null;
}

/** Something the player's hand did, and the tick in which it counted. */
export type HandAct = readonly [tick: number, kind: 'press' | 'flick' | 'drop', angle: number, power: number];

/** A race stops here even if the player is not done: 120 seconds. */
export const RACE_LIMIT = 14_400;

/** One race: the player's ball, if there is one, and all recorded balls, moved together tick by tick. */
export class Race {
  readonly course: Course;
  readonly runners: readonly Runner[];
  readonly me: Ball | null;
  /** The player's race so far, ready to be stored. */
  readonly flicks: Flick[] = [];
  tick = 0;
  /** Flicks that really shot. */
  shots = 0;
  /** Everything the hand did. The second screen repeats the race from it while it still runs. */
  readonly acts: HandAct[] = [];

  readonly #reach: readonly number[];
  /** What the hand did since the last tick. */
  readonly #waiting: HandAct[] = [];
  #pressedAt = -1;

  constructor(course: Course, rivals: readonly Rival[], withPlayer: boolean) {
    this.course = course;
    this.runners = rivals.map((rival) => ({ ...rival, playback: startPlayback(rival.flicks, course) }));
    this.me = withPlayer ? newBall(course) : null;
    this.#reach = course.map((hole) => 1.15 * Math.hypot(hole.cup[0] - hole.tee[0], hole.cup[1] - hole.tee[1]));
  }

  /** The hand holds the ball. It counts from the next tick. */
  press(): void {
    this.#waiting.push([0, 'press', 0, 0]);
  }

  flick(angle: number, power: number): void {
    this.#waiting.push([0, 'flick', roundAngle(angle), roundPower(power)]);
  }

  /** The hand lets go without a shot. */
  drop(): void {
    this.#waiting.push([0, 'drop', 0, 0]);
  }

  /** Repeats something a hand did in another window. */
  repeat(act: HandAct): void {
    this.#waiting.push(act);
  }

  /** The hand has shot, and only the next tick is missing. The ball still seems to lie there, but nobody can hold it any more. */
  get leaving(): boolean {
    return this.#waiting.some(([, kind]) => kind === 'flick');
  }

  get finished(): boolean {
    return this.me?.mode === 'done';
  }

  /** The page stops here. A ball that has dropped in time may still finish the hole, and with the last one the race. */
  get over(): boolean {
    return this.finished || (this.tick >= RACE_LIMIT && this.me?.mode !== 'holed');
  }

  /** Every recorded ball has finished. */
  get crowdDone(): boolean {
    return this.runners.every((runner) => runner.playback.ball.mode === 'done');
  }

  /** One tick: first the release, then the press, then the physics. Recordings follow the same order. */
  advance(events?: SimEvent[]): void {
    const { me } = this;
    if (me) this.#hand(me);
    for (const runner of this.runners) stepPlayback(runner.playback, this.tick, this.course);
    if (me) {
      const held = me.held;
      step(me, this.tick, this.course, events);
      // The time limit took the ball out of the hand. Without this entry, the recording would let it roll on.
      if (held && !me.held) this.flicks.push([this.#pressedAt, this.tick + 1, 0, -1]);
    }
    this.tick++;
  }

  #hand(me: Ball): void {
    const release = this.#waiting[0];
    if (release && release[1] !== 'press' && this.tick > this.#pressedAt) {
      this.#waiting.shift();
      // Not held: the press did not work, or the time limit was faster.
      if (me.held) this.#release(me, release);
    }
    if (this.#waiting[0]?.[1] === 'press') {
      this.#waiting.shift();
      if (me.held || !press(me)) return;
      this.#pressedAt = this.tick;
      this.acts.push([this.tick, 'press', 0, 0]);
    }
  }

  #release(me: Ball, [, kind, angle, power]: HandAct): void {
    if (kind === 'flick') {
      flick(me, angle, power);
      this.shots++;
    } else putDown(me);
    this.flicks.push(kind === 'flick' ? [this.#pressedAt, this.tick, angle, power] : [this.#pressedAt, this.tick, 0, -1]);
    this.acts.push([this.tick, kind, angle, power]);
  }

  /** How far a ball is: whole holes, then the share of the way to the cup. Finished balls count by their time. */
  progress(ball: Ball): number {
    if (ball.mode === 'done') return this.course.length + 1 - ball.end / 1e5;
    if (ball.mode === 'holed') return ball.hole + 1;
    const [x, y] = this.course[ball.hole]!.cup;
    return ball.hole + 0.98 * (1 - Math.min(1, Math.hypot(ball.x - x, ball.y - y) / this.#reach[ball.hole]!));
  }

  rank(): Rank {
    const mine = this.me ? this.progress(this.me) : 0;
    let place = 1;
    let robots = 0;
    let ahead: Runner | null = null;
    let nearest = Infinity;
    for (const runner of this.runners) {
      if (runner.kind === 'robot') robots++;
      const { ball } = runner.playback;
      const far = this.progress(ball);
      if (far <= mine) continue;
      place++;
      if (far < nearest && ball.hole === this.me?.hole && (ball.mode === 'rolling' || ball.mode === 'air')) {
        nearest = far;
        ahead = runner;
      }
    }
    return { place, of: this.runners.length + (this.me ? 1 : 0), robots, ahead };
  }
}
