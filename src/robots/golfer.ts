import { flick, newBall, press } from '../sim/ball.ts';
import { roundAngle, roundPower } from '../sim/maths.ts';
import { step } from '../sim/step.ts';
import type { Ball, Course, Flick, SimEvent } from '../sim/types.ts';
import { gauss, seededRandom, type Random } from './random.ts';
import { walkMap, type WalkMap } from './walk.ts';

/** How good a robot's hands and eyes are. These are assumptions, not measurements of people. */
export interface Skill {
  readonly name: string;
  /** Spread of the direction in radians, and of the power as a share. */
  readonly direction: number;
  readonly power: number;
  /** Seconds it thinks before a flick. */
  readonly think: number;
  /** It can stop a ball that rolls slower than this. */
  readonly catches: number;
  /** Flicks it imagines: directions × powers. */
  readonly directions: number;
  readonly powers: number;
  /** The best few are imagined again this often with its own unsteady hand. */
  readonly tries: number;
  readonly keeps: number;
}

export const PRO: Skill = { name: 'pro', direction: 0.036, power: 0.07, think: 0.45, catches: 150, directions: 48, powers: 8, tries: 6, keeps: 10 };
export const TYPICAL: Skill = { name: 'typical', direction: 0.062, power: 0.11, think: 0.75, catches: 80, directions: 28, powers: 6, tries: 3, keeps: 6 };
export const BEGINNER: Skill = { name: 'beginner', direction: 0.1, power: 0.18, think: 1.15, catches: 40, directions: 16, powers: 5, tries: 1, keeps: 3 };
export const SKILLS = [PRO, TYPICAL, BEGINNER] as const;

/** A typical robot with about a third less error in its hands, for rule E. Everything else is the same. */
export const STEADY: Skill = { ...TYPICAL, name: 'steady', direction: 0.04, power: 0.07 };

/** A course with its walking distances, worked out once. */
export interface KnownCourse {
  readonly course: Course;
  readonly walks: readonly WalkMap[];
}

export const learnCourse = (course: Course): KnownCourse => ({ course, walks: course.map(walkMap) });

const TICK = 1 / 120;
/** Longest flick a robot imagines, in ticks. */
const LOOK_AHEAD = 480;
/** Walking speed that turns a distance into seconds. */
const WALK = 260;

const nearBowl = (course: Course, ball: Ball, radius: number): boolean => {
  const hole = course[ball.hole]!;
  return hole.bowl !== undefined && Math.hypot(ball.x - hole.cup[0], ball.y - hole.cup[1]) < radius;
};

/** Seconds a flick will probably cost from here. Lower is better. */
function cost(known: KnownCourse, from: Ball, t: number, angle: number, power: number): number {
  const { course } = known;
  const walk = known.walks[from.hole]!;
  const ball: Ball = { ...from, vx: 0, vy: 0, z: 0, vz: 0, mode: 'rolling', timer: 0, held: false, splits: [], falls: 0 };
  flick(ball, angle, power);
  const radius = course[from.hole]!.bowl?.radius ?? 0;
  let ticks = 0;
  while (ticks < LOOK_AHEAD) {
    step(ball, t + ticks, course);
    ticks++;
    if (ball.mode === 'falling' || ball.mode === 'holed') break;
    const slow = ball.mode === 'rolling' && ball.vx * ball.vx + ball.vy * ball.vy < 1600;
    if (slow && ticks > 6 && !nearBowl(course, ball, radius)) break;
  }
  if (ball.mode === 'holed') return ticks * TICK;
  if (ball.mode === 'falling') return ticks * TICK + 1.55 + walk.toCup(from.x, from.y) / WALK;
  return ticks * TICK + 1 + walk.toCup(ball.x, ball.y) / WALK;
}

/** Imagines many flicks, then tries the best few again with an unsteady hand. */
export function chooseFlick(known: KnownCourse, ball: Ball, t: number, skill: Skill, random: Random): { angle: number; power: number } {
  const [cx, cy] = known.course[ball.hole]!.cup;
  const straight = Math.atan2(cy - ball.y, cx - ball.x);
  const ideas: { seconds: number; angle: number; power: number }[] = [];
  const imagine = (angle: number, power: number) => ideas.push({ seconds: cost(known, ball, t, angle, power), angle, power });
  for (let i = 0; i < skill.directions; i++) {
    // Every third direction looks all the way round, the others stay near the line to the cup.
    const angle = straight + ((i + 0.5) / skill.directions - 0.5) * 2 * Math.PI * (i % 3 ? 0.42 : 1);
    for (let j = 0; j < skill.powers; j++) imagine(angle, 0.06 + (0.94 * (j + random())) / skill.powers);
  }
  imagine(straight, 0.5);
  ideas.sort((a, b) => a.seconds - b.seconds);

  let best = ideas[0]!;
  let bestSeconds = Infinity;
  for (const idea of ideas.slice(0, skill.keeps)) {
    let sum = idea.seconds * 0.3;
    for (let i = 0; i < skill.tries; i++) {
      const angle = idea.angle + skill.direction * gauss(random);
      sum += cost(known, ball, t, angle, idea.power * (1 + skill.power * gauss(random)));
    }
    const seconds = sum / (skill.tries + 0.3);
    if (seconds < bestSeconds) {
      bestSeconds = seconds;
      best = idea;
    }
  }
  return best;
}

export interface RobotRace {
  readonly flicks: Flick[];
  readonly ball: Ball;
  /** Race tick after the last one that ran. */
  readonly ticks: number;
}

export interface RobotOptions {
  /** Ball to start with, for a test of one hole. Otherwise a new race. */
  readonly ball?: Ball;
  readonly from?: number;
  /** Stop here even if the race goes on. */
  readonly until?: number;
  /** Stop when this hole is finished. */
  readonly onlyHole?: number;
  /** Sees every tick, for pictures and statistics. */
  readonly watch?: (ball: Ball, t: number, events: readonly SimEvent[]) => void;
}

/** One robot plays. The seed decides everything, so the same seed gives the same race. */
export function robotRace(known: KnownCourse, seed: number, skill: Skill, options: RobotOptions = {}): RobotRace {
  const { course } = known;
  const random = seededRandom(seed);
  const ball = options.ball ?? newBall(course);
  const flicks: Flick[] = [];
  // Each robot leans a little to one side for the whole race.
  const lean = skill.direction * 0.4 * gauss(random);
  const strength = 1 + skill.power * 0.5 * gauss(random);

  let t = options.from ?? 0;
  const until = options.until ?? 30_000;
  let ready = t + Math.round(120 * (0.35 + skill.think * (0.6 + 0.4 * random())));
  let plan: { pressed: number; at: number; angle: number; power: number } | null = null;
  const events: SimEvent[] = [];

  for (; t < until && ball.mode !== 'done'; t++) {
    if (plan && t >= plan.at) {
      const angle = roundAngle(plan.angle + lean + skill.direction * gauss(random));
      const power = roundPower(Math.max(0.02, plan.power * strength * (1 + skill.power * gauss(random))));
      // The time limit may have taken the ball out of its hand.
      if (ball.held) {
        flick(ball, angle, power);
        flicks.push([plan.pressed, t, angle, power]);
      }
      plan = null;
      ready = t + 12;
    }
    const slow = ball.vx * ball.vx + ball.vy * ball.vy < skill.catches * skill.catches;
    if (!plan && t >= ready && ball.mode === 'rolling' && !ball.held && slow && !nearBowl(course, ball, 205)) {
      const at = t + Math.max(10, Math.round(120 * skill.think * Math.exp(0.28 * gauss(random))));
      press(ball);
      plan = { pressed: t, at, ...chooseFlick(known, ball, at, skill, random) };
    }
    const hole = ball.hole;
    events.length = 0;
    step(ball, t, course, options.watch ? events : undefined);
    options.watch?.(ball, t, events);
    if (ball.mode === 'holed' && options.onlyHole === ball.hole) return { flicks, ball, ticks: t + 1 };
    if (ball.hole !== hole) ready = t + Math.round(120 * 0.18);
  }
  return { flicks, ball, ticks: t };
}
