import reference from '../../docs/reference-shots.json' with { type: 'json' };
import { flick, newBall } from '../sim/ball.ts';
import { playBack } from '../sim/record.ts';
import { step } from '../sim/step.ts';
import type { Course, Flick } from '../sim/types.ts';
import original from './original-holes.json' with { type: 'json' };

export interface SelftestLine {
  readonly what: string;
  readonly same: number;
  readonly of: number;
}

/**
 * Does this browser calculate exactly like the one the game was made with? A recorded race is only a list of flicks,
 * so it has to end on the same tick everywhere. The shots and races belong to the nine original holes.
 */
export function selftest(): SelftestLine[] {
  const course = original as unknown as Course;
  let shots = 0;
  for (const shot of reference.shots) {
    const ball = { ...newBall(course), hole: shot.hole - 1, x: shot.x, y: shot.y, spotX: shot.x, spotY: shot.y, start: shot.startTick };
    flick(ball, shot.angle, shot.power);
    let ticks = 0;
    let result = 'moving';
    while (result === 'moving' && ticks < 2600) {
      step(ball, shot.startTick + ticks++, course);
      if (ball.mode === 'holed') result = 'cup';
      else if (ball.mode === 'falling') result = 'fall';
      else if (ball.mode === 'rolling' && ball.vx === 0 && ball.vy === 0 && ticks > 6) result = 'rest';
    }
    if (result === shot.result && Math.abs(ticks - shot.ticks) <= 2 && Math.hypot(ball.x - shot.endX, ball.y - shot.endY) <= 1) shots++;
  }
  const races = reference.races.filter((race) => {
    const ball = playBack(race.flicks as unknown as Flick[], course);
    return ball.end === race.endTick && ball.falls === race.falls && race.splits.every((split, i) => ball.splits[i] === split);
  }).length;
  return [
    { what: 'Single flicks that end in the same place', same: shots, of: reference.shots.length },
    { what: 'Whole races that end on the same tick', same: races, of: reference.races.length },
  ];
}
