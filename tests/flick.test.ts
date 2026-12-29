import { describe, expect, it } from 'vitest';
import { flickPower, readFlick, type Sample } from '../src/input/flick.ts';
import { seededRandom } from '../src/robots/random.ts';

/** A made-up flick: the hand rests on the ball, then speeds up, crosses the ring and slows down. */
interface Movement {
  readonly angle: number;
  readonly reach: number;
  readonly rest: number;
  readonly time: number;
  readonly bend: number;
  /** When the first reading comes, as a share of the gap between two readings. */
  readonly offset: number;
}

/** The "minimum jerk" curve: how far a hand has moved after a share of its time. */
const eased = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
const farAt = (move: Movement, t: number) => move.reach * eased((t - move.rest) / move.time);

function readings(move: Movement, rate: number, ring: number): Sample[] {
  const samples: Sample[] = [[0, 400, 300]];
  const gap = 1000 / rate;
  for (let t = move.offset * gap; t <= move.rest + move.time + gap; t += gap) {
    const far = farAt(move, t);
    const side = (move.bend * far * far) / move.reach;
    // Browsers report half pixels at best, and only when something moved.
    const x = Math.round((400 + Math.cos(move.angle) * far - Math.sin(move.angle) * side) * 2) / 2;
    const y = Math.round((300 + Math.sin(move.angle) * far + Math.cos(move.angle) * side) * 2) / 2;
    const last = samples[samples.length - 1]!;
    if (t > 0 && (x !== last[1] || y !== last[2])) samples.push([t, x, y]);
    if (Math.hypot(x - 400, y - 300) >= ring) break;
  }
  return samples;
}

/** The real speed of the hand at the ring, from the movement itself. */
function trueSpeed(move: Movement, ring: number): number {
  let before = move.rest;
  let after = move.rest + move.time;
  for (let i = 0; i < 50; i++) {
    const middle = (before + after) / 2;
    if (farAt(move, middle) < ring) before = middle;
    else after = middle;
  }
  return (farAt(move, before + 0.05) - farAt(move, before - 0.05)) / 0.1;
}

function movements(count: number, ring: number): Movement[] {
  const random = seededRandom(4);
  return Array.from({ length: count }, () => ({
    angle: random() * 2 * Math.PI,
    reach: ring * (2.2 + 4 * random()),
    rest: 60 + random() * 300,
    time: 110 + random() * 170,
    bend: (random() - 0.5) * 0.12,
    offset: random(),
  }));
}

const p95 = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length * 0.95)]!;

describe.each([
  ['on a computer', 56, 760],
  ['on a phone', 34, 390],
])('reading a flick %s', (_, ring, stage) => {
  const moves = movements(1000, ring);
  const power = (motion: { speed: number }) => flickPower((motion.speed * 1000) / stage);
  const best = moves.map((move) => readFlick(readings(move, 1000, ring), ring));

  it.each([
    [125, 1, 0.05],
    [60, 1, 0.08],
  ])('at %i readings a second is like 1000: direction within %f degree, power within %f, for 95 of 100', (rate, degrees, share) => {
    const turn: number[] = [];
    const off: number[] = [];
    moves.forEach((move, i) => {
      const a = readFlick(readings(move, rate, ring), ring);
      const b = best[i]!;
      turn.push((Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)) * 180) / Math.PI);
      off.push(Math.abs(power(a) / power(b) - 1));
    });
    expect(p95(turn)).toBeLessThanOrEqual(degrees);
    expect(p95(off)).toBeLessThanOrEqual(share);
  });

  it.each([60, 125, 1000])('at %i readings a second: power within 0.06 of the real speed of the hand, for 95 of 100', (rate) => {
    const off = moves.map((move) => Math.abs(power(readFlick(readings(move, rate, ring), ring)) / power({ speed: trueSpeed(move, ring) }) - 1));
    expect(p95(off)).toBeLessThanOrEqual(0.06);
  });
});

describe('odd readings', () => {
  it('reads a steady movement exactly', () => {
    const samples: Sample[] = Array.from({ length: 12 }, (_, i) => [i * 8, 100 + i * 8 * 0.6, 100 + i * 8 * 0.8]);
    const motion = readFlick(samples, 45);
    expect(motion.x).toBeCloseTo(0.6, 6);
    expect(motion.y).toBeCloseTo(0.8, 6);
    expect(motion.speed).toBeCloseTo(1, 6);
  });

  it('survives two readings, equal times and a jump', () => {
    for (const samples of [[[0, 0, 0], [0, 60, 0]], [[0, 0, 0], [4, 900, 0]], [[0, 0, 0]], [[5, 1, 1], [5, 1, 1], [9, 50, 50]]] as Sample[][]) {
      const motion = readFlick(samples, 45);
      for (const value of [motion.x, motion.y, motion.speed]) expect(Number.isFinite(value)).toBe(true);
    }
  });

  it('has full power at 5.5 stage heights a second', () => {
    expect([flickPower(0), flickPower(-3), flickPower(5.5), flickPower(50)]).toEqual([0, 0, 1, 1]);
    expect(flickPower(1)).toBeCloseTo((1 / 5.5) ** 0.7, 12);
  });
});
