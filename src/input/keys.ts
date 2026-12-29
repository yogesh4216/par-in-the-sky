import type { Ball, Hole } from '../sim/types.ts';

/** Degrees per second. The aim turns slowly at first, for small corrections, then faster. */
const SLOW = 18;
const FAST = 130;
const SPEED_UP = 0.9;
/** Seconds from no power to full power. After that the power goes down again. */
const CHARGE = 1.3;

/** Another way to play, for everybody who cannot swipe: arrow keys aim, holding the space bar gives power, letting go shoots. */
export class Keys {
  /** Somebody plays with the keys. */
  on = false;
  /** Radians between the way to the cup and the way the shot will go. */
  #aside = 0;
  #turn = 0;
  #turning = 0;
  #held: number | null = null;

  /** −1 turns left, 1 turns right, 0 stops. */
  turn(way: -1 | 0 | 1): void {
    this.on = true;
    if (way !== this.#turn) this.#turning = 0;
    this.#turn = way;
  }

  charge(): void {
    this.on = true;
    this.#held ??= 0;
  }

  /** Between 0 and 1 while the space bar is held, otherwise null. */
  get power(): number | null {
    if (this.#held === null) return null;
    const share = (this.#held / CHARGE) % 2;
    return share <= 1 ? share : 2 - share;
  }

  /** The way the shot goes, as a direction on the course. At first straight to the cup. */
  angle(ball: Ball, hole: Hole): number {
    return Math.atan2(hole.cup[1] - ball.y, hole.cup[0] - ball.x) + this.#aside;
  }

  /** The ball is on its way, or somebody else has it: the next aim starts from the cup again. */
  reset(): void {
    this.#held = null;
    this.#aside = 0;
  }

  update(dt: number): void {
    if (this.#held !== null) this.#held += dt;
    if (this.#turn === 0) return;
    this.#turning += dt;
    const speed = SLOW + (FAST - SLOW) * Math.min(1, this.#turning / SPEED_UP);
    this.#aside += (this.#turn * speed * dt * Math.PI) / 180;
  }
}
