import type { Day } from '../day/day.ts';
import type { HandAct } from '../game/race.ts';

export interface LastVisitor {
  readonly name: string;
  readonly place: number;
  readonly of: number;
  readonly end: number;
}

/** What the game tells the second screen. The second screen runs the same physics, so a race is only a list of hand movements. */
export type FromGame =
  | { readonly kind: 'day'; readonly day: Day; readonly last: LastVisitor | null }
  | { readonly kind: 'race'; readonly name: string; readonly tick: number; readonly acts: readonly HandAct[] }
  | { readonly kind: 'acts'; readonly tick: number; readonly acts: readonly HandAct[] }
  | { readonly kind: 'idle' }
  | { readonly kind: 'film' };

/** 'hello' asks for everything, 'here' says every two seconds that the screen is still open. */
export type FromBoard = { readonly kind: 'hello' } | { readonly kind: 'here' };

const CHANNEL = 'par-in-the-sky';

interface Envelope<T> {
  readonly game: typeof CHANNEL;
  readonly to: 'game' | 'board';
  readonly from: number;
  readonly number: number;
  readonly message: T;
}

/**
 * Two windows of the same page on the same computer talk without any network. Every message goes both ways a browser offers,
 * because some browsers keep pages opened from disk apart in one of them. The receiver drops the second copy.
 */
export class Link<Out, In> {
  readonly #role: 'game' | 'board';
  readonly #receive: (message: In) => void;
  readonly #me = Math.random();
  readonly #seen = new Map<number, number>();
  readonly #channel: BroadcastChannel | null;
  #number = 0;
  /** The other window, when one of them opened the other. */
  partner: Window | null = null;

  constructor(role: 'game' | 'board', receive: (message: In) => void) {
    this.#role = role;
    this.#receive = receive;
    this.#channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    this.#channel?.addEventListener('message', (event) => this.#open(event.data));
    window.addEventListener('message', (event) => {
      if (event.source !== null && event.source === this.partner) this.#open(event.data);
    });
  }

  send(message: Out): void {
    const envelope: Envelope<Out> = { game: CHANNEL, to: this.#role === 'game' ? 'board' : 'game', from: this.#me, number: ++this.#number, message };
    this.#channel?.postMessage(envelope);
    // A page opened from disk has no address to name here. Nothing in a message is private.
    if (this.partner && !this.partner.closed) this.partner.postMessage(envelope, '*');
  }

  #open(data: unknown): void {
    const envelope = data as Partial<Envelope<In>> | null;
    if (envelope?.game !== CHANNEL || envelope.to !== this.#role || typeof envelope.from !== 'number' || typeof envelope.number !== 'number' || !envelope.message) return;
    if (envelope.number <= (this.#seen.get(envelope.from) ?? 0)) return;
    this.#seen.set(envelope.from, envelope.number);
    this.#receive(envelope.message);
  }
}
