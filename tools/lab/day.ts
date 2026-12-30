import type { Day } from '../../src/day/day.ts';
import { raceFacts } from '../../src/game/facts.ts';
import { RACE_LIMIT } from '../../src/game/race.ts';
import { unpack } from '../../src/sim/record.ts';
import type { Course } from '../../src/sim/types.ts';
import { count } from '../../src/words.ts';

export interface HoleOfDay {
  readonly hole: number;
  readonly name: string;
  /** Visitors who played this hole to its end. */
  readonly visitors: number;
  readonly seconds: number;
  /** Shares of these visitors. */
  readonly movedOn: number;
  readonly fell: number;
  readonly inOne: number;
  readonly walkedAway: number;
  /** Middle of the square of 100 × 100 units with the most falls. */
  readonly mostFalls: readonly [x: number, y: number] | null;
}

export interface DayReport {
  readonly began: number;
  readonly sample: boolean;
  readonly visitors: number;
  readonly finished: number;
  readonly walkedAway: number;
  readonly otherCourse: number;
  readonly seconds: number;
  readonly holes: readonly HoleOfDay[];
  /** The two holes that cost visitors the most, the worst first. */
  readonly worst: readonly [HoleOfDay, HoleOfDay];
}

const middle = (numbers: readonly number[]): number => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? NaN;

function fullestSquare(places: readonly (readonly [number, number])[]): [number, number] | null {
  const squares = new Map<string, number>();
  for (const [x, y] of places) {
    const square = `${Math.floor(x / 100)} ${Math.floor(y / 100)}`;
    squares.set(square, (squares.get(square) ?? 0) + 1);
  }
  const fullest = [...squares].sort((a, b) => b[1] - a[1])[0];
  return fullest ? (fullest[0].split(' ').map((n) => Number(n) * 100 + 50) as [number, number]) : null;
}

/** A lost visitor is worse than a moved on ball, and that is worse than a fall. */
const trouble = ({ visitors, walkedAway, movedOn, fell }: HoleOfDay): number => (walkedAway / Math.max(1, visitors + walkedAway)) * 3 + movedOn * 2 + fell * 0.2;

/** Plays every race of a day again and counts what happened on each hole. */
export function measureDay(day: Day, course: Course, version: string): DayReport {
  const races = day.races.filter((race) => race.course === version);
  const played = races.map((race) => raceFacts(unpack(race.flicks), course, race.end > 0 ? undefined : RACE_LIMIT).holes);
  const finished = races.filter((race) => race.end > 0);
  const holes = course.map(({ name }, i): HoleOfDay => {
    const here = played.flatMap((holes) => holes[i] ?? []);
    const share = (test: (hole: (typeof here)[number]) => boolean) => here.filter(test).length / Math.max(1, here.length);
    return {
      hole: i + 1, name, visitors: here.length,
      seconds: middle(here.map((hole) => hole.ticks)) / 120,
      movedOn: share((hole) => hole.movedOn),
      fell: share((hole) => hole.falls.length > 0),
      inOne: share((hole) => hole.inOne),
      walkedAway: day.left[i] ?? 0,
      mostFalls: fullestSquare(here.flatMap((hole) => hole.falls)),
    };
  });
  const [first, second] = [...holes].sort((a, b) => trouble(b) - trouble(a));
  return {
    began: day.began, sample: day.sample, visitors: races.length, finished: finished.length,
    walkedAway: day.left.reduce((sum, n) => sum + n, 0), otherCourse: day.races.length - races.length,
    seconds: middle(finished.map((race) => race.end)) / 120, holes, worst: [first!, second!],
  };
}

const percent = (share: number) => `${Math.round(share * 100)}%`;
const time = (seconds: number) => (Number.isNaN(seconds) ? '-' : `${seconds.toFixed(1)} s`);

export function describeDay(report: DayReport): string {
  const row = (cells: readonly string[]) => cells.map((cell, i) => (i === 0 ? cell.padEnd(15) : cell.padStart([0, 9, 12, 10, 6, 8, 13, 22][i]!))).join('');
  const { visitors, finished, walkedAway, otherCourse, worst } = report;
  return [
    `Day of ${new Date(report.began).toISOString().slice(0, 10)}. People, not robots.`,
    `${count(visitors, 'race')}: ${finished} finished, ${visitors - finished} stopped by the two minute limit. ${walkedAway} visitors walked away before the end. Middle time ${time(report.seconds)}.`,
    ...(otherCourse > 0 ? [`${count(otherCourse, 'race is', 'races are')} left out: played on another version of the course.`] : []),
    '',
    row(['Hole', 'visitors', 'middle time', 'moved on', 'fell', 'in one', 'walked away', 'most falls around']),
    ...report.holes.map((hole) => row([
      `${hole.hole} ${hole.name}`, String(hole.visitors), time(hole.seconds), percent(hole.movedOn), percent(hole.fell), percent(hole.inOne), String(hole.walkedAway),
      hole.mostFalls ? `x ${hole.mostFalls[0]}, y ${hole.mostFalls[1]}` : '-',
    ])),
    '',
    `The two worst holes: ${worst.map((hole) => `${hole.hole} (${hole.name}: ${percent(hole.movedOn)} moved on, ${percent(hole.fell)} fell, ${hole.walkedAway} walked away)`).join(' and ')}.`,
    `To repair one, tell Junie: "Visitors had trouble on hole ${worst[0].hole}. Fix it."`,
  ].join('\n');
}
