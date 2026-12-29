import { INK } from './colours.ts';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  left: number;
  readonly colour: string;
  readonly kind: 'paper' | 'puff';
  readonly size: number;
}

interface Word {
  readonly text: string;
  readonly x: number;
  y: number;
  left: number;
  readonly size: number;
}

const PAPER = ['#ffce2e', '#ff7350', '#ffffff', '#35c1de', '#a97bff'];

/** Confetti, little clouds and words that float up. Nothing here has any influence on the game. */
export class Effects {
  /** Set when the visitor asked for less motion: words only. */
  calm = false;
  #bits: Bit[] = [];
  #words: Word[] = [];

  clear(): void {
    this.#bits = [];
    this.#words = [];
  }

  confetti(x: number, y: number, amount: number): void {
    if (this.calm) return;
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 190;
      this.#bits.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 130, turn: angle, left: 0.8 + Math.random() * 0.4,
        colour: PAPER[i % PAPER.length]!, kind: 'paper', size: 8,
      });
    }
  }

  puff(x: number, y: number, amount: number, size: number): void {
    if (this.calm) return;
    for (let i = 0; i < amount; i++) {
      const angle = (i / amount) * Math.PI * 2;
      const speed = 30 + Math.random() * 60;
      this.#bits.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7, turn: 0, left: 0.35 + Math.random() * 0.2, colour: '#ffffff', kind: 'puff', size: size * (0.6 + Math.random() * 0.7) });
    }
  }

  word(text: string, x: number, y: number, size: number): void {
    this.#words.push({ text, x, y, left: 1.1, size });
  }

  update(dt: number): void {
    for (const bit of this.#bits) {
      bit.left -= dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      if (bit.kind === 'paper') {
        bit.vy += 520 * dt;
        bit.turn += dt * 6;
      } else {
        bit.vx *= 1 - 3 * dt;
        bit.vy *= 1 - 3 * dt;
      }
    }
    for (const word of this.#words) {
      word.left -= dt;
      if (!this.calm) word.y -= 34 * dt;
    }
    this.#bits = this.#bits.filter((bit) => bit.left > 0);
    this.#words = this.#words.filter((word) => word.left > 0);
  }

  draw(pen: CanvasRenderingContext2D): void {
    for (const bit of this.#bits) {
      pen.fillStyle = bit.colour;
      if (bit.kind === 'puff') {
        pen.globalAlpha = Math.min(0.85, Math.max(0, bit.left * 3));
        pen.beginPath();
        pen.arc(bit.x, bit.y, bit.size, 0, Math.PI * 2);
        pen.fill();
        continue;
      }
      pen.globalAlpha = Math.max(0, Math.min(1, bit.left * 2));
      pen.save();
      pen.translate(bit.x, bit.y);
      pen.rotate(bit.turn);
      pen.fillRect(-bit.size / 2, -2.5, bit.size, 5);
      pen.restore();
    }
    pen.textAlign = 'center';
    pen.lineJoin = 'round';
    for (const word of this.#words) {
      pen.globalAlpha = Math.max(0, Math.min(1, word.left * 2));
      pen.font = `400 ${word.size}px "Lilita One", "Arial Rounded MT Bold", sans-serif`;
      pen.lineWidth = word.size * 0.22;
      pen.strokeStyle = INK;
      pen.strokeText(word.text, word.x, word.y);
      pen.fillStyle = '#fff';
      pen.fillText(word.text, word.x, word.y);
    }
    pen.globalAlpha = 1;
  }
}
