import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import reference from '../docs/reference-shots.json' with { type: 'json' };
import original from '../src/selftest/original-holes.json' with { type: 'json' };
import { seededRandom } from '../src/robots/random.ts';
import { flick, newBall, press, putDown } from '../src/sim/ball.ts';
import { roundAngle, roundPower, unitVector } from '../src/sim/maths.ts';
import { pack, playBack, startPlayback, stepPlayback, unpack } from '../src/sim/record.ts';
import { step } from '../src/sim/step.ts';
import type { Ball, Course, Flick } from '../src/sim/types.ts';

// The reference shots belong to the nine original holes, so they never run against src/holes.
const course = original as unknown as Course;
const shots = reference.shots;
const races = reference.races.map((race) => ({ ...race, flicks: race.flicks as unknown as Flick[] }));

function ballAt(hole: number, x: number, y: number, start: number): Ball {
  return { ...newBall(course), hole, x, y, spotX: x, spotY: y, start, splits: [] };
}

/** Runs one flick until the ball is in the cup, falls or lies still. */
function run(ball: Ball, from: number, limit = 2600): { result: string; ticks: number } {
  for (let ticks = 1; ticks <= limit; ticks++) {
    step(ball, from + ticks - 1, course);
    if (ball.mode === 'holed') return { result: 'cup', ticks };
    if (ball.mode === 'falling') return { result: 'fall', ticks };
    if (ball.mode === 'rolling' && ball.vx === 0 && ball.vy === 0 && ticks > 6) return { result: 'rest', ticks };
  }
  return { result: 'moving', ticks: limit };
}

describe('reference shots', () => {
  it('holds 63 shots and 3 races', () => {
    expect(shots).toHaveLength(63);
    expect(races).toHaveLength(3);
  });

  it.each(shots.map((shot, index) => [index + 1, shot] as const))('shot %i ends like the prototype', (_, shot) => {
    const ball = ballAt(shot.hole - 1, shot.x, shot.y, shot.startTick);
    expect(flick(ball, shot.angle, shot.power)).toBe(true);
    const { result, ticks } = run(ball, shot.startTick);
    expect(result).toBe(shot.result);
    expect(Math.abs(ticks - shot.ticks)).toBeLessThanOrEqual(2);
    expect(Math.hypot(ball.x - shot.endX, ball.y - shot.endY)).toBeLessThanOrEqual(1);
  });

  it.each(races)('the race of the $who robot ends on the same tick', (race) => {
    const ball = playBack(race.flicks, course);
    expect(ball.mode).toBe('done');
    expect(ball.end).toBe(race.endTick);
    expect(ball.splits).toEqual(race.splits);
    expect(ball.falls).toBe(race.falls);
  });
});

describe('any flick', () => {
  it('10,000 random flicks end in the cup, at rest or back on their spot, without invalid numbers', () => {
    const random = seededRandom(20261229);
    const seen: Record<string, number> = {};
    for (let i = 0; i < 10_000; i++) {
      const hole = Math.floor(random() * 9);
      const [x, y] = course[hole]!.tee;
      const from = Math.floor(random() * 9000);
      const ball = ballAt(hole, x, y, from);
      flick(ball, roundAngle((random() * 2 - 1) * Math.PI), roundPower(random()));
      const { result } = run(ball, from);
      seen[result] = (seen[result] ?? 0) + 1;
      expect(result).not.toBe('moving');
      if (result === 'fall') {
        expect(ball.falls).toBe(1);
        for (let t = 0; t < 66; t++) step(ball, from, course);
        expect([ball.mode, ball.x, ball.y]).toEqual(['rolling', x, y]);
      }
      for (const value of [ball.x, ball.y, ball.vx, ball.vy, ball.z, ball.vz]) expect(Number.isFinite(value)).toBe(true);
    }
    expect(seen.cup).toBeGreaterThan(20);
    expect(seen.fall).toBeGreaterThan(500);
    expect(seen.rest).toBeGreaterThan(500);
  });

  it('a ball left alone is moved on after 20 seconds, on every hole, and the race ends', () => {
    const ball = newBall(course);
    let t = 0;
    for (; t < 30_000 && ball.mode !== 'done'; t++) step(ball, t, course);
    expect(ball.movedOn).toBe(9);
    expect(ball.splits[0]).toBe(2400);
    // After the limit: 84 ticks to the next tee, then the next 20 seconds begin.
    expect(ball.splits[1]).toBe(2400 + 84 + 2400);
    expect(ball.end).toBe(9 * (2400 + 84));
  });
});

describe('pressing and flicking', () => {
  it('holds a moving ball still, and a flick makes this place its spot', () => {
    const ball = newBall(course);
    flick(ball, 0, 0.5);
    for (let t = 0; t < 30; t++) step(ball, t, course);
    expect(ball.x).toBeGreaterThan(200);
    expect(press(ball)).toBe(true);
    const x = ball.x;
    for (let t = 30; t < 90; t++) step(ball, t, course);
    expect([ball.x, ball.vx, ball.held]).toEqual([x, 0, true]);
    flick(ball, 0.1, 0.4);
    expect([ball.spotX, ball.held]).toEqual([x, false]);
  });

  it('putting the ball down shoots nothing', () => {
    const ball = newBall(course);
    press(ball);
    putDown(ball);
    for (let t = 0; t < 60; t++) step(ball, t, course);
    expect([ball.x, ball.y, ball.held]).toEqual([130, 310, false]);
  });

  it('refuses a ball that is in the air, falling or in the cup', () => {
    for (const mode of ['air', 'falling', 'holed', 'done'] as const) {
      const ball = { ...newBall(course), mode };
      expect(press(ball)).toBe(false);
      expect(flick(ball, 0, 1)).toBe(false);
      expect([ball.vx, ball.vy, ball.held]).toEqual([0, 0, false]);
    }
  });
});

describe('recordings', () => {
  it('survive packing', () => {
    for (const race of races) expect(unpack(pack(race.flicks))).toEqual(race.flicks);
    const putDownOnly: Flick[] = [[10, 20, 0, -1], [30, 41, -3.1416, 0], [14_000, 14_400, 3.1416, 1]];
    expect(unpack(pack(putDownOnly))).toEqual(putDownOnly);
    expect(unpack(pack([]))).toEqual([]);
  });

  it('take about 200 bytes', () => {
    for (const race of races) expect(pack(race.flicks).length).toBeLessThan(400);
  });

  it('stepped one tick at a time give the same race', () => {
    for (const race of races) {
      const playback = startPlayback(race.flicks, course);
      for (let t = 0; t < 20_000 && playback.ball.mode !== 'done'; t++) stepPlayback(playback, t, course);
      expect(playback.ball.end).toBe(race.endTick);
    }
  });
});

describe('the maths of the simulation', () => {
  it('has a sine and cosine within 1e-8', () => {
    for (let i = -1000; i <= 1000; i++) {
      const angle = (i / 1000) * Math.PI;
      const [x, y] = unitVector(angle);
      expect(Math.abs(x - Math.cos(angle))).toBeLessThan(1e-8);
      expect(Math.abs(y - Math.sin(angle))).toBeLessThan(1e-8);
    }
  });

  it('rounds angles to 4 decimals within half a turn, and power to 3 decimals from 0 to 1', () => {
    expect(roundAngle(0.123456)).toBe(0.1235);
    expect(roundAngle(7)).toBe(Math.round((7 - 2 * Math.PI) * 1e4) / 1e4);
    expect(roundAngle(-4)).toBe(Math.round((2 * Math.PI - 4) * 1e4) / 1e4);
    expect(roundPower(0.12345)).toBe(0.123);
    expect([roundPower(-2), roundPower(9)]).toEqual([0, 1]);
  });

  // Browsers may round other functions differently, and then a recorded race would end differently.
  it('uses only allowed functions, no clock and no chance', () => {
    const folder = join(import.meta.dirname, '../src/sim');
    const allowed = new Set(['sqrt', 'abs', 'min', 'max', 'floor', 'round']);
    for (const file of readdirSync(folder)) {
      const code = readFileSync(join(folder, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      for (const [, name] of code.matchAll(/\bMath\s*\.\s*(\w+)/g)) expect(allowed, `${file} uses Math.${name}`).toContain(name);
      expect(code, `${file} takes Math apart`).not.toMatch(/\bMath\b(?!\s*\.\s*\w)|\*\*/);
      expect(code, `${file} uses a clock, chance or the page`).not.toMatch(/\bDate\b|performance|\bwindow\b|\bdocument\b|crypto/);
    }
  });
});
