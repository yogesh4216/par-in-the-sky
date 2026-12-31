import type { Rival } from '../game/race.ts';
import type { Ball } from '../sim/types.ts';
import { GOLD, INK, PEOPLE, ROBOT, SUN } from './colours.ts';
import type { Frame } from './frame.ts';

const TURN = Math.PI * 2;
export const BALL_RADIUS = 13;

/** A ball painted once, then only copied. */
export interface Sprite {
  readonly image: HTMLCanvasElement;
  readonly half: number;
}

function paint(half: number, density: number, draw: (pen: CanvasRenderingContext2D) => void): Sprite {
  const image = document.createElement('canvas');
  image.width = image.height = Math.ceil(half * 2 * density);
  const pen = image.getContext('2d')!;
  pen.scale(density, density);
  pen.translate(half, half);
  draw(pen);
  return { image, half };
}

const disc = (pen: CanvasRenderingContext2D, colour: string, r: number, x = 0, y = 0) => {
  pen.fillStyle = colour;
  pen.beginPath();
  pen.arc(x, y, r, 0, TURN);
  pen.fill();
};

function shaded(pen: CanvasRenderingContext2D, r: number, shade: string) {
  pen.fillStyle = shade;
  pen.beginPath();
  pen.arc(0, 0, r, 0.15, Math.PI - 0.5);
  pen.quadraticCurveTo(0, r * 0.2, r, r * 0.15);
  pen.fill();
}

const plain = (colour: string, r: number, density: number) => paint(r + 2, density, (pen) => {
  disc(pen, colour, r);
  shaded(pen, r, 'rgba(20,30,70,.20)');
  disc(pen, 'rgba(255,255,255,.8)', r * 0.24, -r * 0.32, -r * 0.36);
});

/** A dark visor with two bright eyes. No person's ball has one. */
const withVisor = (colour: string, r: number, density: number) => paint(r + 2, density, (pen) => {
  disc(pen, colour, r);
  shaded(pen, r, 'rgba(20,30,70,.20)');
  pen.fillStyle = '#1b2b45';
  pen.beginPath();
  pen.roundRect(-r * 0.76, -r * 0.42, r * 1.52, r * 0.74, r * 0.34);
  pen.fill();
  disc(pen, '#bff4ff', r * 0.2, -r * 0.34, -r * 0.05);
  disc(pen, '#bff4ff', r * 0.2, r * 0.34, -r * 0.05);
});

export interface Sprites {
  readonly people: readonly Sprite[];
  /** Robots that stand in for visitors on a sample day have colours, too. */
  readonly robots: readonly Sprite[];
  readonly robot: Sprite;
  readonly gold: Sprite;
  readonly me: Sprite;
}

export function spriteFor(sprites: Sprites, rival: Pick<Rival, 'kind' | 'colour'>): Sprite {
  if (rival.kind === 'gold') return sprites.gold;
  if (rival.colour < 0) return sprites.robot;
  return (rival.kind === 'robot' ? sprites.robots : sprites.people)[rival.colour]!;
}

/** The player's ball is larger, white, with a dark and a yellow ring, so it stands out without colour vision. */
export function paintSprites(radius: number, density: number, mine = radius * 1.18): Sprites {
  return {
    people: PEOPLE.map((colour) => plain(colour, radius * 0.92, density)),
    robots: PEOPLE.map((colour) => withVisor(colour, radius * 0.92, density)),
    robot: withVisor(ROBOT, radius * 0.92, density),
    gold: paint(radius * 1.1 + 5, density, (pen) => {
      const r = radius * 1.1;
      disc(pen, '#fff6d1', r + 2.6);
      disc(pen, GOLD, r);
      shaded(pen, r, 'rgba(150,80,0,.30)');
      disc(pen, 'rgba(255,255,255,.95)', r * 0.26, -r * 0.32, -r * 0.36);
    }),
    me: paint(mine + 7, density, (pen) => {
      disc(pen, INK, mine + 4);
      disc(pen, SUN, mine + 2.4);
      disc(pen, '#fff', mine - 0.6);
      shaded(pen, mine - 0.6, 'rgba(60,90,150,.24)');
    }),
  };
}

/** How far above its place a jumping ball is painted. */
export const lift = (ball: Ball, frame: Frame): number => (ball.mode === 'air' ? ball.z * frame.scale * 0.62 : 0);

/** Draws a ball with its shadow. Jumping balls rise and grow, falling balls shrink and fade. */
export function drawBall(pen: CanvasRenderingContext2D, ball: Ball, sprite: Sprite, frame: Frame): void {
  const x = frame.x(ball.x, ball.y);
  const y = frame.y(ball.x, ball.y);
  let size = 1;
  let up = lift(ball, frame);
  if (ball.mode === 'air') {
    size = 1 + ball.z / 420;
  } else if (ball.mode === 'falling') {
    const left = ball.timer / 66;
    size = 0.35 + 0.65 * left;
    up = -(1 - left) * 90 * frame.scale;
    pen.globalAlpha = left;
  }
  if (ball.mode !== 'falling') {
    pen.fillStyle = 'rgba(4,50,40,.30)';
    pen.beginPath();
    pen.ellipse(x + 2 * frame.scale, y + 5 * frame.scale, BALL_RADIUS * frame.scale * 0.95, BALL_RADIUS * frame.scale * 0.75, 0, 0, TURN);
    pen.fill();
  }
  const half = sprite.half * size;
  pen.drawImage(sprite.image, x - half, y - half - up, half * 2, half * 2);
  pen.globalAlpha = 1;
}

/** A ball for the text around the game: legends, lists and cards. */
export function ballPicture(which: 'me' | Pick<Rival, 'kind' | 'colour'>, radius = 10): HTMLCanvasElement {
  const density = Math.max(2, window.devicePixelRatio || 1);
  const sprites = paintSprites(radius, density, radius * 0.92);
  const { image, half } = which === 'me' ? sprites.me : spriteFor(sprites, which);
  image.style.width = image.style.height = `${half * 2}px`;
  image.className = 'ball';
  image.setAttribute('aria-hidden', 'true');
  return image;
}
