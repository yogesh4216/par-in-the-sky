import { COURSE_VERSION } from '../holes/index.ts';
import recorded from '../robots/recorded-races.json' with { type: 'json' };
import type { RobotRecording } from './day.ts';

/** Robot races recorded by `npm run robots`. They fit only the course they were played on. */
export const ROBOTS: readonly RobotRecording[] = recorded.course === COURSE_VERSION ? recorded.races : [];
