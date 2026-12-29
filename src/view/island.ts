import { distanceToLand } from '../sim/land.ts';
import type { Hole } from '../sim/types.ts';
import { bounds, type Area, type Frame } from './frame.ts';

const TURN = Math.PI * 2;
type Pen = CanvasRenderingContext2D;

/** A number from 0 to 1 that looks random but is always the same, so clouds keep their shape. */
const steady = (n: number): number => {
  const s = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Small round clouds along the edge of the land: [x, y, radius]. */
function puffs(hole: Hole): [number, number, number][] {
  const edge: [number, number][] = [];
  for (const part of hole.land) {
    const [x0, y0, x1, y1, r] = part.length === 3 ? [part[0], part[1], part[0], part[1], part[2]] : part;
    const length = Math.hypot(x1 - x0, y1 - y0);
    const along = Math.atan2(y1 - y0, x1 - x0);
    const [ux, uy] = [Math.cos(along), Math.sin(along)];
    const sides = Math.round(length / 30);
    for (let i = 0; i <= sides; i++) {
      const [x, y] = [x0 + (x1 - x0) * (i / Math.max(1, sides)), y0 + (y1 - y0) * (i / Math.max(1, sides))];
      edge.push([x - uy * r, y + ux * r], [x + uy * r, y - ux * r]);
    }
    const round = Math.round((Math.PI * r) / 30);
    for (let i = 1; i < round; i++) {
      const angle = along - Math.PI / 2 + (i / round) * Math.PI;
      edge.push([x1 + r * Math.cos(angle), y1 + r * Math.sin(angle)], [x0 - r * Math.cos(angle), y0 - r * Math.sin(angle)]);
    }
  }
  // Points inside another piece of land would put clouds on the grass.
  return edge.filter(([x, y]) => distanceToLand(hole, x, y) > -3).map(([x, y], i) => [x, y, 19 + 17 * steady(hole.cup[1] * 7 + i)]);
}

/** The part of the screen that a painted hole needs, with its cloud. */
export function islandArea(hole: Hole, frame: Frame): Area {
  const [left, top, right, bottom] = bounds(hole);
  const [xs, ys] = [[frame.x(left, top), frame.x(right, bottom)], [frame.y(left, top), frame.y(right, bottom)]];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  // The largest puff has a radius of 36, and the lowest layer of the cloud lies 46 further down.
  const [around, below] = [42 * frame.scale, 86 * frame.scale];
  return { left: x - around, top: y - around, width: Math.max(...xs) - x + 2 * around, height: Math.max(...ys) - y + around + below };
}

/** Traces the outline of the land, grown by a few units. */
export function traceLand(pen: Pen, hole: Hole, frame: Frame, grow: number): void {
  pen.beginPath();
  for (const part of hole.land) {
    const [cx0, cy0, cx1, cy1, radius] = part.length === 3 ? [part[0], part[1], part[0], part[1], part[2]] : part;
    const [x0, y0, x1, y1] = [frame.x(cx0, cy0), frame.y(cx0, cy0), frame.x(cx1, cy1), frame.y(cx1, cy1)];
    const r = Math.max(0, (radius + grow) * frame.scale);
    const angle = Math.atan2(y1 - y0, x1 - x0);
    pen.moveTo(x0 + r * Math.cos(angle + Math.PI / 2), y0 + r * Math.sin(angle + Math.PI / 2));
    pen.arc(x0, y0, r, angle + Math.PI / 2, angle + Math.PI * 1.5);
    pen.arc(x1, y1, r, angle - Math.PI / 2, angle + Math.PI / 2);
    pen.closePath();
  }
}

function tracePoints(pen: Pen, frame: Frame, points: readonly (readonly [number, number])[]): void {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(frame.x(x, y), frame.y(x, y)) : pen.moveTo(frame.x(x, y), frame.y(x, y))));
  pen.closePath();
}

export function drawRail(pen: Pen, frame: Frame, [x0, y0, x1, y1]: readonly [number, number, number, number], look: readonly (readonly [number, string, number])[]): void {
  pen.lineCap = 'round';
  for (const [down, colour, width] of look) {
    pen.strokeStyle = colour;
    pen.lineWidth = width * frame.scale;
    pen.beginPath();
    pen.moveTo(frame.x(x0, y0), frame.y(x0, y0) + down * frame.scale);
    pen.lineTo(frame.x(x1, y1), frame.y(x1, y1) + down * frame.scale);
    pen.stroke();
  }
}

const RAIL = [[9, 'rgba(4,50,40,.38)', 17], [3, '#c8402a', 16], [-1, '#ff7350', 15], [-3, '#ffd3c4', 4.5]] as const;

export function drawBumper(pen: Pen, frame: Frame, [x, y, radius]: readonly [number, number, number], size = 1): void {
  const [px, py, s] = [frame.x(x, y), frame.y(x, y), frame.scale];
  const r = radius * s * size;
  for (const [down, colour, share] of [[9, 'rgba(4,50,40,.38)', 1], [4, '#a32031', 1], [0, '#fff', 1], [-1, '#e63b4c', 0.78], [-2, '#fff', 0.42], [-2, '#e63b4c', 0.24]] as const) {
    pen.fillStyle = colour;
    pen.beginPath();
    pen.arc(px, py + down * s, r * share, 0, TURN);
    pen.fill();
  }
}

/** Everything about a hole that never moves: the cloud, the grass, rails, bumpers, ramp and bowl. */
export function drawIsland(pen: Pen, hole: Hole, frame: Frame): void {
  const s = frame.scale;
  const cloud = puffs(hole);
  const layer = (down: number, colour: string, grow: number) => {
    pen.fillStyle = colour;
    pen.beginPath();
    for (const [x, y, r] of cloud) {
      const [px, py] = [frame.x(x, y), frame.y(x, y) + down * s];
      pen.moveTo(px + (r + grow) * s, py);
      pen.arc(px, py, (r + grow) * s, 0, TURN);
    }
    pen.fill();
  };
  layer(46, '#5d8fd0', -3);
  layer(27, '#a9c8ef', 1);
  layer(8, '#dbe9fb', 3);
  layer(0, '#ffffff', 1);

  traceLand(pen, hole, frame, 5);
  pen.fillStyle = '#a5e58f';
  pen.fill();
  traceLand(pen, hole, frame, 0);
  pen.fillStyle = '#44b05c';
  pen.fill();
  pen.save();
  pen.clip();
  pen.fillStyle = '#52bf69';
  for (let i = 0; i < 9; i++) {
    tracePoints(pen, frame, [[-20 + i * 120, 0], [40 + i * 120, 0], [40 + i * 120, 640], [-20 + i * 120, 640]]);
    pen.fill();
  }

  const [cx, cy] = [frame.x(...hole.cup), frame.y(...hole.cup)];
  const reach = (hole.bowl?.radius ?? 95) * s;
  const shade = pen.createRadialGradient(cx, cy, hole.bowl ? reach * 0.08 : 0, cx, cy, reach);
  shade.addColorStop(0, hole.bowl ? 'rgba(3,52,40,.62)' : 'rgba(3,60,44,.38)');
  if (hole.bowl) shade.addColorStop(0.55, 'rgba(3,60,44,.30)');
  shade.addColorStop(1, 'rgba(3,60,44,0)');
  pen.fillStyle = shade;
  pen.beginPath();
  pen.arc(cx, cy, reach, 0, TURN);
  pen.fill();
  if (hole.bowl) {
    pen.strokeStyle = 'rgba(255,255,255,.20)';
    pen.lineWidth = 2.5 * s;
    for (const ring of [0.3, 0.52, 0.74, 0.94]) {
      pen.beginPath();
      pen.arc(cx, cy, reach * ring, 0, TURN);
      pen.stroke();
    }
  }
  pen.restore();

  pen.fillStyle = 'rgba(4,64,42,.35)';
  pen.beginPath();
  pen.arc(frame.x(...hole.tee), frame.y(...hole.tee), 30 * s, 0, TURN);
  pen.fill();

  if (hole.ramp) {
    const { x, top, bottom } = hole.ramp;
    const from = x - 92;
    tracePoints(pen, frame, [[from, top + 14], [x, top + 14], [x, bottom - 14], [from, bottom - 14]]);
    pen.fillStyle = '#ffe08a';
    pen.fill();
    pen.fillStyle = '#ff8f4d';
    const [middle, half] = [(top + bottom) / 2, (bottom - top) / 2 - 30];
    for (let i = 0; i < 3; i++) {
      const a = from + 14 + i * 26;
      tracePoints(pen, frame, [[a, middle - half], [a + 11, middle - half], [a + 31, middle], [a + 11, middle + half], [a, middle + half], [a + 20, middle]]);
      pen.fill();
    }
  }
  for (const wall of hole.walls ?? []) drawRail(pen, frame, wall, RAIL);
  for (const bumper of hole.bumpers ?? []) drawBumper(pen, frame, bumper);
}
