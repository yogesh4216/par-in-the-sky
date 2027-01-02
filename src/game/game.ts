import { Link, type FromBoard, type FromGame } from '../board/link.ts';
import type { DayBook, SavedRace } from '../day/day.ts';
import type { DayStore } from '../day/store.ts';
import { button, make, write } from '../dom.ts';
import { COURSE, COURSE_VERSION } from '../holes/index.ts';
import { flickPower, SLOWEST_FLICK } from '../input/flick.ts';
import { attachHand } from '../input/hand.ts';
import { Keys } from '../input/keys.ts';
import { pack } from '../sim/record.ts';
import type { SimEvent } from '../sim/types.ts';
import type { Sound } from '../sound.ts';
import { Effects } from '../view/effects.ts';
import { makeLane, type Lane } from '../view/lane.ts';
import { CourseMap } from '../view/map.ts';
import { Pace } from '../view/pace.ts';
import { Stage } from '../view/stage.ts';
import { count, nth, seconds } from '../words.ts';
import { endCard, filmCard, titleCard } from './cards.ts';
import { raceFacts } from './facts.ts';
import { fillTimes } from './lists.ts';
import { Race, type Runner } from './race.ts';
import { tipFor } from './tip.ts';

type Phase = 'title' | 'count' | 'race' | 'end' | 'film';

const TICK = 1 / 120;
const COUNTDOWN = 1.95;
/** Seconds without any input until the title comes back, in a race and on the end card. */
const IDLE_RACE = 25;
const IDLE_END = 30;
/** The second screen says every two seconds that it is there. */
const BOARD_GONE = 5;
/** Buttons on a new card ignore presses this long, because the last flick may still be under way. */
const CARD_PAUSE = 600;

/** Runs the page the visitor plays on: title, countdown, race, end card, and back again without any help. */
export class Game {
  readonly root: HTMLElement;
  readonly stage: Stage;
  readonly book: DayBook;
  readonly link: Link<FromGame, FromBoard>;
  /** Name for the golden ball that the next race becomes, set by the staff. */
  goldenNext: string | null = null;
  /** Something the staff should know, for example that a race could not be saved. */
  trouble: string | null = null;
  /** The same game is open in a second window. */
  twice = false;
  /** Called when the day or anything around it has changed. */
  changed: () => void = () => {};

  phase: Phase = 'title';
  race: Race;
  readonly #store: DayStore;
  readonly #sound: Sound;
  readonly #effects = new Effects();
  readonly #calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  readonly #hand: { cancel(): void };
  readonly #keys = new Keys();
  readonly #pace = new Pace();
  readonly #view = make('section', { class: 'stage' });
  readonly #clock = make('b', {}, '0.0');
  readonly #holeText = make('span', {}, 'Hole 1 of 9');
  readonly #left = make('div', { class: 'hud left', hidden: true }, this.#clock, this.#holeText);
  readonly #rank = make('b', {}, '1st');
  readonly #of = make('span');
  readonly #robotsText = make('span', { class: 'robots' });
  readonly #right = make('div', { class: 'hud right', hidden: true }, this.#rank, this.#of, this.#robotsText);
  readonly #say = make('p', { class: 'say', role: 'status' });
  readonly #digit = make('div', { class: 'digit' });
  readonly #card = make('div', { class: 'card' });
  readonly #side = make('aside', { class: 'side' });
  readonly #map: CourseMap;
  readonly #times = make('table', { class: 'times' });
  readonly #sideNote = make('p', { class: 'note' });

  #last = 0;
  #time = 0;
  #sinceDraw = 0;
  #countdown = 0;
  #idle = 0;
  /** Hole of the last sign of life, for the count of people who walked away. */
  #touchedHole = 0;
  #sayLeft = 0;
  #look = 0;
  #frames = 0;
  #boardSeen = -Infinity;
  #boardThere = false;
  #actsSent = 0;
  #actsAt = 0;
  #name = '';
  #ahead: Runner | null = null;
  #place = 1;
  #placeAtCup = 1;
  #shotsAtTee = 0;
  #press: { x: number; y: number } | null = null;
  #lane: Lane | null = null;
  readonly #events: SimEvent[] = [];

  constructor(root: HTMLElement, book: DayBook, store: DayStore, sound: Sound) {
    this.root = root;
    this.book = book;
    this.#store = store;
    this.#sound = sound;
    const course = make('canvas', { class: 'course', 'aria-label': 'The hole you are playing. Press your ball and swipe it into the hole. With a keyboard: arrow keys aim, hold the space bar for power, let go to shoot.' });
    const map = make('canvas', { class: 'map', role: 'img', 'aria-label': 'All nine holes with every ball on them' });
    this.#view.append(course, this.#left, this.#right, this.#say, this.#digit, this.#card);
    this.#side.append(make('h2', {}, 'All balls, live'), map, make('h2', {}, 'Fastest today'), this.#times, this.#sideNote);
    root.replaceChildren(this.#view, this.#side);

    this.stage = new Stage(course, COURSE);
    this.#map = new CourseMap(map, COURSE, { dot: 2, me: 6, number: 15, columns: 3 });
    this.race = new Race(COURSE, book.rivals(), false);
    this.link = new Link('game', (message) => this.#fromBoard(message));

    this.#hand = attachHand(course, {
      canPress: (x, y) => {
        const { me } = this.race;
        if (this.phase !== 'race' || !me || me.mode !== 'rolling' || this.race.leaving || this.stage.sliding) return false;
        const [bx, by] = this.stage.place(me);
        return Math.hypot(x - bx, y - by) <= this.#reach();
      },
      ring: () => this.#ring(),
      touched: () => this.touched(),
      pressed: (x, y) => {
        this.#press = { x, y };
        this.#keys.on = false;
        this.#keys.reset();
        this.race.press();
      },
      flicked: (motion) => {
        this.#press = null;
        const speed = (motion.speed * 1000) / Math.min(this.stage.width, this.stage.height);
        if (speed < SLOWEST_FLICK) return this.race.drop();
        const [dx, dy] = this.stage.frame.toCourse(motion.x, motion.y);
        const power = flickPower(speed);
        this.race.flick(Math.atan2(dy, dx), power);
        this.stage.clearTrail();
        this.#sound.flick(power);
      },
      dropped: () => {
        this.#press = null;
        this.race.drop();
      },
    });
    course.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const { me } = this.race;
      const [bx, by] = me && this.phase === 'race' ? this.stage.place(me) : [-1000, -1000];
      const near = Math.hypot(event.offsetX - bx, event.offsetY - by) <= this.#reach();
      course.style.cursor = near ? 'grab' : 'default';
    });
    // Browsers block sound until somebody presses something. A moving mouse does not count.
    for (const name of ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const) window.addEventListener(name, () => this.#sound.wake(), true);
    window.addEventListener('keydown', (event) => {
      this.touched();
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement) return;
      if (this.phase === 'race') this.#keyDown(event);
      else if (this.phase === 'title' && (event.key === 'Enter' || event.key === ' ')) {
        this.#keys.on = true;
        this.#lane?.roll();
      }
    });
    window.addEventListener('keyup', (event) => {
      if (event.key.startsWith('Arrow')) this.#keys.turn(0);
      if (event.key === ' ') this.#keyShot();
    });
    new ResizeObserver(() => this.#layout()).observe(this.#view);
    this.#calm.addEventListener('change', () => this.#beCalm());
    this.#beCalm();
    this.toTitle();
  }

  #ring(): number {
    return Math.max(30, Math.min(60, 62 * this.stage.frame.scale));
  }

  #reach(): number {
    return Math.max(34, 46 * this.stage.frame.scale);
  }

  #keyDown(event: KeyboardEvent): void {
    const way = ({ ArrowLeft: -1, ArrowRight: 1 } as const)[event.key as 'ArrowLeft'];
    if (way) this.#keys.turn(way);
    else if (event.key !== ' ') return;
    // The page must not scroll.
    event.preventDefault();
    if (way || event.repeat || this.race.me?.mode !== 'rolling' || this.race.leaving || this.stage.sliding) return;
    this.#keys.charge();
    this.race.press();
  }

  /** The space bar is up: shoot with the power it has reached. */
  #keyShot(): void {
    const { power } = this.#keys;
    const { me } = this.race;
    if (power === null) return;
    if (this.phase === 'race' && me) {
      this.race.flick(this.#keys.angle(me, COURSE[me.hole]!), power);
      this.stage.clearTrail();
      this.#sound.flick(power);
    }
    this.#keys.reset();
  }

  #beCalm(): void {
    this.stage.calm = this.#effects.calm = this.#calm.matches;
  }

  /** Any sign of life. */
  touched(): void {
    this.#idle = 0;
    this.#touchedHole = this.race.me?.hole ?? 0;
  }

  /** Lets the page run by itself. Tests and the video move it step by step instead. */
  run(): void {
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      const gap = Math.max(0, now - this.#last);
      this.#last = now;
      if (this.#pace.picture(gap)) this.stage.sharpen(this.#pace.sharpness);
      // After a pause of the browser the race goes on where it was, it does not jump.
      this.advance(Math.min(0.1, gap / 1000));
      this.draw(now / 1000);
    };
    requestAnimationFrame(frame);
  }

  // ---- phases

  toTitle(): void {
    this.#leave();
    this.phase = 'title';
    this.#keys.on = false;
    this.#setRace(new Race(COURSE, this.book.rivals(), false));
    this.#name = '';
    const lane = makeLane(this.#calm.matches, () => this.touched(), () => this.#sound.flick(0.5), () => this.start());
    this.#lane = lane;
    const { finished, robots, golden, day } = this.book;
    this.#showCard(titleCard({ sample: day.sample, people: finished.length, robots: robots.length, golden: golden?.name ?? null, recording: this.goldenNext }, lane.element));
    this.link.send({ kind: 'idle' });
    this.refresh();
  }

  start(): void {
    this.#leave();
    this.phase = 'count';
    this.#name = this.goldenNext ?? this.book.nextName();
    this.#setRace(new Race(COURSE, this.book.rivals(), true));
    this.#card.hidden = true;
    this.#left.hidden = this.#right.hidden = false;
    this.#countdown = COUNTDOWN;
    this.#idle = 0;
    this.#touchedHole = 0;
    this.#place = this.#placeAtCup = this.race.runners.length + 1;
    this.#shotsAtTee = 0;
    write(this.#digit, '3');
    this.#sound.beep(false);
    this.#layout();
    this.#hud();
    this.say(`You are ${this.#name}`, COUNTDOWN);
    this.link.send({ kind: 'race', name: this.#name, tick: 0, acts: [] });
  }

  /** All balls of today at once, without a player. For the end of the day. */
  playFilm(): void {
    this.#leave();
    this.phase = 'film';
    this.#setRace(new Race(COURSE, this.book.rivals(), false));
    this.#card.hidden = true;
    this.#layout();
    this.say(`Today's ${count(this.race.runners.length, 'ball')}, all at once`, 6);
    this.link.send({ kind: 'film' });
  }

  #leave(): void {
    this.#hand.cancel();
    this.#lane?.remove();
    this.#lane = null;
    this.#press = null;
    this.#keys.reset();
    this.#left.hidden = this.#right.hidden = true;
    write(this.#digit, '');
    this.#sayLeft = 0;
    this.#say.classList.remove('on');
  }

  #setRace(race: Race): void {
    this.race = race;
    this.#time = 0;
    this.#look = 0;
    this.#actsSent = 0;
    this.#actsAt = 0;
    this.#ahead = null;
    this.#effects.clear();
    this.stage.jumpTo(0);
  }

  #finish(): void {
    const { race } = this;
    const me = race.me!;
    this.#sendActs();
    // The second screen would wait for the end of a race that the two minute limit has stopped.
    if (!race.finished) this.link.send({ kind: 'idle' });
    this.#leave();
    this.phase = 'end';
    this.#idle = 0;
    // Every number on the card comes from the recording, so the recording is checked each time, too.
    const facts = raceFacts(race.flicks, COURSE, race.tick);
    const finished = race.finished && facts.ball.end === me.end;
    if (race.finished && !finished) this.trouble = 'A race did not play back to the same tick. It was not saved.';

    // The plan to record somebody ends with the race. Only "Race again" on this card takes it up once more.
    const guest = this.goldenNext;
    this.goldenNext = null;
    const becameGolden = finished && guest !== null;
    if (finished || !race.finished) {
      const saved: SavedRace = { name: this.#name, at: Date.now(), end: finished ? me.end : 0, flicks: pack(race.flicks), course: COURSE_VERSION };
      if (becameGolden) {
        this.book.setGolden(saved);
        this.save();
      } else if (guest === null) {
        this.book.add(saved);
        this.#keep(this.#store.add(saved, this.book.day));
      }
    }

    const rivals = race.runners;
    const place = 1 + rivals.filter((rival) => rival.end < me.end).length;
    const people = this.book.finished;
    const again = button('Race again', () => {
      if (!becameGolden) this.goldenNext = guest;
      this.start();
    }, 'go');
    const next = button('Next player', () => this.toTitle());
    this.#showCard(endCard({
      name: this.#name, end: finished ? me.end : null, hole: Math.min(9, me.hole + 1), holesDone: facts.holes.filter((h) => !h.movedOn).length, place, of: rivals.length + 1,
      robots: rivals.filter((rival) => rival.kind === 'robot').length,
      peoplePlace: 1 + people.filter((race) => race.end < me.end).length, people: this.book.visitors, par: this.book.par,
      inOne: facts.holes.filter((hole) => hole.inOne).length, tip: tipFor(facts.shots, COURSE), golden: becameGolden ? null : this.book.golden, becameGolden,
    }, [again, next]));
    again.disabled = next.disabled = true;
    window.setTimeout(() => {
      again.disabled = next.disabled = false;
      if (again.isConnected) again.focus({ preventScroll: true });
    }, CARD_PAUSE);
    if (finished && place === 1) this.#effects.confetti(this.stage.width / 2, this.stage.height / 3, 90);
    this.#sound.cheer(finished && place === 1);
    this.refresh();
  }

  // ---- the day

  #keep(saving: Promise<void>): void {
    saving.catch(() => {
      this.trouble = 'The last race could not be saved. Save the day file now.';
      this.changed();
    });
  }

  /** Saves everything but the races, for example after a new golden ball. */
  save(): void {
    this.#keep(this.#store.update(this.book.day));
  }

  /** The lists beside the game and the second screen show the day as it is now. */
  refresh(): void {
    const { day, robots } = this.book;
    this.#fillSide();
    write(this.#sideNote, day.sample
      ? `Sample day: ${robots.length} robots race in place of visitors.`
      : robots.length > 0 ? `${count(this.book.visitors, 'player')} so far. ${count(robots.length, 'robot')} fill the course, and every player who finishes replaces one.` : `${count(this.book.visitors, 'player')} so far.`);
    this.link.send({ kind: 'day', day });
    this.changed();
  }

  /** As many of the best times as fit beside the game. */
  #fillSide(): void {
    const entries = this.book.list();
    for (let rows = 10; rows >= 2; rows--) {
      fillTimes(this.#times, entries, rows, this.book.last);
      if (this.#side.scrollHeight <= this.#side.clientHeight) return;
    }
  }

  /** Another day begins, or a saved one comes back. */
  async changeDay(day: DayBook['day']): Promise<void> {
    this.book.replace(day);
    this.goldenNext = null;
    this.toTitle();
    await this.#store.begin(day);
  }

  /** Puts buttons below the lists beside the game. */
  addToSide(...parts: Node[]): void {
    this.#side.append(...parts);
  }

  // ---- second screen

  get boardThere(): boolean {
    return this.#boardThere;
  }

  #fromBoard(message: FromBoard): void {
    this.#boardSeen = performance.now();
    if (message.kind === 'here' && this.#boardThere) return;
    this.#boardThere = true;
    this.root.classList.add('two-screens');
    this.changed();
    if (message.kind === 'here') return;
    this.link.send({ kind: 'day', day: this.book.day });
    if (this.phase === 'race' || this.phase === 'count') this.link.send({ kind: 'race', name: this.#name, tick: this.race.tick, acts: this.race.acts });
    if (this.phase === 'film') this.link.send({ kind: 'film' });
  }

  #toBoard(): void {
    if (this.#boardThere && performance.now() - this.#boardSeen > BOARD_GONE * 1000) {
      this.#boardThere = false;
      this.root.classList.remove('two-screens');
      this.changed();
    }
    const { acts, tick } = this.race;
    if (this.phase === 'race' && (acts.length > this.#actsSent || tick - this.#actsAt >= 12)) this.#sendActs();
  }

  #sendActs(): void {
    const { acts, tick } = this.race;
    this.link.send({ kind: 'acts', tick, acts: acts.slice(this.#actsSent) });
    this.#actsSent = acts.length;
    this.#actsAt = tick;
  }

  // ---- time

  /** Moves everything on by a part of a second. */
  advance(dt: number): void {
    this.#sinceDraw += dt;
    this.#effects.update(dt);
    this.stage.update(dt);
    this.#keys.update(dt);
    if (this.phase === 'count') this.#countDown(dt);
    else this.#runTicks(dt);
    if (this.#sayLeft > 0 && (this.#sayLeft -= dt) <= 0) this.#say.classList.remove('on');
    this.#toBoard();
  }

  #countDown(dt: number): void {
    const before = Math.ceil(this.#countdown / 0.65);
    this.#countdown -= dt;
    const now = Math.ceil(this.#countdown / 0.65);
    if (this.#countdown <= 0) {
      this.phase = 'race';
      this.#time = 0;
      write(this.#digit, '');
      this.say('Go!', 0.7);
      this.#sound.beep(true);
    } else if (now !== before) {
      write(this.#digit, String(now));
      this.#sound.beep(false);
    }
  }

  #runTicks(dt: number): void {
    const { race } = this;
    this.#time += dt;
    this.#events.length = 0;
    while (this.#time >= TICK) {
      this.#time -= TICK;
      race.advance(this.#events);
      if (race.me && race.tick % 3 === 0) this.stage.trace(race.me);
      if (this.phase === 'race' && race.over) {
        this.#react();
        this.#finish();
        return;
      }
    }
    if (this.phase === 'race') this.#watchPlayer(dt);
    else this.#watchCrowd(dt);
  }

  #watchPlayer(dt: number): void {
    const { me, shots, tick } = this.race;
    this.#react();
    if (!me) return;
    if (me.mode === 'holed' && me.timer <= 52 && me.hole < COURSE.length - 1) this.#toHole(me.hole + 1);
    else if (me.mode === 'rolling' && me.hole !== this.stage.hole) this.#toHole(me.hole);
    if (shots === 0 && tick > 90) this.say(this.#keys.on ? 'Arrow keys aim. Hold the space bar, let go to shoot.' : 'Swipe your ball into the hole!', 0.25);
    if (this.#frames % 4 === 0) this.#hud();
    this.#idle += dt;
    if (this.#idle <= IDLE_RACE) return;
    if (this.goldenNext === null) {
      this.book.walkedAway(this.#touchedHole);
      this.save();
    }
    this.goldenNext = null;
    this.toTitle();
  }

  #toHole(hole: number): void {
    if (hole === this.stage.hole) return;
    this.stage.slideTo(hole);
    this.#keys.reset();
    this.#shotsAtTee = this.race.shots;
  }

  /** Without a player the camera goes where most balls are. */
  #watchCrowd(dt: number): void {
    const { race } = this;
    this.#idle += dt;
    if (this.phase === 'end' && this.#idle > IDLE_END) return this.toTitle();
    if (race.crowdDone && this.phase === 'film') {
      if (this.#card.hidden) this.#filmEnds();
      return;
    }
    if (race.runners.length > 0 ? race.crowdDone : race.tick > 1200) this.#setRace(new Race(COURSE, this.book.rivals(), false));
    this.#look -= dt;
    if (this.#look > 0) return;
    const crowd = COURSE.map((_, hole) => this.race.runners.filter(({ playback: { ball } }) => ball.hole === hole && ball.mode !== 'done').length);
    const fullest = crowd.indexOf(Math.max(...crowd));
    const moves = crowd[fullest]! > 0 && fullest !== this.stage.hole;
    if (moves) this.stage.slideTo(fullest);
    this.#look = moves ? 2.4 : 0.4;
  }

  #filmEnds(): void {
    const table = make('table', { class: 'times' });
    fillTimes(table, this.book.list(), 10, null);
    this.#showCard(filmCard(this.book.visitors, this.book.robots.length, this.book.par, table, [button('Back to the start', () => this.toTitle(), 'go')]));
    this.#effects.confetti(this.stage.width / 2, this.stage.height / 3, 90);
    this.#sound.cheer(true);
  }

  /** Sounds, words and confetti for what just happened to the player's ball. */
  #react(): void {
    for (const event of this.#events) {
      this.#sound.event(event);
      const [x, y] = this.stage.place(event);
      const { scale } = this.stage.frame;
      if (event.kind === 'land') this.#effects.puff(x, y, 9, 7 * scale);
      if (event.kind === 'fall') this.stage.clearTrail();
      if (event.kind === 'moved-on') this.say("Time's up. Next hole!", 1.4);
      if (event.kind !== 'cup') continue;
      this.#hud();
      const passed = this.#placeAtCup - this.#place;
      this.#placeAtCup = this.#place;
      const inOne = this.race.shots - this.#shotsAtTee === 1;
      const words = inOne ? 'Hole in one!' : passed > 0 ? `Passed ${count(passed, 'ball')}!` : 'In!';
      this.#effects.word(words, Math.max(150, Math.min(this.stage.width - 150, x)), y - 88 * scale, 30);
      this.#effects.confetti(x, y, inOne ? 44 : 26);
      this.#sound.cheer(inOne);
    }
  }

  // ---- what the visitor sees

  say(text: string, time: number): void {
    write(this.#say, text);
    this.#say.classList.add('on');
    this.#sayLeft = time;
  }

  #hud(): void {
    const { me, tick } = this.race;
    if (!me) return;
    const { place, of, robots, ahead } = this.race.rank();
    this.#place = place;
    this.#ahead = this.race.shots > 0 ? ahead : null;
    write(this.#clock, seconds(me.mode === 'done' ? me.end : tick));
    write(this.#holeText, `Hole ${Math.min(COURSE.length, me.hole + 1)} of ${COURSE.length}`);
    write(this.#rank, nth(place));
    write(this.#of, `of ${of} balls`);
    write(this.#robotsText, robots > 0 ? `${count(robots, 'robot')}` : '');
  }

  #showCard(parts: Node[]): void {
    this.#card.replaceChildren(...parts);
    this.#card.hidden = false;
    this.#card.scrollTop = 0;
    this.#layout();
  }

  #layout(): void {
    const { clientWidth: width, clientHeight: height } = this.#view;
    if (!width || !height) return;
    // A ball in the hand would jump with the page.
    this.#hand.cancel();
    const top = this.#left.hidden ? 14 : 86;
    const bottom = this.#card.hidden ? 14 : this.#card.offsetHeight + 34;
    this.stage.resize(width, height, { left: 4, top, width: width - 8, height: Math.max(150, height - top - bottom) });
    this.#map.resize();
    this.#fillSide();
  }

  /** Paint again what was painted before the fonts arrived. */
  fontsReady(): void {
    this.#map.repaint();
    this.#layout();
  }

  draw(time: number): void {
    this.#frames++;
    const playing = this.phase === 'race';
    const press = this.#press && { ...this.#press, ring: this.#ring() };
    const { me } = this.race;
    const aim = playing && this.#keys.on && me?.mode === 'rolling' ? { angle: this.#keys.angle(me, COURSE[me.hole]!), power: this.#keys.power } : null;
    this.stage.draw(this.race, playing ? this.#ahead : null, { press, aim, hint: (playing || this.phase === 'count') && this.race.shots === 0 }, this.#effects, time);
    if (this.#frames % 2 === 0 && this.#side.clientWidth > 0) this.#map.draw(this.race.runners, this.race.me, this.race.tick);
    this.#lane?.draw(this.#sinceDraw, time);
    this.#sinceDraw = 0;
  }
}
