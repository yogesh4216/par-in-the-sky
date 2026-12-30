import { expect, it } from 'vitest';
import { ROBOTS } from '../src/day/robots.ts';
import { raceFacts } from '../src/game/facts.ts';
import { tipFor } from '../src/game/tip.ts';
import { COURSE } from '../src/holes/index.ts';
import { flick, newBall, press, putDown } from '../src/sim/ball.ts';
import { unpack } from '../src/sim/record.ts';
import { step } from '../src/sim/step.ts';
import type { Flick } from '../src/sim/types.ts';

// Does the end card tell the truth?
//
// This file works out the sentence on the end card in a second way. It follows "The tip" in section 2 of docs/spec.md line by line,
// and of the game it uses only the physics. The code behind the card, facts.ts and tip.ts, has no part in the right answer.
// Asking this question on December 30, 2026, found a mistake that 123 green tests had not found.

interface Swipe {
  readonly hole: number;
  readonly holeStart: number;
  readonly tick: number;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly power: number;
  /** After this swipe the ball dropped into the cup, and nobody had touched it again. */
  wentIn: boolean;
  /** Tick in which the hole was over: the ball was in, or the time was up. */
  holeEnd: number;
}

/** Plays a recorded race and writes down for every swipe what really happened. */
function watch(flicks: readonly Flick[]): Swipe[] {
  const ball = newBall(COURSE);
  const swipes: Swipe[] = [];
  let next = 0;
  for (let t = 0; ball.mode !== 'done'; t++) {
    const now = flicks[next];
    if (now && now[0] === t) press(ball);
    if (now && now[1] === t) {
      const [, , angle, power] = now;
      if (ball.held && power < 0) putDown(ball);
      else if (ball.held) {
        swipes.push({ hole: ball.hole, holeStart: ball.start, tick: t, x: ball.x, y: ball.y, angle, power, wentIn: false, holeEnd: 0 });
        flick(ball, angle, power);
      }
      next++;
    }
    const { hole, mode, movedOn } = ball;
    step(ball, t, COURSE);
    if (mode !== 'holed' && ball.mode === 'holed') {
      const here = swipes.filter((swipe) => swipe.hole === hole);
      for (const swipe of here) swipe.holeEnd = t;
      if (ball.movedOn === movedOn) here.at(-1)!.wentIn = true;
    }
  }
  return swipes;
}

/** The same swipe once more, with another aim or other power, and nobody touches the ball. Is it in before the hole was really over? At the same moment is not before. */
function dropsWith(swipe: Swipe, degrees: number, strength: number): boolean {
  const ball = newBall(COURSE);
  ball.hole = swipe.hole;
  ball.start = swipe.holeStart;
  ball.x = swipe.x;
  ball.y = swipe.y;
  press(ball);
  flick(ball, swipe.angle + (degrees * Math.PI) / 180, swipe.power * strength);
  for (let t = swipe.tick; t < swipe.holeEnd; t++) {
    step(ball, t, COURSE);
    if (ball.mode === 'holed') return ball.movedOn === 0;
    if (ball.mode === 'falling') return false;
  }
  return false;
}

/** The changes in the order of the spec. With equal numbers the first one wins. */
const CHANGES: readonly (readonly [say: string, saves: (miss: Swipe) => boolean])[] = [
  ['let the ball roll longer', (miss) => dropsWith(miss, 0, 1)],
  ['aim a little more to the left', (miss) => [2, 3, 4, 5, 6, 7, 8].some((degrees) => dropsWith(miss, -degrees, 1))],
  ['aim a little more to the right', (miss) => [2, 3, 4, 5, 6, 7, 8].some((degrees) => dropsWith(miss, degrees, 1))],
  ['swipe a little softer', (miss) => [0.94, 0.88, 0.82, 0.76].some((strength) => dropsWith(miss, 0, strength))],
  ['swipe a little harder', (miss) => [1.06, 1.13, 1.2, 1.28].some((strength) => dropsWith(miss, 0, strength))],
];

/** The sentence that should stand on the end card. */
function truth(swipes: readonly Swipe[]): string {
  const misses = swipes.filter((swipe) => !swipe.wentIn);
  if (misses.length === 0) return 'Every shot went in. Perfect!';
  const saved = CHANGES.map(() => 0);
  for (const miss of misses) {
    // A ball that only had to roll on counts for nothing else.
    if (CHANGES[0]![1](miss)) saved[0]!++;
    else for (let i = 1; i < CHANGES.length; i++) if (CHANGES[i]![1](miss)) saved[i]!++;
  }
  const most = Math.max(...saved);
  if (most >= 2) return `Tip: ${CHANGES[saved.indexOf(most)]![0]}. That would have saved ${most} of your ${misses.length} misses.`;
  return misses.length === 1 ? 'You missed only once.' : `You missed ${misses.length} times. No single change would have helped more than once.`;
}

it('the end card tells the truth, word for word, in all 239 recorded robot races', { timeout: 60_000 }, () => {
  expect(ROBOTS).toHaveLength(239);
  const wrong: { robot: string; card: string; truth: string }[] = [];
  for (const robot of ROBOTS) {
    const flicks = unpack(robot.flicks);
    const card = tipFor(raceFacts(flicks, COURSE).shots, COURSE);
    const right = truth(watch(flicks));
    if (card !== right) wrong.push({ robot: robot.name, card, truth: right });
  }
  expect(wrong).toEqual([]);
});
