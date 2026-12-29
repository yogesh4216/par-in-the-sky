/**
 * Plays the lab's test of hole 5 once more for all four shapes that Junie tried, and keeps where every ball was.
 * Same robots, same seeds: the numbers have to be the ones in Junie's run (`junie-hole-5.jsonl`), or this stops.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMainThread, Worker, workerData } from 'node:worker_threads';
import { COURSE } from '../src/holes/index.ts';
import { BEGINNER, learnCourse, robotRace, TYPICAL } from '../src/robots/golfer.ts';
import { seededRandom } from '../src/robots/random.ts';
import { newBall } from '../src/sim/ball.ts';
import type { Course, Hole } from '../src/sim/types.ts';

const HOLE = 4;
/** The game moves a ball on after 20 seconds. */
const LIMIT = 2400;
/** Places are kept 60 times in a second. */
export const SAMPLES = LIMIT / 2;
const out = join(import.meta.dirname, 'out');

if (isMainThread) {
  mkdirSync(out, { recursive: true });
  await Promise.all([0, 1, 2, 3].map((shape) => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: shape });
    worker.on('error', reject);
    worker.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Shape ${shape} failed.`))));
  })));
} else {
  const number = workerData as number;
  const tests = readFileSync(join(import.meta.dirname, 'junie-hole-5.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((line) => line.what === 'test_hole');
  const { shape, beginners } = tests[number].report as { shape: Hole; beginners: { movedOn: number; fell: number } };
  const course: Course = COURSE.map((hole, i) => (i === HOLE ? shape : hole));
  const known = learnCourse(course);
  const seeds = [...Array.from({ length: 1000 }, (_, i) => 170_000 + i), ...Array.from({ length: 500 }, (_, i) => 180_000 + i)];
  const places = new Int16Array(seeds.length * SAMPLES * 2);
  const ends: number[] = [];
  const stops: [number, number, number][] = [];
  const drops: [number, number, number][] = [];
  let fell = 0;
  seeds.forEach((seed, robot) => {
    const from = Math.floor(seededRandom(seed + 77)() * 6000);
    const [x, y] = shape.tee;
    const ball = { ...newBall(course), hole: HOLE, x, y, spotX: x, spotY: y, start: from };
    let moving = false;
    robotRace(known, seed, robot < 1000 ? BEGINNER : TYPICAL, {
      ball, from, onlyHole: HOLE,
      watch: (now, t, events) => {
        const since = t - from;
        if (robot < 1000) {
          for (const event of events) if (event.kind === 'fall') drops.push([Math.round(event.x), Math.round(event.y), since]);
          const rolls = now.mode === 'rolling' && !now.held && now.vx * now.vx + now.vy * now.vy > 0;
          if (moving && !rolls && now.mode === 'rolling') stops.push([Math.round(now.x), Math.round(now.y), since]);
          moving = rolls;
        }
        if (since % 2 !== 0 || since >= LIMIT) return;
        // A negative place across says that the ball is falling. The depth of the fall is in the other number.
        const at = (robot * SAMPLES + since / 2) * 2;
        places[at] = Math.round(now.x * 16);
        places[at + 1] = Math.round(now.y * 16);
        if (now.mode === 'falling') places[at] = -places[at]! - 1;
      },
    });
    ends.push(ball.splits.at(-1)! - from);
    if (robot < 1000 && ball.falls > 0) fell++;
  });
  const stuck = ends.slice(0, 1000).filter((ticks) => ticks >= LIMIT).length / 1000;
  if (stuck !== beginners.movedOn || fell / 1000 !== beginners.fell) throw new Error(`Shape ${number}: ${stuck} and ${fell / 1000}, but Junie saw ${beginners.movedOn} and ${beginners.fell}.`);
  console.log(`shape ${number}: ${(stuck * 100).toFixed(1)}% stuck, ${(fell / 10).toFixed(1)}% fell, as in Junie's run`);
  writeFileSync(join(out, `swarm-${number}.json`), JSON.stringify({ shape, stuck, ends, stops, drops }));
  if (number === 0 || number === 3) writeFileSync(join(out, `swarm-${number}.bin`), Buffer.from(places.buffer));
}
