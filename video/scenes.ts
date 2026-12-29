import { newDay, type Day } from '../src/day/day.ts';
import { nameFor } from '../src/day/names.ts';
import { ROBOTS } from '../src/day/robots.ts';
import { COURSE, COURSE_VERSION } from '../src/holes/index.ts';
import { learnCourse, PRO, robotRace } from '../src/robots/golfer.ts';
import { seededRandom } from '../src/robots/random.ts';
import { pack, playBack, startPlayback, stepPlayback, unpack } from '../src/sim/record.ts';
import maths from '../src/sim/maths.ts?raw';
import type { Hole } from '../src/sim/types.ts';
import { ballPicture, BALL_RADIUS, drawBall, paintSprites } from '../src/view/balls.ts';
import { makeFrame, type Frame } from '../src/view/frame.ts';
import { drawFlag, drawHoleLive } from '../src/view/hole.ts';
import { drawIsland } from '../src/view/island.ts';
import { makeSky } from '../src/view/sky.ts';
import { deliver, Hand, make, Screen, SECOND, until } from './screen.ts';
import { onBeat, onHalfBeat, speak, type Scene } from './studio.ts';

const set = document.querySelector('#set')!;
const front = document.querySelector('#front')!;
const caption = document.querySelector<HTMLElement>('#caption')!;
const pen = document.querySelector<HTMLCanvasElement>('#hand')!.getContext('2d')!;

/** The race of the film: planned by a robot golfer, played by a scripted hand on the real page. */
const planned = robotRace(learnCourse(COURSE), 1360, { ...PRO, think: 0.5, direction: 0.034 }).flicks;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (share: number) => {
  const s = clamp(share);
  return s * s * (3 - 2 * s);
};
const between = (from: number, to: number, share: number) => from + (to - from) * share;

/** Shows something from one second to another, with a short fade. */
function fade(element: HTMLElement, time: number, from: number, to: number, rise = 0): void {
  const strength = Math.min(ease((time - from) / 0.22), 1 - ease((time - to) / 0.22));
  element.style.opacity = String(strength);
  element.style.visibility = strength > 0 ? 'visible' : 'hidden';
  if (rise) element.style.transform = `translateY(${(1 - ease((time - from) / 0.3)) * rise}px)`;
}

const trail: [number, number, number][] = [];

/** The pointer, and a light line where it has just been. */
function drawPointer(screen: Screen, time: number, strength = 1): void {
  pen.clearRect(0, 0, 1920, 1080);
  const { hand } = screen;
  if (!hand || strength <= 0) return;
  const [x, y] = screen.toPicture(hand.at);
  trail.push([x, y, time]);
  while (trail[0] && time - trail[0][2] > 0.2) trail.shift();
  pen.globalAlpha = strength;
  pen.lineCap = 'round';
  for (let i = 1; i < trail.length; i++) {
    const [x0, y0] = trail[i - 1]!;
    const [x1, y1, at] = trail[i]!;
    if (Math.hypot(x1 - x0, y1 - y0) < 2) continue;
    const fresh = 1 - (time - at) / 0.2;
    pen.strokeStyle = `rgba(255,206,46,${0.75 * fresh})`;
    pen.lineWidth = 16 * fresh;
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.lineTo(x1, y1);
    pen.stroke();
  }
  pen.save();
  pen.translate(x, y);
  pen.scale(1.75, 1.75);
  if (hand.held) {
    pen.fillStyle = 'rgba(255,206,46,.45)';
    pen.beginPath();
    pen.arc(0, 0, 17, 0, Math.PI * 2);
    pen.fill();
    pen.scale(0.88, 0.88);
  }
  pen.beginPath();
  for (const [px, py] of [[0, 0], [0, 23], [5.4, 18], [9.2, 26.4], [13.2, 24.6], [9.5, 16.4], [17, 16.4]] as const) pen.lineTo(px, py);
  pen.closePath();
  pen.lineJoin = 'round';
  pen.strokeStyle = '#06243d';
  pen.lineWidth = 3.6;
  pen.stroke();
  pen.fillStyle = '#fff';
  pen.fill();
  pen.restore();
  pen.globalAlpha = 1;
}

/** Middle and size of the one big window. */
const MAIN = [960, 458, 1.2] as const;
/** The same place for the second screen, which has more pixels. */
const MAIN_BOARD = [960, 458, 0.8] as const;

/** Opens the game with its sample day and stops right before the race. */
async function gameWindow(seconds: number, sharp: number, query = ''): Promise<Screen> {
  return new Screen(set, 1280, 720, sharp).open(query, seconds);
}

export const scenes = {
  /** 240 balls start. One of them is yours. */
  async hook(): Promise<Scene> {
    const lines = speak('hook', [0.75, 0.42, 0.42, 0.45]);
    const seconds = lines.at(-1)!.end + 1;
    const screen = await gameWindow(seconds, 2);
    screen.box.classList.add('bare');
    screen.hand = new Hand(screen, planned, [640, 600]);
    screen.game.start();
    screen.run(160, null);
    caption.remove();
    const big = ['240 balls', '9 holes in the clouds', 'About one minute', 'The white ball is yours'].map((text) => make(front, 'big', text));
    for (const text of big) Object.assign(text.style, { left: '0', width: '1380px', top: '868px' });
    return {
      seconds, lines, heard: [screen.win],
      frame(time) {
        screen.run(2, time);
        screen.draw();
        const near = ease((time - lines[3]!.at + 0.25) / 1.1);
        const { me } = screen.game.race;
        const [bx, by] = screen.game.stage.place(me);
        const scale = between(1.5, 2, near);
        const wide = 1280 * scale;
        const high = 720 * scale;
        // Close to the player's ball, but never past the edge of the window.
        const left = Math.min(0, Math.max(1920 - wide, 690 - bx * scale));
        const top = Math.min(0, Math.max(1080 - high, 470 - by * scale));
        screen.look(left * near + wide / 2, top * near + high / 2, scale);
        big.forEach((text, i) => fade(text, time, lines[i]!.at - 0.1, i < 3 ? lines[i + 1]!.at - 0.36 : seconds + 1, 26));
        drawPointer(screen, time);
      },
      report: () => ({ tick: screen.game.race.tick, played: screen.game.race.flicks.length }),
    };
  },

  /** The start button is the first swipe. */
  async start(): Promise<Scene> {
    const lines = speak('start', [0.45, 0.35, 0.4]);
    const swipe = lines[2]!.at + 0.35;
    const seconds = swipe + 3.1;
    const screen = await gameWindow(seconds, 1.2);
    screen.look(...MAIN);
    const hand = new Hand(screen, planned, [1010, 640]);
    screen.hand = hand;
    const box = screen.win.document.querySelector('.lane').getBoundingClientRect();
    const ball: [number, number] = [box.left + 50, box.top + 46];
    let pressed = false;
    let let_go = false;
    return {
      seconds, lines, heard: [screen.win],
      frame(time) {
        if (time < swipe + 0.5) {
          const come = ease((time - lines[1]!.at - 1.2) / 1.3);
          const from: [number, number] = [1010, 640];
          const drift = [Math.sin(time * 0.9) * 10, Math.cos(time * 0.7) * 7] as const;
          hand.at = [between(from[0] + drift[0], ball[0], come), between(from[1] + drift[1], ball[1], come)];
          const { win } = screen;
          if (time >= swipe - 0.25 && !pressed) {
            pressed = hand.held = true;
            screen.fire('pointerdown', ...ball, win.film.now, true);
          }
          const since = time - swipe;
          if (since > 0 && since < 0.5) {
            const share = 1 - (1 - since / 0.5) ** 2.4;
            hand.at = [ball[0] + 330 * share, ball[1] + 6 * share];
            screen.win.film.heard = time;
            screen.fire('pointermove', ...hand.at, win.film.now, true);
            if (since > 0.12) hand.held = false;
          }
        } else if (!let_go) {
          let_go = true;
          screen.fire('pointerup', ...hand.at, screen.win.film.now);
        }
        const { at } = hand;
        screen.run(2, time);
        if (screen.game.phase !== 'race') hand.at = at;
        screen.draw();
        drawPointer(screen, time);
      },
      report: () => ({ phase: screen.game.phase }),
    };
  },
  /** Two pictures for the README, not part of the film: `--look 0.35,0.4`. */
  async stills(): Promise<Scene> {
    const screen = await gameWindow(1, 1.5);
    const board = await new Screen(set, 1920, 1080, 1).open('&board', 1);
    for (const { box } of [screen, board]) box.classList.add('bare');
    screen.look(960, 540, 1.5);
    board.look(960, 540, 1);
    board.box.style.zIndex = '1';
    screen.hand = new Hand(screen, planned, [640, 600]);
    screen.game.start();
    caption.remove();
    const moment = 2250;
    return {
      seconds: 1, lines: [],
      async frame(_, number) {
        while (screen.game.race.tick < moment) {
          const ticks = screen.game.phase === 'race' ? Math.min(60, moment - screen.game.race.tick) : 30;
          screen.run(ticks, null);
          await deliver();
          board.runBoard(ticks);
        }
        screen.draw();
        board.drawBoard();
        board.box.style.visibility = number > 22 ? 'visible' : 'hidden';
      },
    };
  },

  /** The cover for the submission page, not part of the film: `--look 0.35`. The middle 1620 × 1080 are the picture. */
  async cover(): Promise<Scene> {
    const canvas = make(set, '', '', 'canvas') as HTMLCanvasElement;
    canvas.width = 1920;
    canvas.height = 1080;
    const pen = canvas.getContext('2d')!;
    const sky = makeSky(1920, 1080, 1, [0.158, 0.365]);
    const scale = 1.95;
    const frame = makeFrame(scale, false, 940, 735, 495, 310);
    const sprites = paintSprites(BALL_RADIUS * scale * 1.35, 1);
    const hole = COURSE[0]!;
    const moment = 214;
    const place = (flicks: ReturnType<typeof unpack>) => {
      const playback = startPlayback(flicks, COURSE);
      for (let tick = 0; tick < moment; tick++) stepPlayback(playback, tick, COURSE);
      return playback.ball;
    };
    const robots = ROBOTS.map(({ flicks }, i) => ({ ball: place(unpack(flicks)), sprite: sprites.robots[i % sprites.robots.length]! }));
    const mine = place(planned);
    caption.remove();
    const title = make(front, 'big', 'Par in the Sky');
    Object.assign(title.style, { left: '0', top: '62px', width: '1920px', fontSize: '232px' });
    const label = make(front, 'label', 'A one-minute golf race for event booths');
    Object.assign(label.style, { left: '960px', top: '330px', translate: '-50% 0', fontSize: '64px', padding: '10px 44px 16px', borderRadius: '50px' });
    return {
      seconds: 1, lines: [],
      frame() {
        sky.draw(pen, 0);
        drawIsland(pen, hole, frame);
        drawHoleLive(pen, hole, frame, moment, 25, 0);
        drawFlag(pen, hole, 1, frame, 0.3);
        for (const { ball, sprite } of robots) if (ball.hole === 0 && ball.mode !== 'holed') drawBall(pen, ball, sprite, frame);
        drawBall(pen, mine, sprites.me, frame);
      },
    };
  },

  /** Three pieces of one race: a jump, bumpers, a gate. */
  async race(): Promise<Scene> {
    const lines = speak('race', [0.5, 0.4, 0.4]);
    const seconds = lines[2]!.end + 0.7;
    const screen = await gameWindow(seconds, 1.2);
    screen.look(...MAIN);
    screen.hand = new Hand(screen, planned, [640, 600]);
    screen.game.start();
    // Each piece: the second of the film in which it begins, and the tick of the race.
    const pieces = [[0, 690], [onBeat(lines[1]!.at - 0.15), 1690], [onBeat(lines[2]!.at - 0.15), 2590]] as const;
    const legend = make(front, 'card');
    Object.assign(legend.style, { left: '330px', top: '690px', width: '828px', height: '152px', display: 'flex', alignItems: 'center', justifyContent: 'space-around', font: '600 32px Barlow' });
    for (const [which, text] of [['me', 'You'], [{ kind: 'robot', colour: 3 }, 'Robot'], [{ kind: 'person', colour: 3 }, 'Visitor']] as const) {
      const one = make(legend, 'one');
      Object.assign(one.style, { display: 'flex', alignItems: 'center', gap: '18px' });
      one.append(ballPicture(which, 42), text);
    }
    let piece = -1;
    return {
      seconds, lines, heard: [screen.win],
      frame(time) {
        if (piece + 1 < pieces.length && time >= pieces[piece + 1]![0]) screen.skipTo(pieces[++piece]![1]);
        screen.run(2, time);
        screen.draw();
        fade(legend, time, lines[2]!.at + 0.9, seconds + 1, 40);
        drawPointer(screen, time);
      },
      report: () => ({ tick: screen.game.race.tick, asPlanned: pack(planned).startsWith(pack(screen.game.race.flicks)) }),
    };
  },

  /** The last ball drops, the card, and the game gets ready for the next visitor. */
  async end(): Promise<Scene> {
    const lines = speak('end', [1.5, 0.75]);
    const leave = lines[1]!.at + 1.3;
    const seconds = leave + 5;
    const screen = await gameWindow(seconds, 1.2);
    screen.look(...MAIN);
    screen.hand = new Hand(screen, planned, [640, 600]);
    screen.game.start();
    screen.skipTo(4248 - 190);
    const marker = make(front, 'marker');
    Object.assign(marker.style, { position: 'absolute', border: '7px solid #ffb800', borderRadius: '16px' });
    const later = make(front, 'label', '30 seconds later');
    Object.assign(later.style, { left: '600px', top: '60px', fontSize: '46px' });
    /** Spots on the card, with the second in which the voice gets there. */
    const spots = [['h1', lines[0]!.at + 0.85], ['.numbers div', lines[0]!.at + 1.6], ['.tip', lines[0]!.at + 2.5]] as const;
    let gone = 0;
    let rest = 0;
    let from: [number, number] | null = null;
    return {
      seconds, lines, heard: [screen.win],
      frame(time) {
        const fast = time > leave + 0.6 && screen.game.phase === 'end';
        screen.run(fast ? 32 : 2, time);
        screen.draw();
        const card = screen.win.document.querySelector('.card') as HTMLElement;
        const spot = [...spots].reverse().find(([, at]) => time >= at);
        const shown = spot && screen.game.phase === 'end' && time < lines[0]!.end + 0.35 ? card.querySelector(spot[0]) : null;
        marker.style.visibility = shown ? 'visible' : 'hidden';
        if (shown) {
          const range = document.createRange();
          range.selectNodeContents(shown);
          const box = range.getBoundingClientRect();
          const [x, y] = screen.toPicture([box.left - 9, box.top - 5]);
          Object.assign(marker.style, { left: `${x}px`, top: `${y}px`, width: `${(box.width + 18) * screen.scale}px`, height: `${(box.height + 10) * screen.scale}px` });
        }
        if (time >= leave) gone = Math.min(1, gone + 1 / 40);
        const hand = screen.hand!;
        if (screen.game.phase === 'end') {
          // The hand rests beside the card. Later it leaves.
          rest = Math.min(1, rest + 1 / 45);
          from ??= hand.at;
          hand.at = [between(from[0], 806, ease(rest)) + 520 * ease(gone), between(from[1], 610, ease(rest)) + 190 * ease(gone)];
        }
        fade(later, time, leave + 0.65, fast ? seconds + 9 : time - 1);
        drawPointer(screen, time, 1 - gone);
      },
      report: () => ({ phase: screen.game.phase }),
    };
  },

  /** Two windows, one of them for the crowd. In the middle the network goes off, for real. */
  async board(): Promise<Scene> {
    const lines = speak('board', [0.5, 0.45, 0.5]);
    const seconds = lines[2]!.end + 2.2;
    const screen = await gameWindow(seconds, 1.2);
    const board = await new Screen(set, 1920, 1080, 1).open('&board', seconds);
    board.box.style.zIndex = '1';
    const both = async (ticks: number, heard: number | null) => {
      screen.run(ticks, heard);
      await deliver();
      board.runBoard(ticks);
    };
    await both(2, null);
    await deliver();
    await both(2, null);
    screen.look(454, 484, 0.6);
    await new Promise((done) => setTimeout(done, 300));
    screen.hand = new Hand(screen, planned, [640, 600]);
    screen.game.start();
    while (screen.game.race.tick < 1300) await both(screen.game.phase === 'race' ? Math.min(60, 1300 - screen.game.race.tick) : 30, null);
    const names = [make(front, 'label dark', 'First screen: the player'), make(front, 'label dark', 'Second screen: everybody else')];
    names.forEach((name, i) => Object.assign(name.style, { left: `${[454, 1376][i]}px`, top: '728px', translate: '-50% 0' }));
    const net = make(front, 'label', '');
    Object.assign(net.style, { left: '960px', top: '826px', translate: '-50% 0', fontSize: '42px', padding: '10px 34px 12px' });
    const off = lines[2]!.at + 0.75;
    const move = lines[1]!.at - 0.25;
    let online = true;
    return {
      seconds, lines, heard: [screen.win], marks: [[off, 'off']],
      async frame(time) {
        const share = ease((time - move) / 0.9);
        board.look(between(MAIN_BOARD[0], 1376, share), between(MAIN_BOARD[1], 430, share), between(MAIN_BOARD[2], 0.5, share));
        screen.look(between(-500, 454, share), 484, 0.6);
        if (online && time >= off) {
          online = false;
          await (window as any).setNetwork(false);
        }
        await both(2, time);
        screen.draw();
        board.drawBoard();
        names.forEach((name) => fade(name, time, move + 0.8, seconds + 1));
        fade(net, time, move + 1, seconds + 1);
        net.textContent = online ? 'Network: on' : 'Network: off';
        net.style.background = online ? '#ffce2e' : '#d8351f';
        net.style.color = online ? '#12281f' : '#fff';
        net.style.scale = String(1 + 0.25 * Math.max(0, 1 - Math.abs(time - off - 0.12) / 0.16));
        drawPointer(screen, time, share);
      },
      report: () => ({ online: navigator.onLine, game: screen.game.race.tick, board: board.board.race.tick, sameHole: screen.game.race.me.hole === board.board.race.me?.hole }),
    };
  },

  /** A day at the booth on the second screen, in pictures. */
  async morning(): Promise<Scene> {
    const lines = speak('morning', [0.45, 0.35]);
    const first = onBeat(lines[1]!.at - 0.1);
    const step = 1;
    const seconds = first + 4 * step;
    const board = await new Screen(set, 1920, 1080, 1).open('&board', seconds);
    board.look(...MAIN_BOARD);
    const talk = new BroadcastChannel('par-in-the-sky');
    let sent = 0;
    const tell = (message: unknown) => talk.postMessage({ game: 'par-in-the-sky', to: 'board', from: 0.5, number: ++sent, message });
    const pictures = [[0, 0, '9:00', 420], [first, 9, '10:00', 760], [first + step, 27, '11:00', 1260], [first + 2 * step, 60, '13:00', 1720], [first + 3 * step, 170, '16:00', 2300]] as const;
    const clock = make(front, 'label', '9:00');
    Object.assign(clock.style, { left: '196px', top: '926px', fontSize: '72px', padding: '4px 34px 10px', borderRadius: '44px' });
    simulated();
    let shown = -1;
    return {
      seconds, lines,
      async frame(time) {
        if (shown + 1 < pictures.length && time >= pictures[shown + 1]![0]) {
          const [, visitors, hour, tick] = pictures[++shown]!;
          tell({ kind: 'day', day: dayWith(visitors), last: null });
          tell({ kind: 'idle' });
          await deliver();
          await deliver();
          board.runBoard(tick);
          clock.textContent = hour;
        }
        board.runBoard(2);
        board.drawBoard();
      },
    };
  },

  /** The staff names a golden ball, and it races along. */
  async gold(): Promise<Scene> {
    const lines = speak('gold', [0.9]);
    const cut = 2.5;
    const seconds = Math.max(lines[0]!.end + 0.5, cut + 2.4);
    const screen = await gameWindow(seconds, 1.2);
    screen.look(...MAIN);
    const day = dayWith(239);
    await screen.game.changeDay(day);
    const doc: Document = screen.win.document;
    screen.hand = new Hand(screen, planned, [1200, 690]);
    doc.querySelector<HTMLButtonElement>('.side .buttons button:last-child')!.click();
    await until(() => doc.querySelector('dialog input[type=text]'));
    const field = doc.querySelector<HTMLInputElement>('dialog input[type=text]')!;
    const record = [...doc.querySelectorAll<HTMLButtonElement>('dialog button')].find((button) => button.textContent === 'Record it')!;
    field.focus();
    const name = 'Guest star';
    simulated();
    let raced = false;
    return {
      seconds, lines, heard: [screen.win],
      async frame(time) {
        const hand = screen.hand!;
        if (time < cut) {
          field.value = name.slice(0, Math.max(0, Math.floor((time - 0.25) * 11)));
          const box = record.getBoundingClientRect();
          const come = ease((time - 0.7) / 0.9);
          hand.at = [between(1000, box.left + box.width * 0.6, come), between(640, box.top + box.height * 0.6, come)];
          hand.held = time > cut - 0.35 && time < cut - 0.2;
          screen.win.film.tick(1000 / 60);
        } else {
          if (!raced) {
            raced = true;
            record.click();
            await screen.game.changeDay({ ...day, golden: { name, at: 1, end: ROBOTS[GOLDEN]!.end, flicks: ROBOTS[GOLDEN]!.flicks, course: COURSE_VERSION } });
            screen.hand = new Hand(screen, planned, [640, 600]);
            screen.game.start();
            screen.skipTo(262);
          }
          screen.run(2, time);
        }
        screen.draw();
        drawPointer(screen, time);
      },
      report: () => ({ tick: screen.game.race.tick, dialog: doc.querySelector('dialog')?.open }),
    };
  },

  /** All balls of the day at once, and the list at the end. */
  async evening(): Promise<Scene> {
    const lines = speak('evening', [0.4]);
    const cut = onBeat(lines[0]!.end);
    const seconds = cut + 1.9;
    const screen = await gameWindow(seconds, 1.2);
    screen.look(...MAIN);
    await screen.game.changeDay(dayWith(239));
    screen.game.playFilm();
    screen.run(70, null);
    simulated();
    let ended = false;
    return {
      seconds, lines, heard: [screen.win],
      frame(time) {
        if (time >= cut && !ended) {
          ended = true;
          const race = screen.game.race;
          while (!race.crowdDone) screen.run(1, null);
        }
        screen.run(2, time);
        screen.draw();
      },
    };
  },

  /** A race is a short text, and playing it back ends on the same tick. */
  async exact(): Promise<Scene> {
    const lines = speak('exact', [0.5, 0.5]);
    const seconds = lines[1]!.end + 1.5;
    // A race of the middle: neither short nor long.
    const robot = [...ROBOTS].sort((a, b) => Math.abs(a.flicks.length - 296) - Math.abs(b.flicks.length - 296))[0]!;
    const card = make(set, 'card');
    Object.assign(card.style, { left: '70px', top: '60px', width: '810px', height: '800px', padding: '36px 44px' });
    const title = make(card, '', 'One race, as it is saved');
    title.style.font = "400 50px 'Lilita One'";
    const text = make(card, 'code');
    Object.assign(text.style, { marginTop: '22px', whiteSpace: 'normal', wordBreak: 'break-all', fontSize: '29px', lineHeight: '1.42', color: '#0b4735', height: '430px' });
    const size = make(card, '', `${robot.flicks.length} bytes`);
    size.style.font = "400 92px/1 'Lilita One'";
    const ended = make(card, '', `Ended at tick ${robot.end.toLocaleString('en-US')}`);
    ended.style.font = '600 40px/1.3 Barlow';
    const window_ = make(set, 'window');
    Object.assign(window_.style, { left: '930px', top: '60px', width: '920px', height: '560px' });
    const canvas = document.createElement('canvas');
    canvas.width = 920;
    canvas.height = 560;
    window_.append(canvas);
    const view = holeView(canvas, 0.83, 460, 272);
    const now = make(front, 'big', '');
    Object.assign(now.style, { left: '930px', top: '652px', width: '920px', fontSize: '70px' });
    const same = make(front, 'label', 'Same tick, in three browser engines');
    Object.assign(same.style, { left: '1390px', top: '764px', translate: '-50% 0', fontSize: '46px', padding: '10px 34px 14px' });
    const playback = startPlayback(unpack(robot.flicks), COURSE);
    const begin = 1.6;
    const finish = onBeat(lines[1]!.at + 2.5);
    let tick = 0;
    return {
      seconds, lines, marks: [[finish + 0.25, 'good']],
      frame(time) {
        const typed = Math.round(robot.flicks.length * clamp((time - 0.35) / 1.9));
        text.textContent = robot.flicks.slice(0, typed);
        fade(size, time, 2.35, seconds + 1);
        fade(ended, time, 2.9, seconds + 1);
        const goal = time >= finish ? robot.end + SECOND : Math.round(robot.end * clamp((time - begin) / (finish - begin)));
        while (tick < goal && playback.ball.mode !== 'done') stepPlayback(playback, tick++, COURSE);
        const { ball } = playback;
        const done = ball.mode === 'done';
        view.draw(COURSE[done ? 8 : ball.hole]!, (done ? 8 : ball.hole) + 1, tick, time, (pen, frame) => {
          if (!done && ball.mode !== 'holed') drawBall(pen, ball, view.sprites.people[3]!, frame);
        });
        now.textContent = `${done ? 'Played again: tick' : 'Playing it again: tick'} ${(done ? ball.end : tick).toLocaleString('en-US')}`;
        fade(now, time, begin - 0.2, seconds + 1);
        fade(same, time, finish + 0.25, seconds + 1, 30);
      },
      report: () => ({ recorded: robot.end, again: playback.ball.end, checked: playBack(unpack(robot.flicks), COURSE).end, bytes: robot.flicks.length }),
    };
  },

  /** Junie's physics and the checks that were there first. */
  async exam(): Promise<Scene> {
    const lines = speak('exam', [0.6]);
    const seconds = lines[0]!.end + 1.7;
    const ticks = [4.5, 5, 5.5, 6];
    const left = make(set, 'card');
    Object.assign(left.style, { left: '70px', top: '60px', width: '980px', height: '800px', padding: '30px 38px', background: '#0a1f2e', color: '#dbe9f2' });
    make(left, 'label', 'src/sim/maths.ts, written by Junie').style.position = 'static';
    (left.lastChild as HTMLElement).style.display = 'inline-block';
    const code = make(left, 'code');
    Object.assign(code.style, { marginTop: '18px', fontSize: '21px', lineHeight: '1.42', whiteSpace: 'pre-wrap' });
    const source = maths.slice(maths.indexOf('export function unitVector'), maths.indexOf('function cos')).trimEnd().split('\n').filter((line) => line !== '');
    // From the first function straight to the sine, because the file is longer than the picture.
    const from = source.findIndex((line) => line.startsWith('export function roundAngle'));
    const to = source.findIndex((line) => line.startsWith('function sin'));
    const shown = [...source.slice(0, from), '', ...source.slice(to)];
    const rows = shown.map((line) => {
      const row = make(code, '', '');
      // Long lines go on below, a little further in.
      const inside = line.length - line.trimStart().length + 4;
      Object.assign(row.style, { paddingLeft: `${inside}ch`, textIndent: `${-inside}ch` });
      row.innerHTML = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/(\/\/.*)$|\b(export|function|const|return|if|else)\b/g, (part, note) => `<span style="color:${note ? '#7fa38f' : '#ffce2e'}">${part}</span>`) || ' ';
      return row;
    });
    const right = make(set, 'card');
    Object.assign(right.style, { left: '1100px', top: '60px', width: '750px', height: '800px', padding: '36px 44px' });
    make(right, '', 'The exam came first').style.font = "400 54px 'Lilita One'";
    const checks = ['63 recorded shots', '3 whole races', '10,000 random shots', 'No calculation that browsers round differently'].map((text) => {
      const row = make(right, '');
      Object.assign(row.style, { display: 'flex', alignItems: 'center', gap: '22px', marginTop: '32px', font: '600 36px/1.2 Barlow' });
      const tick = make(row, '', '✓', 'b');
      Object.assign(tick.style, { flex: 'none', width: '58px', height: '58px', borderRadius: '50%', background: '#2f9e55', color: '#fff', font: '700 40px/56px Barlow', textAlign: 'center' });
      make(row, '', text, 'span');
      return tick;
    });
    const all = make(right, '', '78 of 78 checks');
    Object.assign(all.style, { marginTop: '52px', color: '#2f7d47', font: "400 74px 'Lilita One'" });
    return {
      seconds, lines, marks: [...ticks.map((at) => [at, 'tick'] as const), [6.5, 'good']],
      frame(time) {
        rows.forEach((row, i) => { row.style.opacity = String(ease((time - 0.3 - i * 0.12) / 0.2)); });
        checks.forEach((tick, i) => {
          const since = time - ticks[i]!;
          tick.style.opacity = String(ease(since / 0.12));
          tick.style.scale = String(1 + 0.5 * Math.max(0, 1 - Math.abs(since - 0.12) / 0.14));
        });
        fade(all, time, 6.5, seconds + 1, 24);
      },
    };
  },

  /** 1,500 robot golfers on the old hole 5. Whoever is still there after 20 seconds is stuck. */
  async swarm(): Promise<Scene> {
    const lines = speak('swarm', [0.4, 0.45]);
    const seconds = lines[1]!.end + 1.4;
    const swarm = await loadSwarm(0);
    const balls = await loadPlaces(0);
    const canvas = make(set, '', '', 'canvas') as HTMLCanvasElement;
    canvas.width = 1920;
    canvas.height = 1080;
    const view = holeView(canvas, 1.62, 960, 486, true);
    const begin = 0.5;
    const stop = onBeat(lines[1]!.at + 1.5);
    const head = make(front, 'big', '1,500 robots play hole 5');
    Object.assign(head.style, { left: '0', top: '28px', width: '1920px', fontSize: '76px' });
    const clock = make(front, 'label', '');
    Object.assign(clock.style, { left: '960px', top: '826px', translate: '-50% 0', fontSize: '46px', fontVariantNumeric: 'tabular-nums' });
    const stuck = make(front, 'big', '12% of the beginners are stuck');
    Object.assign(stuck.style, { left: '0', top: '28px', width: '1920px', fontSize: '84px' });
    return {
      seconds, lines, marks: [[stop, 'alarm']],
      frame(time) {
        const sample = Math.min(balls.samples - 1, Math.floor(balls.samples * clamp((time - begin) / (stop - begin))));
        const tick = sample * 2;
        const over = sample >= balls.samples - 1;
        view.draw(swarm.shape, 5, tick, time, (pen, frame) => {
          for (const [x, y, at] of swarm.drops) if (at <= tick) dot(pen, frame, x, y, 'rgba(214,30,60,.55)', 4.2);
          const flash = 0.5 + 0.5 * Math.sin((time - stop) * 9);
          for (let robot = 0; robot < swarm.ends.length; robot++) {
            if (swarm.ends[robot]! <= tick) continue;
            const place = balls.at(robot, sample);
            if (over && robot < 1000 && place.mode !== 'falling') dot(pen, frame, place.x, place.y, `rgba(216,30,40,${0.55 + 0.45 * flash})`, 29);
            drawBall(pen, place as never, view.sprites.robot, frame);
          }
        });
        clock.textContent = `${(tick / SECOND).toFixed(1)} seconds on the hole`;
        fade(head, time, 0.1, stop - 0.05);
        fade(clock, time, begin - 0.2, seconds + 1);
        fade(stuck, time, stop + 0.1, seconds + 1, -20);
      },
      report: () => ({ left: swarm.ends.slice(0, 1000).filter((end) => end >= 2400).length }),
    };
  },

  /** Junie's real run: one line, three changes, one of them taken back. */
  async repair(): Promise<Scene> {
    const lines = speak('repair', [0.45, 0.4]);
    const seconds = lines[1]!.end + 2.1;
    const swarms = await Promise.all([0, 1, 2, 3].map(loadSwarm));
    const left = make(set, 'card');
    Object.assign(left.style, { left: '64px', top: '56px', width: '700px', height: '812px', padding: '34px 38px', background: '#0a1f2e', color: '#dbe9f2' });
    const prompt = make(left, 'card', '');
    Object.assign(prompt.style, { position: 'static', padding: '18px 24px 22px', font: '600 38px/1.25 Barlow', boxShadow: 'none', background: '#ffce2e', height: '142px' });
    const order = 'Hole 5 fails rule C. Fix it. Do not commit.';
    const at = lines[0]!.at;
    const steps = [
      [at + 1.15, 'Read skill', 'fix-a-hole'], [at + 1.55, 'Ran robot-lab', 'test_hole'], [at + 1.95, 'Ran robot-lab', 'show_hole'],
      [at + 2.35, 'Edited', '5-pinball.json'], [at + 3.1, 'Edited', '5-pinball.json'], [at + 4.45, 'Took it back', '5-pinball.json'],
      [lines[1]!.at + 0.35, 'Edited', '5-pinball.json'], [lines[1]!.at + 1.7, 'Ran robot-lab', 'test_course'],
    ] as const;
    const rows = steps.map(([, what, name]) => {
      const row = make(left, '');
      Object.assign(row.style, { display: 'flex', gap: '16px', marginTop: '21px', font: '600 34px/1.35 Barlow' });
      const dotted = make(row, '', what, 'span');
      dotted.style.color = what === 'Took it back' ? '#ff9d8c' : '#8fd6a4';
      Object.assign(make(row, 'code', name, 'span').style, { fontSize: '29px', lineHeight: '1.6' });
      return row;
    });
    const foot = make(left, '', 'Junie CLI. The real run took 28 minutes.');
    Object.assign(foot.style, { position: 'absolute', left: '38px', bottom: '24px', color: '#9fb8c8', font: '400 27px Barlow' });
    const times = [at + 1.6, at + 2.65, at + 3.4, lines[1]!.at + 0.65].map(onHalfBeat);
    const stamps = [0, times[1]! + 0.5, onHalfBeat(at + 4.45), times[3]! + 0.5];
    const names = ['Before', 'Start and middle meet', 'Longer middle', 'Wider middle'];
    const boxes = swarms.map((swarm, i) => {
      const box = make(set, 'card');
      Object.assign(box.style, { left: `${804 + (i % 2) * 540}px`, top: `${56 + Math.floor(i / 2) * 412}px`, width: '516px', height: '400px', overflow: 'hidden' });
      const canvas = document.createElement('canvas');
      canvas.width = 516;
      canvas.height = 270;
      box.append(canvas);
      const view = holeView(canvas, 0.475, 258, 134);
      view.draw(swarm.shape, 5, 0, 0, (pen, frame) => {
        for (const [x, y] of swarm.stops) dot(pen, frame, x, y, 'rgba(24,62,150,.5)', 1.9);
        for (const [x, y] of swarm.drops) dot(pen, frame, x, y, 'rgba(214,30,60,.6)', 1.9);
      });
      const text = make(box, '', names[i]);
      Object.assign(text.style, { position: 'absolute', left: '24px', top: '288px', font: '600 27px/1.2 Barlow', whiteSpace: 'nowrap' });
      const number = make(box, '', `${(swarm.stuck * 100).toFixed(1)}%`);
      Object.assign(number.style, { position: 'absolute', right: '24px', top: '284px', font: "400 74px/1 'Lilita One'", color: swarm.stuck <= 0.05 ? '#2f7d47' : '#c22b1c' });
      const stamp = make(box, 'label', ['', 'kept', 'taken back', 'kept: rule C passes'][i]);
      Object.assign(stamp.style, { left: '24px', top: '338px', fontSize: '27px', padding: '3px 16px 5px', background: i === 2 ? '#d8351f' : '#bfe6c8', color: i === 2 ? '#fff' : '#12281f' });
      return { box, stamp, rest: [canvas, text, number] as HTMLElement[] };
    });
    return {
      seconds, lines, marks: [...times.map((at) => [at, 'card'] as const), [stamps[1]!, 'tick'], [stamps[2]!, 'back'], [stamps[3]!, 'good']],
      frame(time) {
        prompt.textContent = order.slice(0, Math.round(order.length * clamp((time - 0.25) / 1.15)));
        rows.forEach((row, i) => { row.style.opacity = String(ease((time - steps[i]![0]) / 0.18)); });
        boxes.forEach(({ box, stamp, rest }, i) => {
          fade(box, time, times[i]!, seconds + 1, 30);
          const since = time - stamps[i]!;
          stamp.style.visibility = i > 0 && since > 0 ? 'visible' : 'hidden';
          stamp.style.scale = String(1 + 0.3 * Math.max(0, 1 - since / 0.16));
          if (i === 2 && since > 0) for (const part of rest) Object.assign(part.style, { filter: `grayscale(${ease(since / 0.4)})`, opacity: String(1 - 0.6 * ease(since / 0.4)) });
          if (i === 3) box.style.outline = since > 0 ? '9px solid #ffce2e' : 'none';
        });
      },
      report: () => swarms.map((swarm) => swarm.stuck),
    };
  },

  /** Name, address, and who made it. */
  async close(): Promise<Scene> {
    const lines = speak('close', [0.5, 0.55]);
    const seconds = lines[1]!.end + 3.6;
    const canvas = make(set, '', '', 'canvas') as HTMLCanvasElement;
    canvas.width = 1920;
    canvas.height = 1080;
    const pen = canvas.getContext('2d')!;
    const sky = makeSky(1920, 1080, 1, [0.12, 0.2]);
    const sprites = paintSprites(30, 1);
    caption.remove();
    const title = make(front, 'big', 'Par in the Sky');
    Object.assign(title.style, { left: '0', top: '232px', width: '1920px', fontSize: '216px' });
    const facts = ['One file', 'No network', 'No sign-up'].map((text, i) => {
      const label = make(front, 'label dark', text);
      Object.assign(label.style, { left: `${[560, 960, 1375][i]}px`, top: '512px', translate: '-50% 0', fontSize: '58px', padding: '10px 40px 14px', borderRadius: '50px' });
      return label;
    });
    const address = make(front, 'label', 'yogesh4216.github.io/par-in-the-sky');
    Object.assign(address.style, { left: '960px', top: '656px', translate: '-50% 0', fontSize: '66px', padding: '12px 48px 18px', borderRadius: '50px' });
    const credits = make(front, '', 'Physics and the repair of hole 5: Junie by JetBrains. Everything around them: a second AI agent, see README.');
    const honest = make(front, '', 'Recorded from the real game. A script moves the hand, and the voice is an open speech model.');
    [credits, honest].forEach((text, i) => Object.assign(text.style, { position: 'absolute', left: '0', width: '1920px', top: `${804 + i * 50}px`, textAlign: 'center', color: '#0b3a63', font: `600 ${i ? 29 : 34}px Barlow` }));
    const random = seededRandom(11);
    const crowd = Array.from({ length: 70 }, (_, i) => ({ sprite: i === 69 ? sprites.me : sprites.people[i % 6]!, x: -60 - (i === 69 ? 3150 : random() * 2900), y: i === 69 ? 1006 : 962 + random() * 84, speed: i === 69 ? 640 : 560 + random() * 150 }));
    return {
      seconds, lines, marks: [0, 0.7, 1.35].map((at) => [lines[0]!.at + at, 'tick'] as const),
      frame(time) {
        sky.draw(pen, time * 3);
        for (const { sprite, x, y, speed } of crowd) {
          const at = x + time * speed;
          pen.fillStyle = 'rgba(6,40,78,.22)';
          pen.beginPath();
          pen.ellipse(at + 4, y + 26, 28, 9, 0, 0, Math.PI * 2);
          pen.fill();
          pen.drawImage(sprite.image, at - sprite.half, y - sprite.half);
        }
        fade(title, time, 0.05, seconds + 1, 30);
        facts.forEach((label, i) => fade(label, time, lines[0]!.at + [0, 0.7, 1.35][i]!, seconds + 1, 24));
        fade(address, time, lines[1]!.at - 0.1, seconds + 1, 24);
        for (const text of [credits, honest]) fade(text, time, lines[1]!.at + 0.7, seconds + 1);
      },
    };
  },
};

/** Which robot plays the golden ball of the guest. */
const GOLDEN = ROBOTS.reduce((best, robot, i) => (robot.end < ROBOTS[best]!.end ? i : best), 0);

/** Robots play the visitors of this day, and the film says so. */
function simulated(): void {
  caption.style.maxWidth = '860px';
  const label = make(front, 'label quiet', 'Simulated day:\nrobots play the visitors');
  Object.assign(label.style, { right: '196px', top: '926px', fontSize: '29px', whiteSpace: 'pre', textAlign: 'center', padding: '9px 28px 12px', borderRadius: '24px' });
}

function dayWith(visitors: number): Day {
  const day = newDay(Date.UTC(2026, 11, 29, 9), false);
  const races = Array.from({ length: visitors }, (_, i) => {
    const { end, flicks } = ROBOTS[(i * 7 + 3) % ROBOTS.length]!;
    return { name: nameFor(day.began, i), at: day.began + i, end, flicks, course: COURSE_VERSION };
  });
  return { ...day, races, names: visitors };
}

function dot(pen: CanvasRenderingContext2D, frame: Frame, x: number, y: number, colour: string, radius: number): void {
  pen.fillStyle = colour;
  pen.beginPath();
  pen.arc(frame.x(x, y), frame.y(x, y), radius, 0, Math.PI * 2);
  pen.fill();
}

/** One hole, painted by the game's own painter. */
function holeView(canvas: HTMLCanvasElement, scale: number, x: number, y: number, open = false) {
  const pen = canvas.getContext('2d')!;
  const frame = makeFrame(scale, false, x, y, 495, 315);
  const sky = makeSky(canvas.width, canvas.height, 1);
  const islands = new Map<Hole, HTMLCanvasElement>();
  const sprites = paintSprites(Math.max(5, BALL_RADIUS * scale), 1);
  const island = (hole: Hole) => {
    const known = islands.get(hole);
    if (known) return known;
    const image = document.createElement('canvas');
    image.width = canvas.width;
    image.height = canvas.height;
    drawIsland(image.getContext('2d')!, hole, frame);
    islands.set(hole, image);
    return image;
  };
  return {
    sprites,
    draw(hole: Hole, number: number, tick: number, time: number, balls: (pen: CanvasRenderingContext2D, frame: Frame) => void) {
      pen.clearRect(0, 0, canvas.width, canvas.height);
      if (!open) sky.draw(pen, time);
      pen.drawImage(island(hole), 0, 0);
      drawHoleLive(pen, hole, frame, tick, 25, time);
      balls(pen, frame);
      drawFlag(pen, hole, number, frame, time);
    },
  };
}

interface Swarm {
  readonly shape: Hole;
  readonly stuck: number;
  /** Ticks until the cup, or until the game moved the ball on. */
  readonly ends: readonly number[];
  /** Place and tick of every stop and every fall of a beginner. */
  readonly stops: readonly (readonly [number, number, number])[];
  readonly drops: readonly (readonly [number, number, number])[];
}

const loadSwarm = async (shape: number): Promise<Swarm> => (await fetch(`/video/out/swarm-${shape}.json`)).json();

async function loadPlaces(shape: number) {
  const places = new Int16Array(await (await fetch(`/video/out/swarm-${shape}.bin`)).arrayBuffer());
  const samples = 1200;
  return {
    samples,
    at(robot: number, sample: number) {
      const at = (robot * samples + sample) * 2;
      const [x, y] = [places[at]!, places[at + 1]!];
      let mode = 'rolling';
      let timer = 0;
      if (x < 0) {
        mode = 'falling';
        let since = 0;
        while (since < 33 && sample - since > 0 && places[at - since * 2]! < 0) since++;
        timer = Math.max(0, 66 - since * 2);
      }
      return { x: (x < 0 ? -x - 1 : x) / 16, y: y / 16, z: 0, mode, timer };
    },
  };
}
