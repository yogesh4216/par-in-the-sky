import { describe, expect, it } from 'vitest';
import { raceFacts } from '../src/game/facts.ts';
import { Race, type Rival } from '../src/game/race.ts';
import { tipFor, wouldDrop } from '../src/game/tip.ts';
import { COURSE } from '../src/holes/index.ts';
import { learnCourse, robotRace, TYPICAL } from '../src/robots/golfer.ts';
import { seededRandom } from '../src/robots/random.ts';
import { playBack } from '../src/sim/record.ts';
import type { SimEvent } from '../src/sim/types.ts';

const known = learnCourse(COURSE);
const robots = Array.from({ length: 12 }, (_, i) => robotRace(known, 300 + i, TYPICAL));
const rivals: Rival[] = robots.map((robot, i) => ({ name: `Robot ${i}`, kind: 'robot', colour: i, flicks: robot.flicks, end: robot.ball.end }));

/** Plays a recorded race through the player's controls, the way the page does. */
function playByHand(race: Race, flicks: (typeof robots)[number]['flicks'], events?: SimEvent[]): void {
  let next = 0;
  while (!race.finished && race.tick < 30_000) {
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
    const straight = { hole: 0, holeStart: 0, tick: 0, x: 130, y: 310, angle: 0, power: 0.5 };
    const tooFarRight = { ...straight, angle: (12 * Math.PI) / 180 };
    expect(wouldDrop(straight, COURSE, 0, 1)).toBe(true);
    expect(wouldDrop(tooFarRight, COURSE, 0, 1)).toBe(false);
    expect(tipFor([tooFarRight, tooFarRight, straight], COURSE)).toBe('Tip: aim a little more to the left. That would have saved 2 of your 2 misses.');
    expect(tipFor([straight], COURSE)).toBe('Every shot went in. Perfect!');
  });
});
