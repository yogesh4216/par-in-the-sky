import type { Entry } from '../day/day.ts';
import { make } from '../dom.ts';
import { ballPicture } from '../view/balls.ts';
import { seconds } from '../words.ts';

/** Today's best times. `mine` is always in the list, with its true place. */
export function fillTimes(table: HTMLTableElement, entries: readonly Entry[], rows: number, mine: string | null, ball = 9): void {
  if (entries.length === 0) {
    table.replaceChildren(make('tbody', {}, make('tr', {}, make('td', { class: 'empty', colspan: 3 }, 'Nobody yet. The first time goes here.'))));
    return;
  }
  const shown = entries.slice(0, rows);
  const own = mine === null ? undefined : entries.find((entry) => entry.name === mine && entry.kind === 'person');
  if (own && !shown.includes(own)) shown.push(own);
  table.replaceChildren(make('tbody', {}, ...shown.map((entry) => make('tr', { class: entry === own ? 'mine' : undefined },
    make('td', {}, String(entry.place)),
    make('td', {}, ...(entry.kind === 'person' ? [] : [ballPicture({ kind: entry.kind, colour: -1 }, ball)]), entry.name),
    make('td', {}, seconds(entry.end)),
  ))));
}
