/** Records the robots that fill the course: `npm run robots`. Needed after every change of a hole. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { robotName } from '../src/day/names.ts';
import { courseVersion } from '../src/holes/index.ts';
import { BEGINNER, learnCourse, PRO, robotRace, TYPICAL, type Skill } from '../src/robots/golfer.ts';
import { seededRandom } from '../src/robots/random.ts';
import { pack, playBack, unpack } from '../src/sim/record.ts';
import { readCourse } from './lab/course.ts';

const COUNT = 239;
/** The page stops a race here, so a slower robot could not have finished. */
const LIMIT = 14_400;

const course = readCourse();
const known = learnCourse(course);
const races = [];
for (let i = 0; i < COUNT; i++) {
  // Evenly spread over the whole list, so the first 60 are as mixed as all of them: 10% pro, 45% typical, 45% beginner.
  const share = (i * 0.618034) % 1;
  const base = share < 0.1 ? PRO : share < 0.55 ? TYPICAL : BEGINNER;
  const random = seededRandom(900 + i);
  const hands = 0.85 + 0.3 * random();
  const skill: Skill = { ...base, direction: base.direction * hands, power: base.power * hands, think: base.think * (0.85 + 0.3 * random()) };
  let race = robotRace(known, 31_000 + i, skill);
  for (let again = 1; race.ball.end > LIMIT; again++) race = robotRace(known, 31_000 + i + again * 1000, skill);
  const flicks = pack(race.flicks);
  if (playBack(unpack(flicks), course).end !== race.ball.end) throw new Error(`Robot ${i} does not play back to the same tick.`);
  races.push({ name: robotName(i), end: race.ball.end, flicks });
}

const file = join(import.meta.dirname, '../src/robots/recorded-races.json');
writeFileSync(file, `{"course":"${courseVersion(course)}","races":[\n${races.map((race) => JSON.stringify(race)).join(',\n')}\n]}\n`);
const times = races.map((race) => race.end / 120).sort((a, b) => a - b);
console.log(`${COUNT} robots recorded. Fastest ${times[0]!.toFixed(1)} s, middle ${times[COUNT >> 1]!.toFixed(1)} s, slowest ${times[COUNT - 1]!.toFixed(1)} s.`);
