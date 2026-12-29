import type { Hole } from '../sim/types.ts';

/** Where a piece of the course lies on the screen. */
export interface Frame {
  /** Screen pixels per course unit. */
  readonly scale: number;
  /** Portrait phones show the course standing up, with the tee at the bottom. */
  readonly upright: boolean;
  x(courseX: number, courseY: number): number;
  y(courseX: number, courseY: number): number;
  /** Turns a direction on the screen into a direction on the course. */
  toCourse(dx: number, dy: number): [number, number];
}

/** A place on the screen that a hole may use. */
export interface Area {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function makeFrame(scale: number, upright: boolean, screenX: number, screenY: number, courseX: number, courseY: number): Frame {
  return {
    scale,
    upright,
    x: upright ? (_, y) => screenX + (y - courseY) * scale : (x) => screenX + (x - courseX) * scale,
    y: upright ? (x) => screenY - (x - courseX) * scale : (_, y) => screenY + (y - courseY) * scale,
    toCourse: (dx, dy) => (upright ? [-dy, dx] : [dx, dy]),
  };
}

/** The one big hole on the player's screen. All holes use the same size, so the ball never changes size. */
export function stageFrame(area: Area): Frame {
  const upright = area.width / area.height < 0.95;
  const [long, short] = upright ? [area.height / 1080, area.width / 590] : [area.width / 1090, area.height / 560];
  return makeFrame(Math.min(long, short), upright, area.left + area.width / 2, area.top + area.height / 2, 495, 315);
}

/** Left, top, right and bottom of the land of a hole. */
export function bounds(hole: Hole): [number, number, number, number] {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const part of hole.land) {
    const [xs, ys, r] = part.length === 3 ? [[part[0]], [part[1]], part[2]] : [[part[0], part[2]], [part[1], part[3]], part[4]];
    left = Math.min(left, ...xs.map((x) => x - r));
    right = Math.max(right, ...xs.map((x) => x + r));
    top = Math.min(top, ...ys.map((y) => y - r));
    bottom = Math.max(bottom, ...ys.map((y) => y + r));
  }
  return [left, top, right, bottom];
}
