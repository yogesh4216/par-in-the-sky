/** One reading of the pointer: time in milliseconds, place in pixels. */
export type Sample = readonly [time: number, x: number, y: number];

export interface Motion {
  /** Direction of the flick as a unit vector on the screen. */
  readonly x: number;
  readonly y: number;
  /** Speed at the ring in pixels per millisecond. */
  readonly speed: number;
}

/** The curve is fitted to this many milliseconds before the ball leaves. */
const WINDOW = 40;
/** Hand speed that gives full power, in stage heights per second. */
const FULL_SPEED = 5.5;
/** Slower than this, in stage heights per second, puts the ball down instead of shooting it. */
export const SLOWEST_FLICK = 0.22;

/** Power 0 to 1 for a hand speed in stage heights per second. The curve forgives small errors of the hand. */
export function flickPower(speed: number): number {
  return Math.min(1, (Math.max(0, speed) / FULL_SPEED) ** 0.7);
}

/** Where the hand was at one moment, on a straight line between two readings. */
function placeAt(samples: readonly Sample[], time: number): [number, number] {
  for (let i = samples.length - 1; i > 0; i--) {
    const [t0, x0, y0] = samples[i - 1]!;
    const [t1, x1, y1] = samples[i]!;
    if (t0 > time) continue;
    const share = t1 > t0 ? Math.min(1, Math.max(0, (time - t0) / (t1 - t0))) : 1;
    return [x0 + (x1 - x0) * share, y0 + (y1 - y0) * share];
  }
  return [samples[0]![1], samples[0]![2]];
}

/** Slope at time 0 of the parabola that fits the points best, or NaN when they don't settle one. */
function slopeAtZero(points: readonly (readonly [time: number, value: number])[]): number {
  let n = 0, t1 = 0, t2 = 0, t3 = 0, t4 = 0, v0 = 0, v1 = 0, v2 = 0;
  for (const [t, v] of points) {
    const tt = t * t;
    n += 1; t1 += t; t2 += tt; t3 += tt * t; t4 += tt * tt;
    v0 += v; v1 += v * t; v2 += v * tt;
  }
  if (n < 3) return NaN;
  const det = n * (t2 * t4 - t3 * t3) - t1 * (t1 * t4 - t2 * t3) + t2 * (t1 * t3 - t2 * t2);
  if (det <= 1e-3) return NaN;
  return (n * (v1 * t4 - t3 * v2) - v0 * (t1 * t4 - t3 * t2) + t2 * (t1 * v2 - v1 * t2)) / det;
}

/**
 * Turns the readings since the press into a direction and a speed, so that the same movement of the hand
 * gives the same shot, no matter how often the mouse reports.
 */
export function readFlick(samples: readonly Sample[], ring: number): Motion {
  const [, x0, y0] = samples[0]!;
  const far = (i: number) => Math.hypot(samples[i]![1] - x0, samples[i]![2] - y0);

  // The first reading on or outside the ring, and the moment in between when the hand crossed it.
  let last = samples.length - 1;
  while (last > 1 && far(last - 1) >= ring) last--;
  let crossing = samples[last]![0];
  if (last > 0 && far(last) > ring) {
    const before = samples[last - 1]![0];
    const share = (ring - far(last - 1)) / Math.max(1e-6, far(last) - far(last - 1));
    crossing = before + (crossing - before) * share;
  }

  const [ex, ey] = placeAt(samples, crossing);
  const length = Math.hypot(ex - x0, ey - y0) || 1;
  const x = (ex - x0) / length;
  const y = (ey - y0) / length;

  const along = (i: number) => (samples[i]![1] - x0) * x + (samples[i]![2] - y0) * y;
  let first = last;
  while (first > 1 && samples[last]![0] - samples[first - 1]![0] <= WINDOW) first--;
  if (last - first < 2 && first > 1) first--;
  const points: [number, number][] = [];
  for (let i = first; i <= last; i++) points.push([samples[i]![0] - crossing, along(i)]);

  let speed = slopeAtZero(points);
  if (!(speed > 0)) {
    const previous = Math.max(0, last - 1);
    speed = (along(last) - along(previous)) / Math.max(1, samples[last]![0] - samples[previous]![0]);
  }
  return { x, y, speed: Math.max(0, speed) };
}
