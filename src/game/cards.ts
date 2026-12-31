import { make } from '../dom.ts';
import { ballPicture } from '../view/balls.ts';
import { count, gap, nth, parText, seconds } from '../words.ts';

const group = (kind: 'person' | 'robot', colours: readonly number[]) => make('span', { class: 'balls' }, ...colours.map((colour) => ballPicture({ kind, colour })));

export interface TitleFacts {
  readonly sample: boolean;
  readonly people: number;
  readonly robots: number;
  readonly golden: string | null;
  /** The next race becomes the golden ball. */
  readonly recording: string | null;
}

export function titleCard(facts: TitleFacts, lane: HTMLElement): Node[] {
  const others: Node[] = [];
  if (facts.sample) others.push(make('li', {}, group('robot', [4, 5, 3]), `${facts.robots} robots, in place of visitors`));
  if (facts.people > 0) others.push(make('li', {}, group('person', [4, 5, 3].slice(0, facts.people)), facts.people === 1 ? '1 player from today' : `${facts.people} players from today`));
  if (!facts.sample && facts.robots > 0) others.push(make('li', {}, group('robot', [-1, -1, -1]), 'Robots'));
  if (facts.golden) others.push(make('li', {}, make('span', { class: 'balls' }, ballPicture({ kind: 'gold', colour: 0 })), facts.golden));
  return [
    make('h1', {}, 'Par in the Sky'),
    facts.recording === null
      ? make('p', { class: 'goal' }, make('span', {}, 'Get your ball into 9 holes.'), ' ', make('span', {}, 'Be the fastest!'))
      : make('p', { class: 'goal' }, `The next race becomes the golden ball: ${facts.recording}.`),
    make('ul', { class: 'legend' }, make('li', {}, make('span', { class: 'balls' }, ballPicture('me')), 'You'), ...others),
    make('p', { class: 'how' }, 'Swipe the ball to the flag to start:'),
    lane,
  ];
}

interface Par {
  readonly ticks: number;
  readonly byRobots: boolean;
}

export interface EndFacts {
  readonly name: string;
  /** Race tick of the last cup, or null when the two minutes were over. */
  readonly end: number | null;
  readonly hole: number;
  /** Holes where the ball went in. */
  readonly holesDone: number;
  readonly place: number;
  readonly of: number;
  readonly robots: number;
  /** The place among everybody who played today, and how many that are. */
  readonly peoplePlace: number;
  readonly people: number;
  readonly par: Par;
  readonly inOne: number;
  readonly tip: string;
  readonly golden: { readonly name: string; readonly end: number } | null;
  /** This race is now the golden ball. */
  readonly becameGolden: boolean;
}

/** One sentence about the visitor and the golden ball. */
function duel({ name, end }: { readonly name: string; readonly end: number }, mine: number): string {
  if (mine === end) return `You and ${name} needed exactly the same time!`;
  return mine < end ? `You beat ${name} by ${gap(mine, end)}!` : `${name} was ${gap(mine, end)} faster.`;
}

const number = (value: string, text: string) => make('div', {}, make('b', {}, value), text);

export function endCard(facts: EndFacts, buttons: readonly HTMLButtonElement[]): Node[] {
  const row = make('div', { class: 'buttons' }, ...buttons);
  const inOne = number(String(facts.inOne), facts.inOne === 1 ? 'hole with one shot' : 'holes with one shot');
  if (facts.end === null) {
    return [make('h1', {}, `Time's up on hole ${facts.hole}`), make('div', { class: 'numbers' }, number(String(facts.holesDone), facts.holesDone === 1 ? 'hole done' : 'holes done'), inOne), make('p', { class: 'tip' }, facts.tip), row];
  }
  if (facts.becameGolden) return [make('h1', {}, 'The golden ball is ready'), make('div', { class: 'numbers' }, number(`${seconds(facts.end)} s`, 'to beat from now on'), inOne), row];

  const notes: Node[] = [];
  if (facts.robots > 0) {
    const robots = facts.robots === facts.of - 1 ? 'The others are all robots.' : `${count(facts.robots, 'of them is a robot', 'of them are robots')}.`;
    notes.push(make('p', { class: 'small' }, facts.people > 1 ? `${robots} Among today's ${facts.people} players you are ${nth(facts.peoplePlace)}.` : robots));
  }
  const par = facts.par.ticks;
  return [
    make('h1', {}, `You came ${nth(facts.place)} `, make('span', {}, `of ${facts.of} balls`)),
    ...notes,
    make('div', { class: 'numbers' },
      number(`${seconds(facts.end)} s`, 'your time'),
      seconds(facts.end) === seconds(par) ? number('Par!', 'right in the middle') : number(gap(facts.end, par), `${facts.end < par ? 'faster' : 'slower'} than par`),
      inOne),
    make('p', { class: 'small' }, `Par is ${parText(facts.par)}.`),
    ...(facts.golden ? [make('p', { class: 'golden' }, make('span', { class: 'balls' }, ballPicture({ kind: 'gold', colour: 0 })), duel(facts.golden, facts.end))] : []),
    make('p', { class: 'tip' }, facts.tip),
    make('p', { class: 'small' }, 'Your ball is called ', make('strong', {}, facts.name), '. It now races everyone who plays after you.'),
    row,
  ];
}

export function filmCard(people: number, robots: number, par: Par, table: HTMLTableElement, buttons: readonly HTMLButtonElement[]): Node[] {
  return [
    make('h1', {}, 'That was today'),
    make('p', { class: 'goal' }, `${count(people, 'player')}${robots > 0 ? ` and ${count(robots, 'robot')}` : ''}. Par was ${parText(par)}.`),
    table,
    make('div', { class: 'buttons' }, ...buttons),
  ];
}
