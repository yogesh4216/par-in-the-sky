/** What a day at the booth says about the course: `npm run report -- jan-5.day.json`. Only visitors count here, never robots. */
import { readFileSync } from 'node:fs';
import { readDay } from '../src/day/day.ts';
import { courseVersion } from '../src/holes/index.ts';
import { readCourse } from './lab/course.ts';
import { describeDay, measureDay } from './lab/day.ts';

const file = process.argv[2];
if (!file) {
  console.log('Which day file? For example: npm run report -- par-in-the-sky-2027-01-05.day.json');
  process.exitCode = 1;
} else {
  const course = readCourse();
  console.log(describeDay(measureDay(readDay(readFileSync(file, 'utf8')), course, courseVersion(course))));
}
