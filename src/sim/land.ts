import type { Hole } from './types.ts';

/**
 * Signed distance to the land, negative inside.
 * Measured at (x, y).
 */
export function distanceToLand(hole: Hole, x: number, y: number): number {
  let minDist = 1e9;
  const land = hole.land;
  for (let i = 0; i < land.length; i++) {
    const shape = land[i]!;
    let dist: number;
    if (shape.length === 3) {
      const dx = x - shape[0];
      const dy = y - shape[1];
      dist = Math.sqrt(dx * dx + dy * dy) - shape[2];
    } else {
      const x0 = shape[0];
      const y0 = shape[1];
      const x1 = shape[2];
      const y1 = shape[3];
      const r = shape[4];
      const vx = x1 - x0;
      const vy = y1 - y0;
      const wx = x - x0;
      const wy = y - y0;
      const lenSq = vx * vx + vy * vy;
      let t = lenSq === 0 ? 0 : (wx * vx + wy * vy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const px = x0 + t * vx;
      const py = y0 + t * vy;
      const dx = x - px;
      const dy = y - py;
      dist = Math.sqrt(dx * dx + dy * dy) - r;
    }
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}
