/** Robot golfers test the course. `npm run lab` plays all nine holes, `npm run lab -- 5` only hole 5. `--seed 2` plays other races. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { readCourse } from './lab/course.ts';
import { describeCourse, describeHole, measureCourse, measureHole } from './lab/measure.ts';
import { drawHole } from './lab/picture.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { seed: { type: 'string', default: '1' }, 'no-pictures': { type: 'boolean', default: false } } });
const seed = Number(values.seed);
const folder = join(import.meta.dirname, '../lab');
const course = readCourse();
const began = performance.now();

function savePicture(hole: number, report: Awaited<ReturnType<typeof measureHole>>): string {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `hole-${hole}.png`);
  writeFileSync(file, drawHole(course[hole - 1]!, report.stops, report.drops));
  return relative(process.cwd(), file);
}

if (positionals.length > 0) {
  const hole = Number(positionals[0]);
  const report = await measureHole(course, hole, seed);
  console.log(describeHole(report));
  if (!values['no-pictures']) console.log(`Picture: ${savePicture(hole, report)}`);
  process.exitCode = report.pass ? 0 : 1;
} else {
  const report = await measureCourse(course, seed);
  console.log(describeCourse(report));
  if (!values['no-pictures']) {
    for (let hole = 1; hole <= course.length; hole++) savePicture(hole, await measureHole(course, hole, seed, 200));
    console.log(`Pictures: ${relative(process.cwd(), folder)}/hole-1.png to hole-9.png`);
  }
  process.exitCode = report.pass ? 0 : 1;
}
console.log(`${((performance.now() - began) / 1000).toFixed(0)} s, seed ${seed}`);
