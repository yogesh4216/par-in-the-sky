import { newDay, readDay, writeDay } from '../day/day.ts';
import type { DayStore } from '../day/store.ts';
import { button, make } from '../dom.ts';
import type { Sound } from '../sound.ts';
import { count, seconds } from '../words.ts';
import type { Game } from './game.ts';

const HOLD_KEY = 2000;
const HOLD_CORNER = 3000;
/** Pixels from the top left corner that count as the corner. */
const CORNER = 90;

/** Opens the second screen. Both windows run from the same file. */
export function openBoard(game: Game): void {
  const page = location.href.split(/[?#]/)[0]!;
  const board = window.open(`${page}?board`, 'par-in-the-sky-board', 'popup,width=1280,height=720');
  if (board) game.link.partner = board;
  else game.say('This browser blocks the second window. Please allow it.', 5);
}

/** Everything the staff of a booth needs. Visitors never see it: it opens by holding S, or a finger in the top left corner. */
export class StaffPanel {
  readonly #game: Game;
  readonly #store: DayStore;
  readonly #sound: Sound;
  readonly #dialog = make('dialog', { class: 'staff', 'aria-label': 'For the staff' });

  constructor(game: Game, store: DayStore, sound: Sound) {
    this.#game = game;
    this.#store = store;
    this.#sound = sound;
    document.body.append(this.#dialog);
    this.#dialog.addEventListener('close', () => this.#dialog.replaceChildren());
    game.changed = () => {
      if (this.#dialog.open) void this.#show();
    };

    let timer = 0;
    const stop = () => window.clearTimeout(timer);
    window.addEventListener('keydown', (event) => {
      if (event.key.toLowerCase() !== 's' || event.repeat || event.target instanceof HTMLInputElement) return;
      stop();
      timer = window.setTimeout(() => this.open(), HOLD_KEY);
    });
    window.addEventListener('keyup', stop);
    window.addEventListener('pointerdown', (event) => {
      stop();
      if (event.clientX < CORNER && event.clientY < CORNER) timer = window.setTimeout(() => this.open(), HOLD_CORNER);
    }, true);
    for (const name of ['pointerup', 'pointercancel'] as const) window.addEventListener(name, stop, true);
  }

  open(): void {
    if (this.#dialog.open) return;
    void this.#show();
    this.#dialog.showModal();
  }

  async #show(): Promise<void> {
    const game = this.#game;
    const { day, visitors, finished, golden } = game.book;
    const spare = await this.#store.spare().catch(() => null);
    const left = day.left.reduce((sum, n) => sum + n, 0);
    const saved = {
      database: 'Every race is saved on this computer at once.',
      simple: 'Every race is saved in this browser.',
      memory: 'This browser saves nothing. Save the day file before you close it.',
    }[this.#store.kind];
    const line = (...parts: (Node | string)[]) => make('div', { class: 'line' }, ...parts);
    const parts: Node[] = [
      make('h2', {}, 'For the staff'),
      make('p', {}, `${day.sample ? 'Sample day. ' : ''}${count(visitors, 'player')} today${left > 0 ? `, ${left} walked away in the middle` : ''}. ${saved}`),
    ];
    if (game.trouble) parts.push(make('p', { class: 'trouble', role: 'alert' }, game.trouble));

    parts.push(line(
      button(game.boardThere ? 'Second screen is open' : 'Open the second screen', () => openBoard(game)),
      button('Full screen', () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})),
      button(`Sound: ${this.#sound.on ? 'on' : 'off'}`, () => {
        setSound(this.#sound, !this.#sound.on);
        game.refresh();
      }),
    ));

    const name = make('input', { type: 'text', maxlength: 18, placeholder: 'Golden ball', 'aria-label': 'Name on the golden ball' });
    // The panel is painted again when something changes. What somebody types meanwhile must stay.
    const typed = this.#dialog.querySelector<HTMLInputElement>('input[type=text]');
    const typing = typed !== null && typed === document.activeElement;
    name.value = typed?.value ?? '';
    parts.push(make('h3', {}, 'Golden ball'), make('p', {}, golden ? `${golden.name}: ${seconds(golden.end)} s. Everybody races it today.` : 'Let a guest or somebody from your team set a time that everybody races today.'), line(
      name,
      button(golden ? 'Record a new one' : 'Record it', () => {
        game.goldenNext = name.value.trim() || 'Golden ball';
        this.#dialog.close();
        game.toTitle();
      }),
      ...(golden ? [button('Remove it', () => {
        game.book.setGolden(null);
        game.save();
        game.toTitle();
      })] : []),
    ));

    const file = make('input', { type: 'file', accept: '.json', hidden: true });
    file.addEventListener('change', async () => {
      try {
        const loaded = readDay(await file.files![0]!.text());
        await game.changeDay(loaded);
        game.trouble = null;
      } catch (problem) {
        game.trouble = problem instanceof Error ? problem.message : 'The file could not be read.';
      }
      game.changed();
    });
    parts.push(make('h3', {}, 'The day'), line(
      button('Play the day film', () => {
        this.#dialog.close();
        game.playFilm();
      }),
      button('Save day file', () => saveFile(`par-in-the-sky-${dateOf(day.began)}.day.json`, writeDay(day))),
      button('Load day file', () => file.click()),
      file,
    ), line(
      // Only players who finished have a ball on the course.
      this.#askTwice('New day', `Really? ${finished.length === 0 ? 'The course starts again' : finished.length === 1 ? 'The ball of 1 player leaves the course' : `The balls of ${finished.length} players leave the course`}.`, 'Yes, start a new day', () => game.changeDay(newDay(Date.now(), false))),
      ...(day.sample ? [] : [this.#askTwice('Sample day', 'Really? Robots stand in for visitors, and the balls of today leave the course.', 'Yes, show the sample day', () => game.changeDay(newDay(Date.now(), true)))]),
      ...(spare ? [this.#askTwice(`Back to the day before (${count(spare.races.length, 'player')})`, 'Really? Today and the day before change places.', 'Yes, go back', () => game.changeDay(spare))] : []),
    ));
    if (location.protocol !== 'file:') {
      parts.push(make('h3', {}, 'For a booth'), make('p', {}, 'The whole game is one file. Copy it to the computer of the booth and open it there. It needs no network.'), line(
        make('a', { class: 'button', href: location.pathname, download: 'par-in-the-sky.html' }, 'Download the booth file'),
      ));
    }
    parts.push(line(button('Close', () => this.#dialog.close(), 'go')));
    this.#dialog.replaceChildren(...parts);
    if (typing) name.focus();
  }

  /** The first press only asks. The second one does it. */
  #askTwice(text: string, question: string, yes: string, act: () => Promise<void>): HTMLElement {
    const box = make('div', { class: 'ask' });
    const first = button(text, () => {
      const no = button('No', () => box.replaceChildren(first));
      box.replaceChildren(make('p', {}, question), button(yes, () => {
        this.#dialog.close();
        act().catch(() => {
          this.#game.trouble = 'The new day could not be saved in this browser.';
        });
      }, 'danger'), no);
      no.focus();
    });
    box.append(first);
    return box;
  }
}

/** 2026-12-29, in the time zone of the booth. */
const dateOf = (time: number) => new Date(time).toLocaleDateString('sv-SE');

function saveFile(name: string, text: string): void {
  const link = make('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const SOUND_KEY = 'par-in-the-sky-sound';

export function setSound(sound: Sound, on: boolean): void {
  sound.on = on;
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

export function soundWasOff(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === 'off';
  } catch {
    return false;
  }
}
