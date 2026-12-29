import { gateCentre } from '../sim/step.ts';
import type { Hole } from '../sim/types.ts';
import type { Frame } from './frame.ts';
import { drawRail, traceLand } from './island.ts';

const TURN = Math.PI * 2;
type Pen = CanvasRenderingContext2D;

const GATE = [[10, 'rgba(4,50,40,.38)', 21], [4, '#c98a00', 20], [0, '#ffce2e', 19], [-3, '#fff3c0', 5]] as const;

/** The parts of a hole that move or change: arrows on a slope, the cup, the gate. Drawn under the balls. */
export function drawHoleLive(pen: Pen, hole: Hole, frame: Frame, tick: number, cup: number, seconds: number): void {
  const s = frame.scale;
  if (hole.tilt) {
    pen.save();
    traceLand(pen, hole, frame, -14);
    pen.clip();
    pen.strokeStyle = 'rgba(255,255,255,.34)';
    pen.lineWidth = 5 * s;
    pen.lineCap = pen.lineJoin = 'round';
    const drift = (seconds * 38) % 74;
    for (let i = 0; i < 9; i++) {
      for (let j = -1; j < 7; j++) {
        const [x, y] = [90 + i * 100, 40 + j * 74 + drift + (i % 2) * 37];
        pen.beginPath();
        pen.moveTo(frame.x(x - 15, y - 8), frame.y(x - 15, y - 8));
        pen.lineTo(frame.x(x, y + 7), frame.y(x, y + 7));
        pen.lineTo(frame.x(x + 15, y - 8), frame.y(x + 15, y - 8));
        pen.stroke();
      }
    }
    pen.restore();
  }

  const [x, y, r] = [frame.x(...hole.cup), frame.y(...hole.cup), cup * s];
  for (const [dy, radius, colour] of [[0, r + 3 * s, '#fff'], [0, r, '#0a2a22'], [r * 0.28, r * 0.8, '#16473a']] as const) {
    pen.fillStyle = colour;
    pen.beginPath();
    pen.arc(x, y + dy, radius, 0, TURN);
    pen.fill();
  }
  if (hole.gate) {
    const centre = gateCentre(hole.gate, tick);
    drawRail(pen, frame, [hole.gate.x, centre - 60, hole.gate.x, centre + 60], GATE);
  }
}

/** The flag with the number of the hole. Drawn above the balls. */
export function drawFlag(pen: Pen, hole: Hole, number: number, frame: Frame, seconds: number): void {
  const s = frame.scale;
  const [x, y, pole] = [frame.x(...hole.cup), frame.y(...hole.cup), 74 * s];
  const wave = Math.sin(seconds * 5.3) * 3 * s;
  pen.strokeStyle = '#fff';
  pen.lineWidth = Math.max(2, 4 * s);
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(x, y);
  pen.lineTo(x, y - pole);
  pen.stroke();
  pen.fillStyle = '#f0432f';
  pen.beginPath();
  pen.moveTo(x, y - pole);
  pen.quadraticCurveTo(x + 24 * s, y - pole + 3 * s + wave, x + 48 * s, y - pole + 15 * s + wave);
  pen.quadraticCurveTo(x + 24 * s, y - pole + 22 * s + wave, x, y - pole + 31 * s);
  pen.fill();
  pen.fillStyle = '#fff';
  pen.font = `700 ${Math.max(9, 19 * s)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  pen.textAlign = 'center';
  pen.fillText(String(number), x + 14 * s, y - pole + 21 * s + wave * 0.4);
}
