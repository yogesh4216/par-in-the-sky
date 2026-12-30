import type { Runner } from '../game/race.ts';
import { cupRadius, gateCentre } from '../sim/step.ts';
import type { Ball, Course } from '../sim/types.ts';
import { GOLD, INK, PEOPLE, ROBOT, SUN } from './colours.ts';
import { bounds, makeFrame, type Frame } from './frame.ts';
import { drawIsland, drawRail } from './island.ts';
import { density } from './pace.ts';

const TURN = Math.PI * 2;
/** Room around the grass for the clouds, in course units. */
const CLOUD = 46;

export interface MapLook {
  /** Radius of a ball in pixels. */
  readonly dot: number;
  /** Radius of the current player's ball. */
  readonly me: number;
  readonly number: number;
  /** Holes beside each other. */
  readonly columns: number;
}

/** All nine holes in small, with every ball. For the side panel and the second screen. */
export class CourseMap {
  readonly #canvas: HTMLCanvasElement;
  readonly #pen: CanvasRenderingContext2D;
  readonly #course: Course;
  /** Set it before `resize`. */
  look: MapLook;
  /** Share of the full resolution, for slow computers. Set it before `resize`. */
  sharpness = 1;
  #ground: HTMLCanvasElement | null = null;
  #frames: Frame[] = [];
  /** Left and top of the space of each hole. */
  #corners: [number, number][] = [];
  #width = 0;
  #height = 0;
  #density = 1;

  constructor(canvas: HTMLCanvasElement, course: Course, look: MapLook) {
    this.#canvas = canvas;
    this.#pen = canvas.getContext('2d')!;
    this.#course = course;
    this.look = look;
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    const dense = density(this.sharpness);
    // Nine painted holes are worth keeping.
    if (this.#ground && width === this.#width && height === this.#height && dense === this.#density) return;
    [this.#width, this.#height, this.#density] = [width, height, dense];
    this.#ground = null;
    if (!width || !height) return;
    this.#canvas.width = Math.round(this.#width * this.#density);
    this.#canvas.height = Math.round(this.#height * this.#density);

    const boxes = this.#course.map(bounds);
    const { columns } = this.look;
    const [cellWidth, cellHeight] = [this.#width / columns, this.#height / Math.ceil(boxes.length / columns)];
    const widest = Math.max(...boxes.map(([left, , right]) => right - left)) + 2 * CLOUD;
    const highest = Math.max(...boxes.map(([, top, , bottom]) => bottom - top)) + 2 * CLOUD;
    const scale = Math.min((cellWidth - 6) / widest, (cellHeight - 6) / highest);
    this.#corners = boxes.map((_, i) => [(i % columns) * cellWidth, Math.floor(i / columns) * cellHeight]);
    this.#frames = boxes.map(([left, top, right, bottom], i) => {
      const [x, y] = this.#corners[i]!;
      return makeFrame(scale, false, x + cellWidth / 2, y + cellHeight / 2, (left + right) / 2, (top + bottom) / 2);
    });
  }

  /** Paint the holes again, for example after the fonts have arrived. */
  repaint(): void {
    this.#ground = null;
  }

  /** Pixels per course unit. */
  get scale(): number {
    return this.#frames[0]?.scale ?? 0;
  }

  /** Where a ball is on this map, in pixels. */
  place(ball: Ball): [number, number] {
    const frame = this.#frames[ball.hole];
    return frame ? [frame.x(ball.x, ball.y), frame.y(ball.x, ball.y)] : [0, 0];
  }

  #paintGround(): HTMLCanvasElement {
    const ground = document.createElement('canvas');
    ground.width = this.#canvas.width;
    ground.height = this.#canvas.height;
    const pen = ground.getContext('2d')!;
    pen.scale(this.#density, this.#density);
    this.#course.forEach((hole, i) => {
      const frame = this.#frames[i]!;
      drawIsland(pen, hole, frame);
      pen.fillStyle = '#0a2a22';
      pen.beginPath();
      pen.arc(frame.x(...hole.cup), frame.y(...hole.cup), Math.max(2.4, 25 * frame.scale), 0, TURN);
      pen.fill();
      pen.font = `700 ${this.look.number}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      pen.textAlign = 'left';
      pen.lineJoin = 'round';
      pen.lineWidth = this.look.number * 0.24;
      pen.strokeStyle = '#1b62ab';
      const [left, top] = this.#corners[i]!;
      const [x, y] = [left + this.look.number * 0.4, top + this.look.number * 1.05];
      pen.strokeText(String(i + 1), x, y);
      pen.fillStyle = '#fff';
      pen.fillText(String(i + 1), x, y);
    });
    return ground;
  }

  draw(runners: readonly Runner[], me: Ball | null, tick: number): void {
    if (this.#frames.length === 0 || !this.#width) return;
    this.#ground ??= this.#paintGround();
    const pen = this.#pen;
    pen.setTransform(this.#density, 0, 0, this.#density, 0, 0);
    pen.clearRect(0, 0, this.#width, this.#height);
    pen.drawImage(this.#ground, 0, 0, this.#width, this.#height);

    this.#course.forEach((hole, i) => {
      if (!hole.gate) return;
      const centre = gateCentre(hole.gate, tick);
      drawRail(pen, this.#frames[i]!, [hole.gate.x, centre - 60, hole.gate.x, centre + 60], [[0, '#ffce2e', 24]]);
    });

    const { dot } = this.look;
    const paint = (colour: string, chosen: (runner: Runner) => boolean, radius: number) => {
      pen.fillStyle = colour;
      pen.beginPath();
      for (const runner of runners) {
        const { ball } = runner.playback;
        if (!chosen(runner) || ball.mode === 'holed' || ball.mode === 'done') continue;
        const [x, y] = this.place(ball);
        const size = ball.mode === 'falling' ? (radius * ball.timer) / 66 : radius;
        pen.moveTo(x + size, y);
        pen.arc(x, y, size, 0, TURN);
      }
      pen.fill();
    };
    paint('rgba(8,40,70,.45)', (runner) => runner.kind !== 'gold', dot + Math.max(0.6, dot * 0.22));
    paint(ROBOT, (runner) => runner.kind === 'robot' && runner.colour < 0, dot * 0.92);
    PEOPLE.forEach((colour, i) => paint(colour, (runner) => runner.kind !== 'gold' && runner.colour === i, dot));
    paint('#fff6d1', (runner) => runner.kind === 'gold', dot * 1.7);
    paint(GOLD, (runner) => runner.kind === 'gold', dot * 1.35);

    if (me && me.mode !== 'done') {
      const [x, y] = this.place(me);
      const { me: big } = this.look;
      const cup = cupRadius(me, tick);
      if (cup > 25) {
        pen.fillStyle = '#0a2a22';
        const frame = this.#frames[me.hole]!;
        const [cx, cy] = this.#course[me.hole]!.cup;
        pen.beginPath();
        pen.arc(frame.x(cx, cy), frame.y(cx, cy), cup * frame.scale, 0, TURN);
        pen.fill();
      }
      for (const [radius, colour] of [[big, INK], [big * 0.78, SUN], [big * 0.46, '#fff']] as const) {
        pen.fillStyle = colour;
        pen.beginPath();
        pen.arc(x, y, radius, 0, TURN);
        pen.fill();
      }
    }
  }
}
