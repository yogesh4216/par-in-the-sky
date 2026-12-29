import { crc32, deflateSync } from 'node:zlib';
import { distanceToLand } from '../../src/sim/land.ts';
import type { Hole } from '../../src/sim/types.ts';

type Colour = readonly [number, number, number];

const SCALE = 0.7;
const WIDTH = 1000 * SCALE;
const HEIGHT = 620 * SCALE;

const SKY: Colour = [52, 128, 205];
const CLOUD: Colour = [255, 255, 255];
const GRASS: Colour = [104, 190, 118];
const RAIL: Colour = [214, 74, 48];
const RAMP: Colour = [255, 206, 90];
const CUP: Colour = [10, 42, 34];
const REST: Colour = [24, 62, 150];
const FALL: Colour = [214, 30, 60];

const fromLine = (x: number, y: number, x0: number, y0: number, x1: number, y1: number): number => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = dx * dx + dy * dy;
  const share = length ? Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / length)) : 0;
  return Math.hypot(x - x0 - dx * share, y - y0 - dy * share);
};

/** A hole from above as a PNG file. Blue dots: a ball came to rest here. Red dots: it fell off here. */
export function drawHole(hole: Hole, stops: readonly (readonly [number, number])[], drops: readonly (readonly [number, number])[]): Buffer {
  const pixels = new Float32Array(WIDTH * HEIGHT * 3);
  const mix = (at: number, colour: Colour, amount: number) => {
    if (amount <= 0) return;
    const a = Math.min(1, amount);
    for (let c = 0; c < 3; c++) pixels[at + c] = pixels[at + c]! * (1 - a) + colour[c]! * a;
  };
  // Distances are in course units, so an edge is one pixel soft.
  const edge = (distance: number) => 0.5 - distance * SCALE;

  for (let row = 0; row < HEIGHT; row++) {
    for (let column = 0; column < WIDTH; column++) {
      const x = (column + 0.5) / SCALE;
      const y = (row + 0.5) / SCALE;
      const at = (row * WIDTH + column) * 3;
      const land = distanceToLand(hole, x, y);
      mix(at, SKY, 1);
      mix(at, CLOUD, edge(land - 9));
      mix(at, GRASS, edge(land));
      if (hole.ramp) mix(at, RAMP, edge(Math.max(hole.ramp.x - 26 - x, x - hole.ramp.x, hole.ramp.top - y, y - hole.ramp.bottom)));
      for (const [x0, y0, x1, y1] of hole.walls ?? []) mix(at, RAIL, edge(fromLine(x, y, x0, y0, x1, y1) - 7));
      if (hole.gate) mix(at, RAIL, edge(Math.abs(fromLine(x, y, hole.gate.x, hole.gate.y - 60 - hole.gate.swing, hole.gate.x, hole.gate.y + 60 + hole.gate.swing) - 9) - 1));
      for (const [bx, by, r] of hole.bumpers ?? []) mix(at, RAIL, edge(Math.hypot(x - bx, y - by) - r));
      mix(at, CLOUD, edge(Math.hypot(x - hole.tee[0], y - hole.tee[1]) - 9));
      mix(at, CLOUD, edge(Math.hypot(x - hole.cup[0], y - hole.cup[1]) - 29));
      mix(at, CUP, edge(Math.hypot(x - hole.cup[0], y - hole.cup[1]) - 25));
    }
  }

  const dot = ([x, y]: readonly [number, number], colour: Colour) => {
    const cx = x * SCALE;
    const cy = y * SCALE;
    for (let row = Math.max(0, Math.floor(cy - 3)); row <= Math.min(HEIGHT - 1, cy + 3); row++) {
      for (let column = Math.max(0, Math.floor(cx - 3)); column <= Math.min(WIDTH - 1, cx + 3); column++) {
        mix((row * WIDTH + column) * 3, colour, 0.55 * Math.min(1, Math.max(0, 2.6 - Math.hypot(column + 0.5 - cx, row + 0.5 - cy))));
      }
    }
  };
  for (const place of stops) dot(place, REST);
  for (const place of drops) dot(place, FALL);
  return png(pixels);
}

function png(pixels: Float32Array): Buffer {
  const rows = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
  for (let row = 0; row < HEIGHT; row++) {
    for (let i = 0; i < WIDTH * 3; i++) rows[row * (WIDTH * 3 + 1) + 1 + i] = Math.round(pixels[row * WIDTH * 3 + i]!);
  }
  const part = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
    const frame = Buffer.alloc(8);
    frame.writeUInt32BE(data.length, 0);
    frame.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([frame.subarray(0, 4), body, frame.subarray(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', header), part('IDAT', deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0)),
  ]);
}
