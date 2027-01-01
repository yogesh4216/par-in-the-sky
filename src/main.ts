import './style.css';
import { Board } from './board/board.ts';
import { DayBook, newDay } from './day/day.ts';
import { ROBOTS } from './day/robots.ts';
import { openStore } from './day/store.ts';
import { button, make, write } from './dom.ts';
import { Game } from './game/game.ts';
import { openBoard, setSound, soundWasOff, StaffPanel } from './game/staff.ts';
import { COURSE_VERSION } from './holes/index.ts';
import { showSelftest } from './selftest/page.ts';
import { unpack } from './sim/record.ts';
import { Sound } from './sound.ts';

const root = document.querySelector<HTMLElement>('#app')!;
const query = new URLSearchParams(location.search);

/** Canvas does not wait for fonts, so it has to be told when they are there. */
function afterFonts(repaint: () => void): void {
  void Promise.all(['400 30px "Lilita One"', '700 20px "Barlow Condensed"', '600 20px "Barlow Condensed"'].map((font) => document.fonts.load(font))).then(repaint, () => {});
}

/** Keeps the screen on, where the browser allows it. */
function stayAwake(): void {
  const ask = () => void navigator.wakeLock?.request('screen').catch(() => {});
  ask();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') ask();
  });
}

function startBoard(): void {
  const board = new Board(root);
  document.title = 'Par in the Sky, second screen';
  afterFonts(() => board.fontsReady());
  board.run();
  stayAwake();
  Object.assign(window, { parInTheSky: { board } });
}

async function startGame(): Promise<void> {
  // A booth opens the file from disk and starts with an empty day. On the web a sample day shows what a full one looks like,
  // and `?booth` shows the empty one. Each of the two is saved for itself.
  const booth = query.has('booth');
  const name = booth ? 'par-in-the-sky-booth' : 'par-in-the-sky';
  const store = await openStore(name);
  let day = await store.load();
  if (!day) {
    day = newDay(Date.now(), location.protocol !== 'file:' && !booth);
    await store.begin(day).catch(() => {});
  }
  const book = new DayBook(day, ROBOTS, COURSE_VERSION);
  const sound = new Sound();
  sound.on = !soundWasOff();
  root.className = 'game';
  const game = new Game(root, book, store, sound);
  const staff = new StaffPanel(game, store, sound);

  const soundButton = button('', () => setSound(sound, !sound.on));
  sound.changed = () => write(soundButton, `Sound: ${sound.on ? 'on' : 'off'}`);
  sound.changed();
  game.addToSide(make('div', { class: 'buttons' }, button('Second screen', () => openBoard(game)), soundButton, button('Staff', () => staff.open())));

  // Two open games would not see each other's players.
  const others = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(`${name}-games`);
  others?.addEventListener('message', ({ data }) => {
    // A new window says hello, and the others say that they are here. After a goodbye, a third one may still be there.
    if (data !== 'here') others.postMessage(data === 'hello' ? 'here' : 'hello');
    game.twice = data !== 'bye';
    game.changed();
  });
  others?.postMessage('hello');
  window.addEventListener('pagehide', () => others?.postMessage('bye'));

  afterFonts(() => game.fontsReady());
  game.run();
  stayAwake();
  // A handle for the browser tests and for curious people. The game itself never reads it.
  const robots = (n: number) => unpack(ROBOTS[n % ROBOTS.length]!.flicks);
  Object.assign(window, { parInTheSky: { game, book, store, robots } });
}

if (query.has('board')) startBoard();
else if (query.has('selftest')) showSelftest(root);
else void startGame();
