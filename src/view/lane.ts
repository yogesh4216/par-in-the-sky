import { attachHand } from '../input/hand.ts';
import { INK, SUN } from './colours.ts';

const TURN = Math.PI * 2;
const HEIGHT = 92;
const BALL_X = 50;
const MIDDLE = HEIGHT / 2;
const RING = 34;

export interface Lane {
  readonly element: HTMLCanvasElement;
  draw(dt: number, time: number): void;
  /** Rolls the ball to the flag and starts, as if somebody had swiped it. */
  roll(): void;
  remove(): void;
}

/** The start of the game is already the game: swipe the ball to the flag. */
export function makeLane(calm: boolean, touched: () => void, swiped: () => void, start: () => void): Lane {
  const element = document.createElement('canvas');
  element.className = 'lane';
  element.tabIndex = 0;
  element.setAttribute('role', 'button');
  element.setAttribute('aria-label', 'Start: swipe the ball to the flag, or press Enter');
  const pen = element.getContext('2d')!;
  let width = 0;
  let density = 1;
  let rolling = -1;
  let started = false;
  /** Where the hand holds the ball. */
  let press: { readonly x: number; readonly y: number } | null = null;
  /** Seconds since the ball was let go without a swipe. */
  let hop = Infinity;

  const roll = () => {
    if (rolling >= 0) return;
    rolling = 0;
    swiped();
  };
  const hand = attachHand(element, {
    canPress: (x, y) => rolling < 0 && Math.hypot(x - BALL_X, y - MIDDLE) < 46,
    ring: () => RING,
    touched,
    pressed: (x, y) => { press = { x, y }; },
    flicked: (motion) => {
      press = null;
      if (motion.x > 0.5 && motion.speed > 0.12) roll();
      else hop = 0;
    },
    dropped: () => {
      press = null;
      hop = 0;
    },
  });
  // Whoever clicks on the flag has understood, too.
  element.addEventListener('click', (event) => {
    if (event.clientX - element.getBoundingClientRect().left > width - 130) roll();
  });
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    touched();
    roll();
  });

  const disc = (x: number, y: number, r: number, colour: string) => {
    pen.fillStyle = colour;
    pen.beginPath();
    pen.arc(x, y, r, 0, TURN);
    pen.fill();
  };

  return {
    element,
    roll,
    remove: () => hand.detach(),
    draw(dt, time) {
      const wide = element.clientWidth;
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      if (wide === 0) return;
      if (wide !== width || sharp !== density || element.width !== Math.round(wide * sharp)) {
        width = wide;
        density = sharp;
        element.width = Math.round(width * density);
        element.height = Math.round(HEIGHT * density);
      }
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.clearRect(0, 0, width, HEIGHT);
      pen.fillStyle = '#44b05c';
      pen.beginPath();
      pen.roundRect(0, 6, width, HEIGHT - 12, 40);
      pen.fill();
      pen.save();
      pen.clip();
      pen.fillStyle = '#52bf69';
      for (let x = 0; x < width; x += 92) pen.fillRect(x, 0, 46, HEIGHT);
      pen.restore();

      const [cx, cy] = [width - 74, MIDDLE + 10];
      for (const [rx, ry, colour] of [[19, 14, '#fff'], [16, 11, '#0a2a22']] as const) {
        pen.fillStyle = colour;
        pen.beginPath();
        pen.ellipse(cx, cy, rx, ry, 0, 0, TURN);
        pen.fill();
      }
      pen.strokeStyle = '#fff';
      pen.lineWidth = 4;
      pen.lineCap = 'round';
      pen.beginPath();
      pen.moveTo(cx, cy);
      pen.lineTo(cx, 8);
      pen.stroke();
      pen.fillStyle = '#d8351f';
      pen.beginPath();
      pen.moveTo(cx, 6);
      pen.lineTo(cx + 66, 20);
      pen.lineTo(cx, 36);
      pen.fill();
      pen.fillStyle = '#fff';
      pen.font = '700 18px "Barlow Condensed", "Arial Narrow", sans-serif';
      pen.textAlign = 'left';
      pen.fillText('Start', cx + 5, 26);

      let x = BALL_X;
      if (rolling >= 0) {
        rolling += dt;
        const share = Math.min(1, rolling / 0.36);
        x = BALL_X + (cx - BALL_X) * (1 - (1 - share) ** 2);
        if (share >= 1 && !started) {
          started = true;
          start();
          return;
        }
      } else {
        // A press alone is not enough: the ball starts to roll and comes back.
        hop += dt;
        if (!calm && hop < 0.45) x += 34 * Math.sin((Math.PI * hop) / 0.45);
        const beat = calm ? 0.5 : (time / 1.2) % 1;
        const reach = 130 * beat * beat * (3 - 2 * beat);
        pen.globalAlpha = Math.min(1, 3 * (1 - beat)) * 0.85;
        pen.strokeStyle = '#fff';
        pen.lineWidth = 6;
        pen.beginPath();
        pen.moveTo(BALL_X, MIDDLE);
        pen.lineTo(BALL_X + reach, MIDDLE);
        pen.stroke();
        disc(BALL_X + reach, MIDDLE, 11, '#fff');
        pen.globalAlpha = 1;
      }
      pen.fillStyle = 'rgba(4,50,40,.3)';
      pen.beginPath();
      pen.ellipse(x + 2, MIDDLE + 8, 17, 11, 0, 0, TURN);
      pen.fill();
      disc(x, MIDDLE, 20, INK);
      disc(x, MIDDLE, 18, SUN);
      disc(x, MIDDLE, 15, '#fff');
      if (!press) return;
      // The same ring as in the race: the ball leaves when the hand crosses it.
      pen.strokeStyle = 'rgba(255,255,255,.95)';
      pen.lineWidth = 3;
      pen.setLineDash([7, 7]);
      pen.beginPath();
      pen.arc(press.x, press.y, RING, 0, TURN);
      pen.stroke();
      pen.setLineDash([]);
    },
  };
}
