import { flick, newBall, press, putDown } from './ball.ts';
import { step } from './step.ts';
import type { Ball, Course, Flick, SimEvent } from './types.ts';

export interface Playback {
  ball: Ball;
  flicks: readonly Flick[];
  next: number;
}

/**
 * Pack flicks into a short text string.
 * Each flick is delta-encoded as base-36 tokens:
 *   (pressed - prevTick),(released - pressed),(round(angle*1e4)),(power==-1 ? -1 : round(power*1e3))
 * joined by ';'.
 */
export function pack(flicks: readonly Flick[]): string {
  if (flicks.length === 0) return '';
  let prev = 0;
  const parts: string[] = [];
  for (let i = 0; i < flicks.length; i++) {
    const f = flicks[i]!;
    const pressed = f[0];
    const released = f[1];
    const angleInt = Math.round(f[2] * 1e4);
    const powerInt = f[3] === -1 ? -1 : Math.round(f[3] * 1e3);
    const dp = pressed - prev;
    const dr = released - pressed;
    prev = released;
    parts.push(`${dp.toString(36)},${dr.toString(36)},${angleInt.toString(36)},${powerInt.toString(36)}`);
  }
  return parts.join(';');
}

export function unpack(text: string): Flick[] {
  if (text === '') return [];
  const items = text.split(';');
  const flicks: Flick[] = [];
  let prev = 0;
  for (let i = 0; i < items.length; i++) {
    const tokens = items[i]!.split(',');
    const dp = parseInt(tokens[0]!, 36);
    const dr = parseInt(tokens[1]!, 36);
    const angleInt = parseInt(tokens[2]!, 36);
    const powerInt = parseInt(tokens[3]!, 36);
    const pressed = prev + dp;
    const released = pressed + dr;
    prev = released;
    const angle = angleInt / 1e4;
    const power = powerInt === -1 ? -1 : powerInt / 1e3;
    flicks.push([pressed, released, angle, power]);
  }
  return flicks;
}

export function startPlayback(flicks: readonly Flick[], course: Course): Playback {
  return {
    ball: newBall(course),
    flicks,
    next: 0,
  };
}

/**
 * Advance playback by one tick.
 * Within one tick: first the release, then the press, then the physics.
 */
export function stepPlayback(playback: Playback, t: number, course: Course, events?: SimEvent[]): void {
  const { ball, flicks } = playback;
  let next = playback.next;

  // Release any flick whose release tick is t (and which has already been pressed, or is currently active).
  while (next < flicks.length && flicks[next]![1] === t) {
    const f = flicks[next]!;
    if (f[3] === -1) {
      putDown(ball);
    } else {
      flick(ball, f[2], f[3]);
    }
    next++;
  }
  playback.next = next;

  // Press for the next flick if its press tick is t.
  if (next < flicks.length && flicks[next]![0] === t) {
    press(ball);
  }

  step(ball, t, course, events);
}

export function playBack(flicks: readonly Flick[], course: Course): Ball {
  const playback = startPlayback(flicks, course);
  for (let t = 0; t < 200_000 && playback.ball.mode !== 'done'; t++) {
    stepPlayback(playback, t, course);
  }
  return playback.ball;
}
