/**
 * Physics maths. Browsers may round Math.sin, cos, pow and hypot differently,
 * so we use series here and only allowed Math functions.
 */

export type Point = readonly [x: number, y: number];

export function unitVector(angle: number): Point {
  const x = cos(angle);
  const y = sin(angle);
  const length = Math.sqrt(x * x + y * y);
  return [x / length, y / length];
}

export function roundAngle(angle: number): number {
  const pi = 3.141592653589793;
  const tau = pi * 2;
  let a = angle % tau;
  if (a > pi) a -= tau;
  if (a < -pi) a += tau;
  return Math.round(a * 1e4) / 1e4;
}

export function roundPower(power: number): number {
  return Math.round(Math.max(0, Math.min(1, power)) * 1e3) / 1e3;
}

function sin(x: number): number {
  const pi = 3.141592653589793;
  const tau = pi * 2;
  x = x % tau;
  if (x > pi) x -= tau;
  if (x < -pi) x += tau;

  if (x > pi / 2) x = pi - x;
  else if (x < -pi / 2) x = -pi - x;

  const x2 = x * x;
  // x - x^3/6 + x^5/120 - x^7/5040 + x^9/362880 - x^11/39916800 + x^13/6227020800
  return x * (1 - (x2 / 6) * (1 - (x2 / 20) * (1 - (x2 / 42) * (1 - (x2 / 72) * (1 - (x2 / 110) * (1 - x2 / 156))))));
}

function cos(x: number): number {
  const pi = 3.141592653589793;
  return sin(x + pi / 2);
}
