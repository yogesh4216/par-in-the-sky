import type { SimEvent } from './sim/types.ts';

/** All sounds are made here, in code. No recordings, no music. */
export class Sound {
  #context: AudioContext | null = null;
  on = true;
  /** Called when somebody switches the sound on or off. */
  changed: () => void = () => {};

  /** Browsers allow sound only after a click or a touch. Call this from one. */
  wake(): void {
    try {
      this.#context ??= new AudioContext();
      // A browser may refuse, or the page may close before it answers. Then the game goes on without sound.
      if (this.#context.state !== 'running') this.#context.resume().catch(() => {});
    } catch {
      this.#context = null;
    }
  }

  #tone(from: number, to: number, length: number, shape: OscillatorType, loud: number, wait = 0): void {
    const context = this.#context;
    if (!this.on || !context || context.state !== 'running') return;
    const start = context.currentTime + wait;
    const voice = context.createOscillator();
    const volume = context.createGain();
    voice.type = shape;
    voice.frequency.setValueAtTime(from, start);
    voice.frequency.exponentialRampToValueAtTime(Math.max(30, to), start + length);
    volume.gain.setValueAtTime(loud, start);
    volume.gain.exponentialRampToValueAtTime(0.0008, start + length);
    voice.connect(volume).connect(context.destination);
    voice.start(start);
    voice.stop(start + length + 0.02);
  }

  flick(power: number): void {
    this.#tone(800 + 700 * power, 240, 0.07, 'triangle', 0.1 + 0.16 * power);
  }

  beep(last: boolean): void {
    if (last) this.#tone(1040, 1040, 0.28, 'square', 0.06);
    else this.#tone(520, 520, 0.1, 'square', 0.05);
  }

  /** Three rising notes for a good moment, five for a very good one. */
  cheer(great: boolean): void {
    const notes = great ? [523, 659, 784, 1047, 1319] : [660, 880, 1180];
    notes.forEach((note, i) => this.#tone(note, note, 0.13 + (great ? 0.07 : 0), 'triangle', 0.1, 0.07 + i * 0.08));
  }

  event(event: SimEvent): void {
    switch (event.kind) {
      case 'wall': return this.#tone(330, 180, 0.05, 'square', Math.min(0.06, event.strength / 9000));
      case 'bumper': return this.#tone(300, 760, 0.11, 'square', 0.05);
      case 'jump': return this.#tone(300, 900, 0.22, 'sine', 0.09);
      case 'land': return this.#tone(200, 90, 0.08, 'sine', 0.16);
      case 'fall': return this.#tone(720, 90, 0.5, 'sine', 0.1);
      case 'cup': return this.#tone(240, 110, 0.1, 'sine', 0.26);
      case 'moved-on': return this.#tone(420, 210, 0.3, 'triangle', 0.09);
    }
  }
}
