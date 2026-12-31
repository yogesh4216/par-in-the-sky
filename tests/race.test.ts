import { describe, expect, it } from 'vitest';
import { raceFacts } from '../src/game/facts.ts';
import { Race, RACE_LIMIT, type Rival, type Runner } from '../src/game/race.ts';
import { tipFor, wouldDrop } from '../src/game/tip.ts';
import { COURSE } from '../src/holes/index.ts';
import { BEGINNER, learnCourse, robotRace, TYPICAL } from '../src/robots/golfer.ts';
import { seededRandom } from '../src/robots/random.ts';
import { playBack } from '../src/sim/record.ts';
import type { Flick, Mode, SimEvent } from '../src/sim/types.ts';

const known = learnCourse(COURSE);
const robots = Array.from({ length: 12 }, (_, i) => robotRace(known, 300 + i, TYPICAL));
const rivals: Rival[] = robots.map((robot, i) => ({ name: `Robot ${i}`, kind: 'robot', colour: i, flicks: robot.flicks, end: robot.ball.end }));

/** Plays a recorded race through the player's controls, the way the page does. */
function playByHand(race: Race, flicks: (typeof robots)[number]['flicks'], events?: SimEvent[]): void {
  let next = 0;
  while (!race.over && race.tick < 30_000) {
    const flick = flicks[next];
    if (flick && race.tick === flick[0]) race.press();
    if (flick && race.tick === flick[1]) {
      race.flick(flick[2], flick[3]);
      next++;
    }
    race.advance(events);
  }
}

describe('a race', () => {
  it('records the player so that the recording ends on the same tick', () => {
    for (const robot of robots) {
      const race = new Race(COURSE, [], true);
      playByHand(race, robot.flicks);
      expect(race.flicks).toEqual(robot.flicks);
      expect(race.me!.end).toBe(robot.ball.end);
      expect(playBack(race.flicks, COURSE).end).toBe(race.me!.end);
    }
  });

  it('ranks the player among all balls', () => {
    const race = new Race(COURSE, rivals.slice(1), true);
    expect(race.rank()).toMatchObject({ place: 1, of: 12, robots: 11 });
    playByHand(race, robots[0]!.flicks);
    while (!race.crowdDone) race.advance();
    const faster = robots.slice(1).filter((robot) => robot.ball.end < robots[0]!.ball.end).length;
    expect(race.rank().place).toBe(1 + faster);
  });

  it('keeps the name on the ball ahead while that ball jumps', () => {
    // Found by Junie on December 31. Three balls on hole 3, the one with the ramp: the player, a ball ahead, and one that is further away.
    const race = new Race(COURSE, [rivals[0]!, rivals[1]!], true);
    const [near, far] = race.runners as [Runner, Runner];
    Object.assign(race.me!, { hole: 2, x: 120 });
    Object.assign(near.playback.ball, { hole: 2, x: 200 });
    Object.assign(far.playback.ball, { hole: 2, x: 300 });
    const ahead = (mode: Mode) => {
      near.playback.ball.mode = mode;
      return race.rank().ahead!.name;
    };
    expect(ahead('rolling')).toBe(near.name);
    expect(ahead('air')).toBe(near.name);
    expect(ahead('falling')).toBe(far.name);
    expect(ahead('holed')).toBe(far.name);
  });

  it('is over after two minutes, but not for a ball that is already in the last cup', () => {
    const nobody = new Race(COURSE, [], true);
    playByHand(nobody, []);
    expect([nobody.finished, nobody.tick, nobody.me!.mode]).toEqual([false, RACE_LIMIT, 'rolling']);

    // A robot that thinks for a long time, and whose last ball drops half a second before the end.
    const slow = { ...BEGINNER, think: 4 };
    let seed = 1;
    let robot = robotRace(known, seed, slow);
    const lastCup = () => robot.ball.splits.at(-1)!;
    while (lastCup() >= RACE_LIMIT || lastCup() < RACE_LIMIT - 80) robot = robotRace(known, ++seed, slow);
    const race = new Race(COURSE, [], true);
    playByHand(race, robot.flicks);
    expect([race.finished, race.me!.splits.length, race.me!.end]).toEqual([true, 9, robot.ball.end]);
  });

  it('puts the ball down again without a shot, and ignores a flick after the ball is gone', () => {
    const race = new Race(COURSE, [], true);
    race.press();
    race.advance();
    expect(race.me!.held).toBe(true);
    race.drop();
    race.advance();
    expect([race.me!.held, race.shots, race.flicks]).toEqual([false, 0, [[0, 1, 0, -1]]]);
    race.press();
    race.flick(0, 0.4);
    race.advance();
    race.advance();
    expect([race.shots, race.flicks.length]).toEqual([1, 2]);
    // Second flick of the same press: nothing is held any more.
    race.flick(1, 1);
    race.advance();
    expect([race.shots, race.flicks.length]).toEqual([1, 2]);
  });

  it('says that the ball is gone as soon as the hand has shot, not only when the shot counts', () => {
    const race = new Race(COURSE, [], true);
    race.press();
    expect(race.leaving).toBe(false);
    race.flick(0, 0.5);
    expect(race.leaving).toBe(true);
    race.advance();
    expect([race.me!.held, race.leaving, race.shots]).toEqual([true, true, 0]);
    race.advance();
    expect([race.me!.held, race.leaving, race.shots]).toEqual([false, false, 1]);
  });

  it('cannot press a ball that flies, and drops the flick that follows', () => {
    const race = new Race(COURSE, [], true);
    race.me!.mode = 'falling';
    race.me!.timer = 60;
    race.press();
    race.flick(0, 1);
    race.advance();
    race.advance();
    expect([race.shots, race.flicks.length]).toEqual([0, 0]);
  });
});

describe('clumsy hands', () => {
  /** Presses at any time, holds for a moment or for ever, flicks anywhere, sometimes several times between two frames. */
  function clumsyRace(seed: number): Race {
    const random = seededRandom(seed);
    const race = new Race(COURSE, [], true);
    let holding = false;
    while (!race.finished && race.tick < 30_000) {
      if (!holding && random() < 0.02) {
        race.press();
        holding = true;
      } else if (holding && random() < (seed % 3 ? 0.03 : 0.0004)) {
        if (random() < 0.8) race.flick((random() - 0.5) * 6.28, random());
        else race.drop();
        holding = false;
        if (random() < 0.2) {
          race.press();
          race.flick(random(), random());
        }
      }
      race.advance();
    }
    return race;
  }

  it('still leave a recording that ends on the same tick', () => {
    let taken = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const race = clumsyRace(seed);
      const again = playBack(race.flicks, COURSE);
      expect([seed, again.end, again.splits]).toEqual([seed, race.me!.end, race.me!.splits]);
      taken += race.flicks.filter((flick) => flick[3] < 0).length;
    }
    expect(taken).toBeGreaterThan(100);
  });

  it('can be repeated in another window from what the hand did', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const race = clumsyRace(seed);
      const copy = new Race(COURSE, [], true);
      let next = 0;
      while (!copy.finished && copy.tick < 30_000) {
        while (race.acts[next]?.[0] === copy.tick) copy.repeat(race.acts[next++]!);
        copy.advance();
      }
      expect([seed, copy.me!.end, copy.flicks]).toEqual([seed, race.me!.end, race.flicks]);
    }
  });
});

describe('facts and tip', () => {
  /** A flick on hole 1 that goes in. The hole ends when the time is up, so there is time for everything. */
  const straight = { hole: 0, holeStart: 0, holeEnd: 2400, tick: 0, x: 130, y: 310, angle: 0, power: 0.5, missed: false };

  it('counts what happened from the recording alone', () => {
    for (const robot of robots) {
      const facts = raceFacts(robot.flicks, COURSE);
      expect(facts.shots).toHaveLength(robot.flicks.length);
      expect(facts.holes).toHaveLength(9);
      expect(facts.holes.reduce((sum, hole) => sum + hole.falls.length, 0)).toBe(robot.ball.falls);
      expect(facts.holes.reduce((sum, hole) => sum + hole.ticks, 0) + 9 * 84).toBe(robot.ball.end);
    }
  });

  it('names a change that really drops the balls', () => {
    const tooFarRight = { ...straight, angle: (12 * Math.PI) / 180, missed: true };
    expect(wouldDrop(straight, COURSE, 0, 1)).toBe(true);
    expect(wouldDrop(tooFarRight, COURSE, 0, 1)).toBe(false);
    expect(tipFor([tooFarRight, tooFarRight, straight], COURSE)).toBe('Tip: aim a little more to the left. That would have saved 2 of your 2 misses.');
    expect(tipFor([straight], COURSE)).toBe('Every shot went in. Perfect!');
  });

  it('counts every flick that did not put the ball into the cup as a miss', () => {
    for (const robot of robots) {
      const { shots, holes } = raceFacts(robot.flicks, COURSE);
      const dropped = holes.filter((hole) => !hole.movedOn).length;
      expect(shots.filter((shot) => shot.missed)).toHaveLength(shots.length - dropped);
      expect(tipFor(shots, COURSE)).toContain(` ${shots.length - dropped} `);
    }
  });

  it('tells somebody who catches the ball too early to let it roll', () => {
    // Three flicks on hole 1. Without the hand, the first ball would be in at tick 302 and the second one at 235. The third one is in at 310.
    const { shots } = raceFacts([[10, 20, 0, 0.45], [65, 85, 0, 0.3], [130, 150, 0, 0.1]], COURSE);
    expect(shots.map((shot) => [shot.missed, shot.holeEnd])).toEqual([[true, 310], [true, 310], [false, 310]]);
    expect(tipFor(shots, COURSE)).toBe('Tip: let the ball roll longer. That would have saved 2 of your 2 misses.');
  });

  it('does not tell somebody to wait who was faster without waiting', () => {
    // The same two balls, but this time the third one is in at tick 226.
    const { shots } = raceFacts([[10, 20, 0, 0.45], [65, 85, 0, 0.3], [130, 150, 0, 0.2]], COURSE);
    expect(shots.map((shot) => [shot.missed, shot.holeEnd])).toEqual([[true, 226], [true, 226], [false, 226]]);
    expect(tipFor(shots, COURSE)).toBe('Tip: swipe a little harder. That would have saved 2 of your 2 misses.');
  });

  it('does not count a ball that would only have been in at the same moment', () => {
    // Without the hand, this ball is in at tick 302.
    const caught = { ...straight, tick: 20, power: 0.45, missed: true };
    expect(wouldDrop({ ...caught, holeEnd: 303 }, COURSE, 0, 1)).toBe(true);
    expect(wouldDrop({ ...caught, holeEnd: 302 }, COURSE, 0, 1)).toBe(false);
  });

  it('counts a ball that only had to roll on for nothing but that', () => {
    // Both would also have dropped with another aim. That was not the mistake.
    const caught = { ...straight, missed: true };
    const tooFarRight = { ...caught, angle: (12 * Math.PI) / 180 };
    expect(tipFor([caught, caught, tooFarRight, tooFarRight, tooFarRight], COURSE)).toBe('Tip: aim a little more to the left. That would have saved 3 of your 5 misses.');
    expect(tipFor([caught, caught, caught, tooFarRight, tooFarRight], COURSE)).toBe('Tip: let the ball roll longer. That would have saved 3 of your 5 misses.');
  });

  it('knows nothing that comes after the end of a race that was stopped', () => {
    // Nobody touches the ball for nearly two minutes. The only flick comes ten ticks before the end, and the ball would be in at tick 105 after it.
    const late: Flick[] = [[RACE_LIMIT - 40, RACE_LIMIT - 10, 0, 0.7]];
    expect(raceFacts(late, COURSE).ball.splits[5]).toBe(RACE_LIMIT + 105);
    const { shots, holes } = raceFacts(late, COURSE, RACE_LIMIT);
    expect(holes.map((hole) => hole.movedOn)).toEqual([true, true, true, true, true]);
    expect(shots.map((shot) => [shot.hole, shot.missed, shot.holeEnd])).toEqual([[5, true, RACE_LIMIT]]);
    expect(tipFor(shots, COURSE)).toBe('You missed only once.');
  });

  it('does not praise somebody who never swiped', () => {
    // Found by Junie on December 31. Two minutes of tapping: the ball is pressed and put down again, on six holes.
    const taps: Flick[] = Array.from({ length: 60 }, (_, i) => [i * 240 + 10, i * 240 + 20, 0, -1]);
    const { shots, holes } = raceFacts(taps, COURSE, RACE_LIMIT);
    expect(shots).toEqual([]);
    expect(holes.map((hole) => hole.movedOn)).toEqual([true, true, true, true, true]);
    expect(tipFor(shots, COURSE)).toBe('Tip: swipe your ball to the flag. A tap does not move it.');
  });

  it('claims nothing about misses that no small change would have saved', () => {
    const wild = { ...straight, angle: Math.PI, power: 1, missed: true };
    expect(tipFor([wild, wild], COURSE)).toBe('You missed 2 times. No single change would have helped more than once.');
    expect(tipFor([wild, straight], COURSE)).toBe('You missed only once.');
  });
});
