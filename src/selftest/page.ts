import { ROBOTS } from '../day/robots.ts';
import { make } from '../dom.ts';
import { COURSE } from '../holes/index.ts';
import { playBack, unpack } from '../sim/record.ts';
import { selftest } from './selftest.ts';

/** `?selftest`: a page that says whether recorded races are exact in this browser. */
export function showSelftest(root: HTMLElement): void {
  const lines = selftest();
  const robots = ROBOTS.filter((robot) => playBack(unpack(robot.flicks), COURSE).end === robot.end).length;
  lines.push({ what: 'Recorded robots of this course that end on the same tick', same: robots, of: ROBOTS.length });
  const pass = lines.every((line) => line.same === line.of && line.of > 0);
  root.className = 'selftest';
  root.replaceChildren(
    make('h1', {}, pass ? 'This browser is exact' : 'This browser calculates differently'),
    make('p', {}, 'A recorded race is only a list of flicks. The page plays it again with the same physics, and it has to end on the same tick, 120 ticks to a second.'),
    make('table', { class: 'times', 'data-pass': String(pass) }, make('tbody', {}, ...lines.map((line) => make('tr', { class: line.same === line.of ? undefined : 'wrong' },
      make('td', {}, line.same === line.of ? '✓' : '✗'), make('td', {}, line.what), make('td', {}, `${line.same} of ${line.of}`))))),
    make('p', {}, make('a', { href: location.pathname.split('/').pop() || './' }, 'Back to the game')),
  );
}
