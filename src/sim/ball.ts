import { roundAngle, roundPower, unitVector } from './maths.ts';
import type { Ball, Course } from './types.ts';

export function newBall(course: Course): Ball {
  const [x, y] = course[0]!.tee;
  return {
    hole: 0,
    x,
    y,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    mode: 'rolling',
    timer: 0,
    spotX: x,
    spotY: y,
    held: false,
    start: 0,
    splits: [],
    falls: 0,
    movedOn: 0,
    end: 0,
  };
}

export function press(ball: Ball): boolean {
  if (ball.mode !== 'rolling') return false;
  ball.held = true;
  ball.vx = 0;
  ball.vy = 0;
  return true;
}

export function putDown(ball: Ball): void {
  ball.held = false;
}

export function flick(ball: Ball, angle: number, power: number): boolean {
  if (ball.mode !== 'rolling') return false;
  const a = roundAngle(angle);
  const p = roundPower(power);
  const [ux, uy] = unitVector(a);
  const speed = 160 + 1390 * p;
  ball.vx = ux * speed;
  ball.vy = uy * speed;
  ball.spotX = ball.x;
  ball.spotY = ball.y;
  ball.held = false;
  return true;
}
