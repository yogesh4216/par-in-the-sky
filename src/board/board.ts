import { DayBook, newDay } from '../day/day.ts';
import { ROBOTS } from '../day/robots.ts';
import { make, write } from '../dom.ts';
import { fillTimes } from '../game/lists.ts';
import { Race, type HandAct } from '../game/race.ts';
import { COURSE, COURSE_VERSION } from '../holes/index.ts';
import { ballPicture } from '../view/balls.ts';
import { CourseMap } from '../view/map.ts';
import { density, Pace } from '../view/pace.ts';
import { makeSky, type Sky } from '../view/sky.ts';
import { count, nth, parText, seconds } from '../words.ts';
import { Link, type FromBoard, type FromGame } from './link.ts';

/** The board runs this many ticks behind the player, so every message arrives before it is needed. */
const DELAY = 30;
/** After the last ball has finished, everything starts again. */
const PAUSE = 240;

/** The second screen. It gets the day and the hands' movements from the game window and runs the same physics itself. */
export class Board {
  readonly #root: HTMLElement;
  readonly #link: Link<FromBoard, FromGame>;
  readonly #book = new DayBook(newDay(1, false), ROBOTS, COURSE_VERSION);
  readonly #sky = make('canvas', { class: 'sky', 'aria-hidden': 'true' });
  readonly #mapCanvas = make('canvas', { class: 'map', role: 'img', 'aria-label': 'All nine holes with every ball on them' });
  readonly #map: CourseMap;
  readonly #pace = new Pace();
  readonly #people = make('p', { class: 'people' });
  readonly #now = make('div', { class: 'now' });
  readonly #nowName = make('b');
  readonly #nowPlace = make('span', { class: 'place' });
  readonly #nowClock = make('span', { class: 'clock' });
  readonly #invite = make('p', { class: 'invite' }, 'Swipe the ball. ', make('span', {}, 'Nine holes, about one minute.'));
  readonly #times = make('table', { class: 'times' });
  readonly #par = make('p', { class: 'par' });
  readonly #lastText = make('p', { class: 'last' });
  readonly #tag = make('span', { class: 'tag', hidden: true });

  #race: Race;
  #backdrop: Sky | null = null;
  #last = 0;
  #time = 0;
  #frames = 0;
  #name = '';
  #waiting: HandAct[] = [];
  /** The last tick we know everything about, and when we heard of it. */
  #known = 0;
  #knownAt = 0;
  #doneAt = 0;
  #film = false;
  #visitor: string | null = null;

  constructor(root: HTMLElement) {
    this.#root = root;
    root.className = 'board';
    document.documentElement.classList.add('board-page');
    this.#nowName.append('');
    this.#now.append(ballPicture('me', 20), this.#nowName, this.#nowPlace, this.#nowClock);
    root.replaceChildren(
      this.#sky,
      make('header', {}, make('h1', {}, 'Par in the Sky'), this.#people),
      make('div', { class: 'mapbox' }, this.#mapCanvas, this.#tag),
      make('footer', {}, this.#now, this.#invite),
      make('aside', {}, make('h2', {}, 'Fastest today'), this.#times, this.#par, this.#lastText),
    );
    this.#map = new CourseMap(this.#mapCanvas, COURSE, { dot: 5, me: 15, number: 40, columns: 3 });
    this.#race = new Race(COURSE, this.#book.rivals(), false);
    this.#link = new Link('board', (message) => this.#hear(message));
    this.#link.partner = window.opener as Window | null;
    this.#showDay();
    this.#showNow();

    new ResizeObserver(() => this.#layout()).observe(root);
    root.addEventListener('dblclick', () => void (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {}));
    this.#link.send({ kind: 'hello' });
    window.setInterval(() => this.#link.send({ kind: 'here' }), 2000);
  }

  run(): void {
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      const gap = Math.max(0, now - this.#last);
      this.#last = now;
      if (this.#pace.picture(gap)) this.#layout();
      this.advance(Math.min(0.25, gap / 1000), now);
      this.draw(now / 1000);
    };
    requestAnimationFrame(frame);
  }

  #hear(message: FromGame): void {
    switch (message.kind) {
      case 'day':
        this.#book.replace(message.day);
        this.#visitor = message.last;
        this.#showDay();
        break;
      case 'race':
        this.#begin(true);
        this.#name = message.name;
        this.#learn(message.tick, message.acts);
        break;
      case 'acts':
        if (this.#race.me) this.#learn(message.tick, message.acts);
        break;
      case 'idle':
        this.#begin(false);
        break;
      case 'film':
        this.#begin(false);
        this.#film = true;
        break;
    }
    this.#showNow();
  }

  #begin(withPlayer: boolean): void {
    this.#race = new Race(COURSE, this.#book.rivals(), withPlayer);
    this.#waiting = [];
    this.#time = 0;
    this.#known = 0;
    this.#knownAt = performance.now();
    this.#doneAt = 0;
    this.#film = false;
    this.#root.classList.remove('film-end');
  }

  #learn(tick: number, acts: readonly HandAct[]): void {
    this.#waiting.push(...acts);
    this.#known = tick;
    this.#knownAt = performance.now();
  }

  advance(dt: number, now: number): void {
    const race = this.#race;
    if (race.me && !race.finished) {
      // Never run past what we know: the next message may say that the player has the ball in the hand.
      const goal = Math.min(this.#known, this.#known + ((now - this.#knownAt) / 1000) * 120 - DELAY);
      for (let i = 0; i < 4000 && race.tick < goal && !race.finished; i++) {
        while (this.#waiting[0]?.[0] === race.tick) race.repeat(this.#waiting.shift()!);
        race.advance();
      }
      this.#time = 0;
      return;
    }
    this.#time += dt;
    while (this.#time >= 1 / 120) {
      this.#time -= 1 / 120;
      race.advance();
    }
    if (!race.crowdDone) return;
    this.#doneAt ||= race.tick;
    if (this.#film) this.#root.classList.add('film-end');
    else if (race.tick > this.#doneAt + PAUSE) this.#begin(false);
  }

  #showDay(): void {
    const { day, robots, visitors, par } = this.#book;
    write(this.#people, day.sample ? `Sample day: ${robots.length} robots race in place of visitors` : visitors === 0 ? 'Be the first today!' : `${count(visitors, 'player')} today`);
    const times = this.#book.list();
    fillTimes(this.#times, times, 10, null, 13);
    write(this.#par, `Par ${parText(par)}`);
    const last = times.find(({ name, robot }) => name === this.#visitor && !robot);
    write(this.#lastText, last ? `Last player: ${last.name}, ${nth(last.place)} of ${day.sample ? times.length : visitors}, ${seconds(last.end)} s` : '');
  }

  #showNow(): void {
    const playing = this.#race.me !== null;
    this.#now.hidden = !playing;
    this.#invite.hidden = playing;
    write(this.#nowName, this.#name);
    write(this.#tag, this.#name);
  }

  #layout(): void {
    const { clientWidth: width, clientHeight: height } = this.#root;
    if (!width || !height) return;
    const dense = density(this.#pace.sharpness);
    this.#sky.width = Math.round(width * dense);
    this.#sky.height = Math.round(height * dense);
    // The same condition as `orientation: portrait` in the styles.
    const upright = height >= width;
    // Away from every word: between holes 2 and 3, or in the empty place beside hole 9.
    const map = this.#mapCanvas.getBoundingClientRect();
    this.#backdrop = makeSky(width, height, dense, upright ? [(map.left + map.width * 0.75) / width, (map.top + map.height * 0.9) / height] : [0.455, 0.2]);
    const size = Math.min(Math.min(width, height) / 1080, Math.max(width, height) / 1920);
    this.#map.look = { dot: 5.5 * size, me: 17 * size, number: 40 * size, columns: upright ? 2 : 3 };
    this.#map.sharpness = this.#pace.sharpness;
    this.#map.resize();
  }

  draw(time: number): void {
    const race = this.#race;
    const { me } = race;
    if (this.#frames++ % 3 === 0) {
      const pen = this.#sky.getContext('2d')!;
      const dense = this.#sky.width / Math.max(1, this.#root.clientWidth);
      pen.setTransform(dense, 0, 0, dense, 0, 0);
      this.#backdrop?.draw(pen, time);
    }
    this.#map.draw(race.runners, me, race.tick);
    const visible = me !== null && me.mode !== 'done' && me.mode !== 'holed';
    this.#tag.hidden = !visible;
    if (visible) {
      const [x, y] = this.#map.place(me);
      const [edge, wide] = [this.#tag.offsetWidth / 2 + 6, this.#mapCanvas.clientWidth];
      this.#tag.style.transform = `translate(-50%, -165%) translate(${Math.max(edge, Math.min(wide - edge, x)).toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    if (!me || this.#frames % 6 !== 0) return;
    const { place, of, robots } = race.rank();
    write(this.#nowPlace, `${nth(place)} of ${of}${robots > 0 ? `, ${count(robots, 'robot')}` : ''}`);
    write(this.#nowClock, `${seconds(me.mode === 'done' ? me.end : race.tick)} s`);
  }

  fontsReady(): void {
    this.#map.repaint();
    this.#layout();
  }

  /** For the browser tests. */
  get race(): Race {
    return this.#race;
  }

  get scale(): number {
    return this.#map.scale;
  }
}
