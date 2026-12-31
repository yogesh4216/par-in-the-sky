import { flick, newBall } from '../sim/ball.ts';
import { roundAngle, roundPower } from '../sim/maths.ts';
import { step } from '../sim/step.ts';
import type { Course } from '../sim/types.ts';
import type { Shot } from './facts.ts';

/** Would this flick have dropped, aimed a little differently or with other power? */
export function wouldDrop(shot: Shot, course: Course, turn: number, strength: number): boolean {
  const ball = { ...newBall(course), hole: shot.hole, start: shot.holeStart, x: shot.x, y: shot.y, spotX: shot.x, spotY: shot.y };
  flick(ball, roundAngle(shot.angle + turn), roundPower(shot.power * strength));
  for (let i = 0; i < 700; i++) {
    step(ball, shot.tick + i, course);
    if (ball.mode === 'holed') return ball.movedOn === 0 && shot.tick + i < shot.holeEnd;
    if (ball.mode === 'falling') return false;
    if (ball.mode === 'rolling' && ball.vx === 0 && ball.vy === 0 && i > 5) return false;
  }
  return false;
}

const DEGREE = Math.PI / 180;
const TURNS = [2, 3, 4, 5, 6, 7, 8];

const ADVICE: readonly { readonly say: string; readonly helps: (shot: Shot, course: Course) => boolean }[] = [
  { say: 'let the ball roll longer', helps: (shot, course) => wouldDrop(shot, course, 0, 1) },
  { say: 'aim a little more to the left', helps: (shot, course) => TURNS.some((a) => wouldDrop(shot, course, -a * DEGREE, 1)) },
  { say: 'aim a little more to the right', helps: (shot, course) => TURNS.some((a) => wouldDrop(shot, course, a * DEGREE, 1)) },
  { say: 'swipe a little softer', helps: (shot, course) => [0.94, 0.88, 0.82, 0.76].some((k) => wouldDrop(shot, course, 0, k)) },
  { say: 'swipe a little harder', helps: (shot, course) => [1.06, 1.13, 1.2, 1.28].some((k) => wouldDrop(shot, course, 0, k)) },
];

/** One sentence about the misses of this race: the one change that would have dropped the most balls. */
export function tipFor(shots: readonly Shot[], course: Course): string {
  if (shots.length === 0) return 'Tip: swipe your ball to the flag. A tap does not move it.';
  const misses = shots.filter((shot) => shot.missed);
  if (misses.length === 0) return 'Every shot went in. Perfect!';

  const savings = ADVICE.map(() => 0);
  for (const miss of misses) {
    const firstAdvice = ADVICE[0];
    if (firstAdvice && firstAdvice.helps(miss, course)) {
      savings[0] = (savings[0] ?? 0) + 1;
    } else {
      for (let i = 1; i < ADVICE.length; i++) {
        const advice = ADVICE[i];
        if (advice && advice.helps(miss, course)) {
          savings[i] = (savings[i] ?? 0) + 1;
        }
      }
    }
  }

  let best = { say: ADVICE[0]!.say, saved: savings[0] ?? 0 };
  for (let i = 1; i < ADVICE.length; i++) {
    const savedCount = savings[i] ?? 0;
    if (savedCount > best.saved) {
      best = { say: ADVICE[i]!.say, saved: savedCount };
    }
  }

  if (best.saved >= 2) return `Tip: ${best.say}. That would have saved ${best.saved} of your ${misses.length} misses.`;
  return misses.length === 1 ? 'You missed only once.' : `You missed ${misses.length} times. No single change would have helped more than once.`;
}
