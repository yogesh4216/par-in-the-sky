import type { Race, Runner } from '../game/race.ts';
import { cupRadius } from '../sim/step.ts';
import type { Ball, Course } from '../sim/types.ts';
import { BALL_RADIUS, drawBall, lift, paintSprites, spriteFor, type Sprites } from './balls.ts';
import { INK, SUN } from './colours.ts';
import type { Effects } from './effects.ts';
import { stageFrame, type Area, type Frame } from './frame.ts';
import { drawFlag, drawHoleLive } from './hole.ts';
import { drawIsland, islandArea } from './island.ts';
import { density } from './pace.ts';
import { makeSky, type Sky } from './sky.ts';

const TURN = Math.PI * 2;
/** Seconds for one hole to slide out and the next one in. */
const SLIDE = 0.42;
const SMALL = '"Barlow Condensed", "Arial Narrow", sans-serif';
/** Pictures between two holes that are painted ahead of time. */
const AHEAD = 10;

/** A hole painted once, and where it goes on the screen. */
interface Island extends Area {
  readonly image: HTMLCanvasElement;
}

/** What the player's hand is doing, for the picture. */
export interface HandView {
  /** Where the ball is held, with the ring that sets it free. */
  readonly press: { readonly x: number; readonly y: number; readonly ring: number } | null;
  /** Direction and power of somebody who plays with the keys. */
  readonly aim: { readonly angle: number; readonly power: number | null } | null;
  /** Show the "You" tag and the moving hint: until the first shot. */
  readonly hint: boolean;
}

/** The big picture: one hole, the balls on it and everything around the player's ball. */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  readonly #pen: CanvasRenderingContext2D;
  readonly #course: Course;
  /** Set when the visitor asked for less motion: nothing slides, waves or drifts. */
  calm = false;
  width = 1;
  height = 1;
  frame: Frame;
  #density = 1;
  /** Share of the full resolution. Slow computers get less. */
  #sharpness = 1;
  #sky: Sky | null = null;
  #islands = new Map<number, Island>();
  #sinceAhead = 0;
  #sprites: Sprites;
  /** The hole on the screen, or the two while one slides out. */
  #hole = 0;
  #from = 0;
  #slide = 1;
  /** Where the player's ball was, in course coordinates [x, y, z]. */
  #trail: [number, number, number][] = [];

  constructor(canvas: HTMLCanvasElement, course: Course) {
    this.canvas = canvas;
    this.#pen = canvas.getContext('2d')!;
    this.#course = course;
    this.frame = stageFrame({ left: 0, top: 0, width: 1, height: 1 });
    this.#sprites = paintSprites(5, 1);
  }

  /** `free` is the part of the picture that no card or clock covers. */
  resize(width: number, height: number, free: Area): void {
    this.width = width;
    this.height = height;
    this.frame = stageFrame(free);
    this.#prepare();
  }

  sharpen(share: number): void {
    this.#sharpness = share;
    this.#prepare();
  }

  #prepare(): void {
    this.#density = density(this.#sharpness);
    const [across, down] = [Math.round(this.width * this.#density), Math.round(this.height * this.#density)];
    if (this.canvas.width !== across || this.canvas.height !== down) {
      // This also wipes the canvas, so it happens only when it has to.
      this.canvas.width = across;
      this.canvas.height = down;
      this.#sky = null;
    }
    this.#sprites = paintSprites(Math.max(5, BALL_RADIUS * this.frame.scale), this.#density);
    this.#islands.clear();
  }

  get hole(): number {
    return this.#hole;
  }

  get sliding(): boolean {
    return this.#slide < 1;
  }

  jumpTo(hole: number): void {
    this.#hole = this.#from = hole;
    this.#slide = 1;
    this.#trail = [];
  }

  slideTo(hole: number): void {
    if (hole === this.#hole) return;
    this.#from = this.#hole;
    this.#hole = hole;
    this.#slide = this.calm ? 1 : 0;
    this.#trail = [];
    this.#island(hole);
  }

  update(dt: number): void {
    this.#slide = Math.min(1, this.#slide + dt / SLIDE);
  }

  /** Remembers where the player's ball was, for the light trail behind it. Call it every few ticks. */
  trace(ball: Ball): void {
    if (ball.held || (ball.mode !== 'rolling' && ball.mode !== 'air')) return;
    this.#trail.push([ball.x, ball.y, ball.z]);
    if (this.#trail.length > 16) this.#trail.shift();
  }

  clearTrail(): void {
    this.#trail = [];
  }

  /** Where a ball is on the screen, in pixels. */
  place(ball: Pick<Ball, 'x' | 'y'>): [number, number] {
    return [this.frame.x(ball.x, ball.y), this.frame.y(ball.x, ball.y)];
  }

  #island(number: number): Island {
    const painted = this.#islands.get(number);
    if (painted) return painted;
    const hole = this.#course[number]!;
    const dense = this.#density;
    const area = islandArea(hole, this.frame);
    // On whole pixels of the display, so that nothing gets blurred.
    const [left, top] = [Math.floor(area.left * dense) / dense, Math.floor(area.top * dense) / dense];
    const image = document.createElement('canvas');
    image.width = Math.ceil((area.left + area.width - left) * dense);
    image.height = Math.ceil((area.top + area.height - top) * dense);
    const pen = image.getContext('2d')!;
    pen.scale(dense, dense);
    pen.translate(-left, -top);
    drawIsland(pen, hole, this.frame);
    const island = { image, left, top, width: image.width / dense, height: image.height / dense };
    this.#islands.set(number, island);
    return island;
  }

  /** Paints the holes that come next, one at a time, so that no slide has to wait for one. */
  #paintAhead(): void {
    if (this.#slide < 1 || ++this.#sinceAhead < AHEAD) return;
    this.#sinceAhead = 0;
    for (let i = 1; i < this.#course.length; i++) {
      const next = (this.#hole + i) % this.#course.length;
      if (this.#islands.has(next)) continue;
      // Browsers paint a canvas only when it is used. This one pixel disappears behind the sky.
      this.#pen.drawImage(this.#island(next).image, 0, 0, 1, 1);
      return;
    }
  }

  draw(race: Race, ahead: Runner | null, hand: HandView, effects: Effects, time: number): void {
    const pen = this.#pen;
    const seconds = this.calm ? 0 : time;
    pen.setTransform(this.#density, 0, 0, this.#density, 0, 0);
    this.#paintAhead();
    this.#sky ??= makeSky(this.width, this.height, this.#density);
    this.#sky.draw(pen, seconds);
    if (this.#slide < 1) {
      const eased = this.#slide * this.#slide * (3 - 2 * this.#slide);
      this.#scene(race, this.#from, -eased * this.width, null, hand, seconds, time);
      this.#scene(race, this.#hole, (1 - eased) * this.width, ahead, hand, seconds, time);
    } else this.#scene(race, this.#hole, 0, ahead, hand, seconds, time);
    effects.draw(pen);
  }

  #scene(race: Race, number: number, shift: number, ahead: Runner | null, hand: HandView, seconds: number, time: number): void {
    const pen = this.#pen;
    const hole = this.#course[number]!;
    const { me } = race;
    const mine = me && me.hole === number && me.mode !== 'done' ? me : null;
    pen.save();
    pen.translate(shift, 0);
    const island = this.#island(number);
    pen.drawImage(island.image, island.left, island.top, island.width, island.height);
    drawHoleLive(pen, hole, this.frame, race.tick, mine ? cupRadius(mine, race.tick) : 25, seconds);
    for (const runner of race.runners) {
      const { ball } = runner.playback;
      if (ball.hole === number && ball.mode !== 'holed' && ball.mode !== 'done') drawBall(pen, ball, spriteFor(this.#sprites, runner), this.frame);
    }
    if (mine && mine.mode !== 'holed') {
      this.#drawTrail();
      if (hand.aim) this.#aim(mine, hand.aim.angle, hand.aim.power);
      drawBall(pen, mine, this.#sprites.me, this.frame);
      if (hand.press) {
        pen.strokeStyle = 'rgba(255,255,255,.95)';
        pen.lineWidth = 3;
        pen.setLineDash([7, 7]);
        pen.beginPath();
        pen.arc(hand.press.x, hand.press.y, hand.press.ring, 0, TURN);
        pen.stroke();
        pen.setLineDash([]);
      }
      if (hand.hint) {
        if (!hand.press && !hand.aim) this.#hint(mine, time);
        this.#you(mine);
      }
    }
    drawFlag(pen, hole, number + 1, this.frame, seconds);
    const aheadBall = ahead?.playback.ball;
    if (mine && mine.mode !== 'holed' && ahead && aheadBall && aheadBall.hole === number && aheadBall.mode !== 'falling' && aheadBall.mode !== 'holed' && aheadBall.mode !== 'done') {
      this.#tag(ahead.name, aheadBall, mine);
    }
    pen.restore();
  }

  /** Where a ball is painted: at its place, and above it while it jumps. */
  #painted(ball: Ball): [number, number] {
    const [x, y] = this.place(ball);
    return [x, y - lift(ball, this.frame)];
  }

  #drawTrail(): void {
    const pen = this.#pen;
    pen.lineCap = 'round';
    for (let i = 1; i < this.#trail.length; i++) {
      const [x0, y0, z0] = this.#trail[i - 1]!;
      const [x1, y1, z1] = this.#trail[i]!;
      const [px0, py0] = this.place({ x: x0, y: y0 });
      const [px1, py1] = this.place({ x: x1, y: y1 });
      const up0 = z0 * this.frame.scale * 0.62;
      const up1 = z1 * this.frame.scale * 0.62;
      const strength = i / this.#trail.length;
      pen.strokeStyle = `rgba(255,238,160,${0.62 * strength})`;
      pen.lineWidth = BALL_RADIUS * this.frame.scale * 1.5 * strength;
      pen.beginPath();
      pen.moveTo(px0, py0 - up0);
      pen.lineTo(px1, py1 - up1);
      pen.stroke();
    }
  }

  /** Where the shot will go, and how hard. */
  #aim(ball: Ball, angle: number, power: number | null): void {
    const pen = this.#pen;
    const s = this.frame.scale;
    const line = (from: number, to: number, width: number, colour: string, dots: readonly number[]) => {
      const at = (far: number) => this.place({ x: ball.x + Math.cos(angle) * far, y: ball.y + Math.sin(angle) * far });
      pen.strokeStyle = colour;
      pen.lineWidth = width * s;
      pen.setLineDash(dots.map((n) => n * s));
      pen.beginPath();
      pen.moveTo(...at(from));
      pen.lineTo(...at(to));
      pen.stroke();
      pen.setLineDash([]);
    };
    pen.lineCap = 'round';
    line(34, 230, 7, 'rgba(255,255,255,.9)', [0.1, 16]);
    if (power !== null) {
      line(34, 34 + 196 * power, 19, INK, []);
      line(34, 34 + 196 * power, 12, SUN, []);
    }
  }

  /** The name of the ball right in front of the player. It stays away while it would cover the player's own ball. */
  #tag(name: string, ball: Ball, me: Ball): void {
    const pen = this.#pen;
    const [middle, y] = this.#painted(ball);
    const [myX, myY] = this.#painted(me);
    const size = Math.max(15, 17 * this.frame.scale);
    pen.font = `600 ${size}px ${SMALL}`;
    pen.textAlign = 'center';
    const width = pen.measureText(name).width + 14;
    // At the edge of a narrow screen the name moves in, so that all of it can be read.
    const x = Math.max(width / 2 + 4, Math.min(this.width - width / 2 - 4, middle));
    const top = y - 22 * this.frame.scale - size * 1.35;
    const mine = BALL_RADIUS * this.frame.scale * 1.4;
    if (Math.abs(myX - x) < width / 2 + mine && Math.abs(myY - top - size * 0.67) < size * 0.67 + mine) return;
    pen.fillStyle = 'rgba(8,40,70,.75)';
    pen.beginPath();
    pen.roundRect(x - width / 2, top, width, size * 1.35, 6);
    pen.fill();
    pen.fillStyle = '#fff';
    pen.fillText(name, x, top + size);
  }

  /** "You", so that nobody has to look for their ball among 240 others. */
  #you(ball: Ball): void {
    const pen = this.#pen;
    const [x, y] = this.place(ball);
    // Below the ball on upright phones, where the course goes up, and above it everywhere else.
    const side = this.frame.upright ? 1 : -1;
    const tip = y + side * (BALL_RADIUS * this.frame.scale * 1.3 + 8);
    const middle = tip + side * 20;
    pen.fillStyle = INK;
    pen.beginPath();
    pen.roundRect(x - 23, middle - 13, 46, 26, 8);
    pen.fill();
    pen.beginPath();
    pen.moveTo(x - 7, middle - side * 12);
    pen.lineTo(x + 7, middle - side * 12);
    pen.lineTo(x, tip);
    pen.fill();
    pen.font = `700 19px ${SMALL}`;
    pen.textAlign = 'center';
    pen.fillStyle = SUN;
    pen.fillText('You', x, middle + 6.5);
  }

  /** A light finger that swipes from the ball towards the hole, again and again. */
  #hint(ball: Ball, time: number): void {
    const pen = this.#pen;
    const s = this.frame.scale;
    const beat = this.calm ? 0.6 : (time / 1.1) % 1;
    const eased = beat * beat * (3 - 2 * beat);
    const [cx, cy] = this.#course[ball.hole]!.cup;
    const far = Math.hypot(cx - ball.x, cy - ball.y) || 1;
    const [x0, y0] = this.place(ball);
    const [x1, y1] = this.place({ x: ball.x + ((cx - ball.x) / far) * 190, y: ball.y + ((cy - ball.y) / far) * 190 });
    const [x, y] = [x0 + (x1 - x0) * eased, y0 + (y1 - y0) * eased];
    pen.globalAlpha = Math.min(1, 3 * (1 - beat));
    pen.strokeStyle = 'rgba(255,255,255,.75)';
    pen.lineWidth = 7 * s;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.lineTo(x, y);
    pen.stroke();
    pen.fillStyle = 'rgba(255,255,255,.65)';
    pen.beginPath();
    pen.arc(x, y, 15 * s + 4, 0, TURN);
    pen.fill();
    pen.globalAlpha = 1;
  }
}
