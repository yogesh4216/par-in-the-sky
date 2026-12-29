import { COURSE } from '../src/holes/index.ts';
import { startPlayback, stepPlayback } from '../src/sim/record.ts';
import type { Flick } from '../src/sim/types.ts';

/** Ticks of the physics in one second. */
export const SECOND = 120;
const TICK = 1000 / SECOND;

export const make = (parent: Element, name: string, text = '', tag = 'div'): HTMLElement => {
  const element = document.createElement(tag);
  element.className = name;
  element.textContent = text;
  parent.append(element);
  return element;
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(ready: () => unknown): Promise<void> {
  for (let i = 0; i < 2000; i++) {
    if (ready()) return;
    await pause(10);
  }
  throw new Error(`Still waiting for ${ready}`);
}

/** Messages between windows are real, so they need a moment of real time. */
export const deliver = () => pause(2);

/** A window of the film with the real page in it. */
export class Screen {
  readonly box: HTMLElement;
  readonly frame: HTMLIFrameElement;
  readonly width: number;
  readonly height: number;
  hand: Hand | null = null;
  x = 0;
  y = 0;
  scale = 1;

  constructor(parent: Element, width: number, height: number, sharp: number) {
    this.width = width;
    this.height = height;
    this.box = make(parent, 'window');
    this.box.style.width = `${width}px`;
    this.box.style.height = `${height}px`;
    this.frame = document.createElement('iframe');
    this.frame.name = String(sharp);
    this.frame.width = String(width);
    this.frame.height = String(height);
    this.box.append(this.frame);
  }

  get win(): any {
    return this.frame.contentWindow;
  }

  get game(): any {
    return this.win.parInTheSky.game;
  }

  get board(): any {
    return this.win.parInTheSky.board;
  }

  async open(query: string, seconds: number): Promise<this> {
    this.frame.src = `/index.html?film${query}`;
    await until(() => this.win?.parInTheSky);
    this.win.film.length = seconds + 2;
    await this.win.document.fonts.ready;
    await Promise.all(['400 30px "Lilita One"', '700 20px "Barlow Condensed"', '600 20px Barlow'].map((font) => this.win.document.fonts.load(font)));
    await pause(120);
    return this;
  }

  /** Puts the middle of the window at a place in the picture. */
  look(x: number, y: number, scale: number): void {
    this.scale = scale;
    this.x = x - (this.width * scale) / 2;
    this.y = y - (this.height * scale) / 2;
    this.box.style.transform = `translate(${this.x}px, ${this.y}px) scale(${scale})`;
  }

  /** From a place inside the window to a place in the picture. */
  toPicture([x, y]: readonly [number, number]): [number, number] {
    return [this.x + x * this.scale, this.y + y * this.scale];
  }

  /** Moves the game on. `heard` is the second of the scene, or null while nothing is filmed. */
  run(ticks: number, heard: number | null): void {
    const { film } = this.win;
    for (let i = 0; i < ticks; i++) {
      film.heard = heard === null ? 1e6 : heard + i / SECOND;
      this.hand?.before();
      film.tick(TICK);
      this.game.advance(1 / SECOND);
    }
    film.heard = 1e6;
  }

  draw(): void {
    this.game.draw(this.win.film.now / 1000);
  }

  runBoard(ticks: number): void {
    this.win.film.tick(ticks * TICK);
    this.board.advance(ticks / SECOND, this.win.film.now);
  }

  drawBoard(): void {
    this.board.draw(this.win.film.now / 1000);
  }

  /** Runs on without a picture until the race has reached a tick. */
  skipTo(tick: number): void {
    while (this.game.race.tick < tick) this.run(1, null);
  }

  fire(type: 'pointerdown' | 'pointermove' | 'pointerup' | 'click', x: number, y: number, time: number, held = false): void {
    const { win } = this;
    const target = win.document.elementFromPoint(x, y);
    if (!target) return;
    const facts = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: held ? 1 : 0 };
    const event = new win.PointerEvent(type, facts);
    Object.defineProperty(event, 'timeStamp', { value: time });
    target.dispatchEvent(event);
  }
}

interface Shot {
  readonly press: number;
  readonly release: number;
  readonly angle: number;
  readonly power: number;
  /** The ball on the course when the hand takes it. */
  readonly ball: { readonly x: number; readonly y: number };
}

const smooth = (share: number) => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * s * (10 - 15 * s + 6 * s * s);
};

/** Ticks the hand goes on after the ball has left it. */
const AFTER = 22;

/** Plays a planned race with pointer events on the real page. The game reads them like any other hand. */
export class Hand {
  readonly #screen: Screen;
  readonly #shots: Shot[] = [];
  readonly planned: readonly Flick[];
  /** Place inside the window, for the picture of the pointer. */
  at: [number, number];
  held = false;
  #next = 0;
  #from: [number, number];
  #left = 0;

  constructor(screen: Screen, planned: readonly Flick[], from: [number, number]) {
    this.#screen = screen;
    this.planned = planned;
    this.at = this.#from = from;
    const playback = startPlayback(planned, COURSE);
    for (let t = 0; playback.ball.mode !== 'done' && t < 20_000; t++) {
      const shot = planned[this.#shots.length];
      if (shot && shot[0] === t) this.#shots.push({ press: shot[0], release: shot[1], angle: shot[2], power: shot[3], ball: { x: playback.ball.x, y: playback.ball.y } });
      stepPlayback(playback, t, COURSE);
    }
  }

  /** Way from the ball at `tick`, so that the hand crosses the ring at the release with exactly the planned speed. */
  #way(shot: Shot, tick: number): number {
    const { ring, speed } = this.#measures(shot);
    if (tick >= shot.release) {
      const share = Math.min(1, (tick - shot.release) / AFTER);
      return ring + ((speed * AFTER) / 3) * (1 - (1 - share) ** 3);
    }
    const time = Math.min((2 * ring) / speed, shot.release - shot.press - 1);
    const since = tick - (shot.release - time);
    if (since <= 0) return 0;
    const first = (2 * ring) / time - speed;
    return first * since + (((speed - first) / time) * since * since) / 2;
  }

  /** Ring in pixels, and the speed of the hand in pixels per tick. */
  #measures(shot: Shot): { ring: number; speed: number } {
    const { stage } = this.#screen.game;
    const heights = 5.5 * shot.power ** (1 / 0.7);
    return { ring: Math.max(30, Math.min(60, 62 * stage.frame.scale)), speed: (heights * Math.min(stage.width, stage.height)) / SECOND };
  }

  #place(shot: Shot, way: number): [number, number] {
    const [x, y] = this.#screen.game.stage.place(shot.ball);
    return [x + Math.cos(shot.angle) * way, y + Math.sin(shot.angle) * way];
  }

  /** Everything the hand does before the tick that comes next. */
  before(): void {
    const { game, win } = this.#screen;
    if (game.phase !== 'race') return;
    const { tick } = game.race;
    const now = win.film.now;
    const time = (t: number) => now + (t - tick) * TICK;
    const last = this.#shots[this.#next - 1];
    const shot = this.#shots[this.#next];
    if (last && tick <= last.release + AFTER) {
      this.at = this.#from = this.#place(last, this.#way(last, tick));
      this.#left = tick;
      this.#screen.fire('pointermove', ...this.at, time(tick));
      if (tick > last.release) this.held = false;
      if (tick === last.release + 4) this.#screen.fire('pointerup', ...this.at, time(tick));
      if (!shot || tick < shot.press) return;
    }
    if (!shot) return;
    if (tick < shot.press) {
      const there = this.#place(shot, 0);
      const share = smooth((tick - this.#left) / Math.max(1, shot.press - 7 - this.#left));
      this.at = [this.#from[0] + (there[0] - this.#from[0]) * share, this.#from[1] + (there[1] - this.#from[1]) * share];
      this.#screen.fire('pointermove', ...this.at, time(tick));
      return;
    }
    if (tick === shot.press) {
      this.at = this.#place(shot, 0);
      this.held = true;
      this.#screen.fire('pointerdown', ...this.at, time(tick), true);
      return;
    }
    // The mouse reports several times in a tick. The last report before the release crosses the ring.
    for (let part = 1; part <= 6; part++) {
      const t = tick - 1 + part / 6;
      const way = this.#way(shot, t);
      if (way === 0) continue;
      this.at = this.#place(shot, t >= shot.release ? way + 1e-6 : Math.min(way, this.#measures(shot).ring - 1e-3));
      this.#screen.fire('pointermove', ...this.at, time(t), true);
    }
    if (tick >= shot.release) this.#next++;
  }
}
