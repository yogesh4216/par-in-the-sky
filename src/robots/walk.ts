import { distanceToLand } from '../sim/land.ts';
import type { Hole } from '../sim/types.ts';

/** Walking distance to the cup over the land, on a grid. Walls and bumpers block, a ramp may be jumped. */
export interface WalkMap {
  toCup(x: number, y: number): number;
}

const CELL = 20;
const COLUMNS = 52;
const ROWS = 33;
const FAR = 1e9;
/** Distance for places the grid cannot reach, for example a ball at the very edge. */
const LOST = 1500;

export function walkMap(hole: Hole): WalkMap {
  const distance = new Float64Array(COLUMNS * ROWS).fill(FAR);
  const free = new Uint8Array(COLUMNS * ROWS);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) free[row * COLUMNS + column] = canStand(hole, column * CELL, row * CELL) ? 1 : 0;
  }

  const start = Math.round(hole.cup[1] / CELL) * COLUMNS + Math.round(hole.cup[0] / CELL);
  distance[start] = 0;
  spread(distance, free, [start]);

  if (hole.ramp) {
    const { x, top, bottom } = hole.ramp;
    const middle = Math.round((top + bottom) / 2 / CELL);
    let landing = FAR;
    for (let column = Math.ceil(x / CELL) + 1; column < COLUMNS && landing === FAR; column++) {
      const beyond = distance[middle * COLUMNS + column]!;
      if (beyond < FAR) landing = beyond + column * CELL - x;
    }
    const takeOff: number[] = [];
    for (let row = Math.ceil(top / CELL) + 1; row < bottom / CELL - 1; row++) {
      const cell = row * COLUMNS + Math.floor(x / CELL) - 1;
      if (!free[cell]) continue;
      distance[cell] = landing + CELL;
      takeOff.push(cell);
    }
    spread(distance, free, takeOff);
  }

  return {
    toCup(x, y) {
      const column = Math.round(x / CELL);
      const row = Math.round(y / CELL);
      let best = FAR;
      for (let r = Math.max(0, row - 1); r <= Math.min(ROWS - 1, row + 1); r++) {
        for (let c = Math.max(0, column - 1); c <= Math.min(COLUMNS - 1, column + 1); c++) best = Math.min(best, distance[r * COLUMNS + c]!);
      }
      return best === FAR ? LOST : best;
    },
  };
}

function canStand(hole: Hole, x: number, y: number): boolean {
  if (distanceToLand(hole, x, y) > -4) return false;
  for (const [x0, y0, x1, y1] of hole.walls ?? []) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const share = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(x - x0 - dx * share, y - y0 - dy * share) < 19) return false;
  }
  return !(hole.bumpers ?? []).some(([bx, by, r]) => Math.hypot(x - bx, y - by) < r + 10);
}

/** Shortest ways outward from the given cells, in eight directions. */
function spread(distance: Float64Array, free: Uint8Array, from: readonly number[]): void {
  const open = [...from];
  while (open.length > 0) {
    let nearest = 0;
    for (let i = 1; i < open.length; i++) if (distance[open[i]!]! < distance[open[nearest]!]!) nearest = i;
    const cell = open.splice(nearest, 1)[0]!;
    const column = cell % COLUMNS;
    const row = Math.floor(cell / COLUMNS);
    for (let r = Math.max(0, row - 1); r <= Math.min(ROWS - 1, row + 1); r++) {
      for (let c = Math.max(0, column - 1); c <= Math.min(COLUMNS - 1, column + 1); c++) {
        const next = r * COLUMNS + c;
        const way = distance[cell]! + CELL * Math.hypot(c - column, r - row);
        if (!free[next] || way >= distance[next]! - 1e-9) continue;
        distance[next] = way;
        open.push(next);
      }
    }
  }
}
