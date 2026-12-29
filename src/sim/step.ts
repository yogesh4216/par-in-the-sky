import { distanceToLand } from './land.ts';
import type { Ball, Course, Gate, SimEvent } from './types.ts';

const DT = 1 / 120;
const BALL_R = 13;
const CUP_R = 25;
const TIME_LIMIT = 2400;
const HOLED_TICKS = 84;
const FALLING_TICKS = 66;
const GRAVITY = 1500;
const WALL_HALF = 7;
const WALL_BOUNCE = 0.72;
const GATE_HALF_LEN = 60;
const GATE_HALF = 9;
const GATE_BOUNCE = 0.6;

export function gateCentre(gate: Gate, t: number): number {
  const phase = (t / 120 / gate.seconds) % 1;
  const w = phase < 0.5 ? -1 + phase * 4 : 3 - phase * 4;
  return gate.y + gate.swing * w;
}

export function cupRadius(ball: Ball, t: number): number {
  const seconds = (t - ball.start) / 120;
  if (seconds <= 8) return CUP_R;
  return Math.min(73, CUP_R + (seconds - 8) * 4);
}

export function step(ball: Ball, t: number, course: Course, events?: SimEvent[]): void {
  // 1. Done: stop.
  if (ball.mode === 'done') return;

  // 2. Not holed, and t - hole start >= 2400: moved on.
  if (ball.mode !== 'holed' && t - ball.start >= TIME_LIMIT) {
    ball.mode = 'holed';
    ball.timer = HOLED_TICKS;
    ball.held = false;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.movedOn++;
    ball.splits.push(t);
    if (events) events.push({ kind: 'moved-on', x: ball.x, y: ball.y, strength: 0 });
    return;
  }

  // 3. Holed: timer - 1.
  if (ball.mode === 'holed') {
    ball.timer--;
    if (ball.timer <= 0) {
      if (ball.hole + 1 >= course.length) {
        ball.mode = 'done';
        ball.end = t;
      } else {
        ball.hole++;
        const nextTee = course[ball.hole]!.tee;
        ball.x = nextTee[0];
        ball.y = nextTee[1];
        ball.vx = 0;
        ball.vy = 0;
        ball.z = 0;
        ball.vz = 0;
        ball.mode = 'rolling';
        ball.timer = 0;
        ball.spotX = ball.x;
        ball.spotY = ball.y;
        ball.held = false;
        ball.start = t;
      }
    }
    return;
  }

  // 4. Falling: timer - 1.
  if (ball.mode === 'falling') {
    ball.timer--;
    if (ball.timer <= 0) {
      ball.x = ball.spotX;
      ball.y = ball.spotY;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      ball.mode = 'rolling';
      ball.timer = 0;
    } else {
      ball.x += ball.vx * DT * 0.5;
      ball.y += ball.vy * DT * 0.5;
    }
    return;
  }

  // 5. Held: stop.
  if (ball.held) return;

  const hole = course[ball.hole]!;

  // 6. Air.
  if (ball.mode === 'air') {
    ball.x += ball.vx * DT;
    ball.y += ball.vy * DT;
    ball.vz -= GRAVITY * DT;
    ball.z += ball.vz * DT;
    if (ball.z <= 0) {
      ball.z = 0;
      if (distanceToLand(hole, ball.x, ball.y) <= 0) {
        ball.vx *= 0.82;
        ball.vy *= 0.82;
        const bounce = 0.28 * Math.abs(ball.vz);
        if (bounce > 70) {
          ball.vz = bounce;
        } else {
          ball.vz = 0;
          ball.mode = 'rolling';
        }
        if (events) events.push({ kind: 'land', x: ball.x, y: ball.y, strength: 0 });
      } else {
        ball.mode = 'falling';
        ball.timer = FALLING_TICKS;
        ball.falls++;
        ball.vz = 0;
        if (events) events.push({ kind: 'fall', x: ball.x, y: ball.y, strength: 0 });
      }
    }
    return;
  }

  // 7. Rolling.
  // 7.1 Speed 0 on a hole without tilt, bowl or gate: stop.
  let speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  const hasTilt = hole.tilt !== undefined;
  const hasBowl = hole.bowl !== undefined;
  const hasGate = hole.gate !== undefined;
  if (speed === 0 && !hasTilt && !hasBowl && !hasGate) return;

  const prevX = ball.x;
  const prevY = ball.y;
  const cupX = hole.cup[0];
  const cupY = hole.cup[1];

  // 7.2 Add up the pull.
  let ax = 0;
  let ay = 0;
  if (hole.tilt) {
    ax += hole.tilt[0];
    ay += hole.tilt[1];
  }
  const toCupX = cupX - ball.x;
  const toCupY = cupY - ball.y;
  const cupDist = Math.sqrt(toCupX * toCupX + toCupY * toCupY);
  if (hole.bowl) {
    if (cupDist < hole.bowl.radius && cupDist > 0) {
      const f = hole.bowl.pull / cupDist;
      ax += toCupX * f;
      ay += toCupY * f;
    }
  } else {
    if (cupDist < 95 && cupDist > 0) {
      const f = 150 / cupDist;
      ax += toCupX * f;
      ay += toCupY * f;
    }
  }

  // 7.3 Grass holds slow balls.
  const pullMag = Math.sqrt(ax * ax + ay * ay);
  if (speed < 6 && pullMag < 160 && !hasBowl && (cupDist >= 95 || hasTilt)) {
    ball.vx = 0;
    ball.vy = 0;
    if (!hasGate) return;
    ax = 0;
    ay = 0;
  }

  // 7.4 Add the pull to the velocity, then take off rolling slowdown, then move.
  ball.vx += ax * DT;
  ball.vy += ay * DT;
  speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed > 0) {
    const drag = hasBowl && cupDist < hole.bowl!.radius ? 0.62 : 1.05;
    const decel = (drag * speed + 80) * DT;
    const newSpeed = Math.max(0, speed - decel);
    const scale = newSpeed / speed;
    ball.vx *= scale;
    ball.vy *= scale;
  }
  ball.x += ball.vx * DT;
  ball.y += ball.vy * DT;

  // 7.5 Ramp.
  const ramp = hole.ramp;
  if (ramp && prevX < ramp.x && ball.x >= ramp.x && ball.y >= ramp.top && ball.y <= ramp.bottom && ball.vx > 300) {
    ball.mode = 'air';
    ball.vz = Math.min(560, ball.vx * 0.5);
    ball.z = 0.01;
    if (events) events.push({ kind: 'jump', x: ball.x, y: ball.y, strength: 0 });
    return;
  }

  // 7.6 Walls and gate bar.
  const walls = hole.walls;
  if (walls) {
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i]!;
      collideSegment(ball, w[0], w[1], w[2], w[3], WALL_HALF, WALL_BOUNCE, events);
    }
  }
  const gate = hole.gate;
  if (gate) {
    const cy = gateCentre(gate, t);
    collideSegment(ball, gate.x, cy - GATE_HALF_LEN, gate.x, cy + GATE_HALF_LEN, GATE_HALF, GATE_BOUNCE, events);
  }

  // 7.7 Bumpers.
  const bumpers = hole.bumpers;
  if (bumpers) {
    for (let i = 0; i < bumpers.length; i++) {
      const b = bumpers[i]!;
      const bx = b[0];
      const by = b[1];
      const br = b[2];
      const dx = ball.x - bx;
      const dy = ball.y - by;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDist = br + BALL_R;
      if (dist < minDist) {
        let nx: number;
        let ny: number;
        if (dist > 0) {
          nx = dx / dist;
          ny = dy / dist;
        } else {
          nx = 1;
          ny = 0;
        }
        ball.x = bx + nx * minDist;
        ball.y = by + ny * minDist;
        const vn = ball.vx * nx + ball.vy * ny;
        if (vn < 0) {
          const out = Math.max(360, -vn * 0.95);
          ball.vx += (out - vn) * nx;
          ball.vy += (out - vn) * ny;
          if (events) events.push({ kind: 'bumper', x: ball.x, y: ball.y, strength: 0 });
        }
      }
    }
  }

  // 7.8 Cup.
  const r = cupRadius(ball, t);
  const prevDx = prevX - cupX;
  const prevDy = prevY - cupY;
  const prevDist = Math.sqrt(prevDx * prevDx + prevDy * prevDy);
  const curDx = ball.x - cupX;
  const curDy = ball.y - cupY;
  const curDist = Math.sqrt(curDx * curDx + curDy * curDy);
  if (prevDist <= r + 4 && curDist <= r) {
    const ratio = curDist / r;
    const maxSpeed = 640 * (1 - 0.55 * ratio * ratio);
    const curSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (curSpeed < maxSpeed) {
      ball.mode = 'holed';
      ball.timer = HOLED_TICKS;
      ball.x = cupX;
      ball.y = cupY;
      ball.vx = 0;
      ball.vy = 0;
      ball.splits.push(t);
      if (events) events.push({ kind: 'cup', x: cupX, y: cupY, strength: 0 });
      return;
    }
  }

  // 7.9 Cloud edge.
  const s = distanceToLand(hole, ball.x, ball.y);
  if (s > -9) {
    const eps = 1.5;
    const gx = distanceToLand(hole, ball.x + eps, ball.y) - distanceToLand(hole, ball.x - eps, ball.y);
    const gy = distanceToLand(hole, ball.x, ball.y + eps) - distanceToLand(hole, ball.x, ball.y - eps);
    const gLen = Math.sqrt(gx * gx + gy * gy);
    let nx = 0;
    let ny = 0;
    if (gLen > 0) {
      nx = gx / gLen;
      ny = gy / gLen;
    }
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn > 0 && vn < 300) {
      ball.vx -= 1.4 * vn * nx;
      ball.vy -= 1.4 * vn * ny;
      const push = s + 9;
      ball.x -= push * nx;
      ball.y -= push * ny;
    } else if (s > 5) {
      ball.mode = 'falling';
      ball.timer = FALLING_TICKS;
      ball.falls++;
      if (events) events.push({ kind: 'fall', x: ball.x, y: ball.y, strength: 0 });
    }
  }
}

function collideSegment(
  ball: Ball,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfThick: number,
  bounce: number,
  events?: SimEvent[],
): void {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const wx = ball.x - x0;
  const wy = ball.y - y0;
  const lenSq = vx * vx + vy * vy;
  let proj = lenSq === 0 ? 0 : (wx * vx + wy * vy) / lenSq;
  if (proj < 0) proj = 0;
  else if (proj > 1) proj = 1;
  const px = x0 + proj * vx;
  const py = y0 + proj * vy;
  const dx = ball.x - px;
  const dy = ball.y - py;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const minDist = halfThick + BALL_R;
  if (dist < minDist) {
    let nx: number;
    let ny: number;
    if (dist > 0) {
      nx = dx / dist;
      ny = dy / dist;
    } else {
      // Fall back to perpendicular of the segment if exactly on the centerline.
      const len = Math.sqrt(lenSq);
      if (len > 0) {
        nx = -vy / len;
        ny = vx / len;
      } else {
        nx = 1;
        ny = 0;
      }
    }
    ball.x = px + nx * minDist;
    ball.y = py + ny * minDist;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      const impact = -vn;
      ball.vx -= (1 + bounce) * vn * nx;
      ball.vy -= (1 + bounce) * vn * ny;
      if (events && impact > 40) {
        events.push({ kind: 'wall', x: ball.x, y: ball.y, strength: impact });
      }
    }
  }
}
