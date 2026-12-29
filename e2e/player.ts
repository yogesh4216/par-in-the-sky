import type { CDPSession, Page } from '@playwright/test';
import { flickPower } from '../src/input/flick.ts';
import { COURSE } from '../src/holes/index.ts';
import { chooseFlick, learnCourse, TYPICAL, type Skill } from '../src/robots/golfer.ts';
import { gauss, seededRandom } from '../src/robots/random.ts';
import { newBall } from '../src/sim/ball.ts';
import type { Ball } from '../src/sim/types.ts';

const known = learnCourse(COURSE);

/** What the test sees of the running game. */
interface Seen {
  readonly phase: string;
  readonly tick: number;
  readonly sliding: boolean;
  readonly ball: Ball;
  readonly x: number;
  readonly y: number;
  readonly upright: boolean;
  readonly ring: number;
  readonly height: number;
  readonly shots: number;
}

const look = (page: Page): Promise<Seen | null> => page.evaluate(() => {
  const { game } = (window as unknown as { parInTheSky: { game: any } }).parInTheSky;
  const { me, tick, shots } = game.race;
  if (!me) return null;
  const box = game.stage.canvas.getBoundingClientRect();
  const [x, y] = game.stage.place(me);
  const { scale, upright } = game.stage.frame;
  return {
    phase: game.phase, tick, sliding: game.stage.sliding, ball: { ...me, splits: [...me.splits] }, x: x + box.left, y: y + box.top,
    upright, ring: Math.max(30, Math.min(60, 62 * scale)), height: Math.min(box.width, box.height), shots,
  };
});

/** A hand on the real page: a mouse, or a finger where the page has touch. */
export class Hand {
  readonly #page: Page;
  #touch: CDPSession | null = null;

  constructor(page: Page) {
    this.#page = page;
  }

  async #move(kind: 'down' | 'move' | 'up', x: number, y: number): Promise<void> {
    if (this.#touch) {
      const type = ({ down: 'touchStart', move: 'touchMove', up: 'touchEnd' } as const)[kind];
      await this.#touch.send('Input.dispatchTouchEvent', { type, touchPoints: kind === 'up' ? [] : [{ x, y }] });
    } else if (kind === 'down') {
      await this.#page.mouse.move(x, y);
      await this.#page.mouse.down();
    } else if (kind === 'move') await this.#page.mouse.move(x, y);
    else await this.#page.mouse.up();
  }

  /** Presses, speeds up, crosses the ring at `speed` pixels per millisecond and slows down, like a real hand. */
  async flick(x: number, y: number, dx: number, dy: number, speed: number, ring: number, rest = 60): Promise<void> {
    if (this.#touch === null && (await this.#page.evaluate(() => navigator.maxTouchPoints > 0))) this.#touch = await this.#page.context().newCDPSession(this.#page);
    await this.#move('down', x, y);
    await this.#page.waitForTimeout(rest);
    const time = 130;
    const length = Math.max(ring * 1.6, (speed * time) / 1.6);
    const began = performance.now();
    for (;;) {
      const share = Math.min(1, (performance.now() - began) / time);
      const way = length * share ** 3 * (10 - 15 * share + 6 * share * share);
      await this.#move('move', x + dx * way, y + dy * way);
      if (share >= 1) break;
    }
    await this.#move('up', x + dx * length, y + dy * length);
  }

  /** Starts the game the way a visitor does: swipe the ball on the start lane to the flag. */
  async start(): Promise<void> {
    const lane = (await this.#page.locator('.lane').boundingBox())!;
    await this.flick(lane.x + 50, lane.y + 46, 1, 0, 1.2, 34);
    await this.#page.waitForFunction(() => (window as any).parInTheSky.game.phase === 'race', null, { timeout: 8000 });
  }

  /** Plays with the eyes and the hands of a robot golfer until the end card is there. Returns the number of flicks. */
  async play(seed: number, skill: Skill = TYPICAL, until: (seen: Seen) => boolean = () => false): Promise<number> {
    const random = seededRandom(seed);
    for (;;) {
      const seen = await look(this.#page);
      if (!seen || seen.phase !== 'race' || until(seen)) return seen?.shots ?? 0;
      const { ball } = seen;
      const bowl = COURSE[ball.hole]!.bowl;
      const inBowl = bowl && Math.hypot(ball.x - COURSE[ball.hole]!.cup[0], ball.y - COURSE[ball.hole]!.cup[1]) < bowl.radius - 10;
      if (ball.mode !== 'rolling' || seen.sliding || inBowl || Math.hypot(ball.vx, ball.vy) > 70) {
        await this.#page.waitForTimeout(40);
        continue;
      }
      const idea = chooseFlick(known, { ...newBall(COURSE), ...ball, held: false }, seen.tick + 60, skill, random);
      const angle = idea.angle + skill.direction * 0.6 * gauss(random);
      const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
      // The speed of the hand that gives the wanted power.
      let [slow, fast] = [0, 30];
      for (let i = 0; i < 30; i++) {
        const middle = (slow + fast) / 2;
        if (flickPower((middle * 1000) / seen.height) < idea.power) slow = middle;
        else fast = middle;
      }
      await this.flick(seen.x, seen.y, seen.upright ? cy : cx, seen.upright ? -cx : cy, slow, seen.ring);
      await this.#page.waitForTimeout(50);
    }
  }
}
