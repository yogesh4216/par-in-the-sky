import { expect, test } from 'vitest';
import { newDay, type SavedRace } from '../src/day/day.ts';
import { ROBOTS } from '../src/day/robots.ts';
import { COURSE, COURSE_VERSION } from '../src/holes/index.ts';
import { playBack, unpack } from '../src/sim/record.ts';
import { describeDay, measureDay } from '../tools/lab/day.ts';

/** Recorded races whose split times and falls are known from playing them back here. */
const race = (i: number): SavedRace => ({ name: `Player ${i}`, at: i, end: ROBOTS[i]!.end, flicks: ROBOTS[i]!.flicks, course: COURSE_VERSION });
const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]!;

test('a day with known races gives the right report', () => {
  const numbers = [4, 11, 17, 23, 42];
  const balls = numbers.map((i) => playBack(unpack(ROBOTS[i]!.flicks), COURSE));
  const report = measureDay({ ...newDay(Date.UTC(2027, 0, 5, 9), false), races: numbers.map(race), left: [0, 0, 2, 0, 0, 0, 0, 0, 0] }, COURSE, COURSE_VERSION);
  expect([report.visitors, report.finished, report.walkedAway, report.otherCourse]).toEqual([5, 5, 2, 0]);
  expect(report.seconds).toBe(middle(balls.map((ball) => ball.end)) / 120);
  report.holes.forEach((hole, i) => {
    const ticks = balls.map((ball) => ball.splits[i]! - (i === 0 ? 0 : ball.splits[i - 1]! + 84));
    expect([hole.hole, hole.visitors, hole.seconds]).toEqual([i + 1, 5, middle(ticks) / 120]);
    expect(hole.movedOn).toBe(ticks.filter((n) => n >= 2400).length / 5);
  });
  // Two people left on hole 3, so it is the worst hole whatever else happened.
  expect(report.worst[0].hole).toBe(3);
  expect(describeDay(report)).toContain('Day of 2027-01-05. People, not robots.');
});

test('races from another course and unfinished races are told apart', () => {
  const races = [race(4), { ...race(11), course: 'older' }, { ...race(17), end: 0, flicks: ROBOTS[17]!.flicks.split(';').slice(0, 3).join(';') }];
  const report = measureDay({ ...newDay(0, false), races }, COURSE, COURSE_VERSION);
  expect([report.visitors, report.finished, report.otherCourse]).toEqual([2, 1, 1]);
  expect(describeDay(report)).toContain('1 race is left out');
});

test('a race that was stopped counts only for the holes that the visitor has seen', () => {
  // This visitor never touched the ball: five holes of 20 seconds, and on the sixth the two minutes were over.
  const report = measureDay({ ...newDay(0, false), races: [{ ...race(4), end: 0, flicks: '' }] }, COURSE, COURSE_VERSION);
  expect(report.holes.map((hole) => hole.visitors)).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0]);
  expect(report.holes.map((hole) => hole.movedOn)).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0]);
});

test('an empty day gives a report without numbers instead of a crash', () => {
  const text = describeDay(measureDay(newDay(0, false), COURSE, COURSE_VERSION));
  expect(text).toContain('0 races: 0 finished');
  expect(text).not.toContain('NaN');
});
