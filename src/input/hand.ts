import { readFlick, type Motion, type Sample } from './flick.ts';

/** What the page wants to know about the hand. Places are in pixels inside the element. */
export interface HandTarget {
  /** Is this place close enough to the ball to hold it? */
  canPress(x: number, y: number): boolean;
  /** Radius of the ring around the press point. The ball leaves when the hand crosses it. */
  ring(): number;
  pressed(x: number, y: number): void;
  flicked(motion: Motion): void;
  /** The ball was let go without a shot. */
  dropped(): void;
  /** Any sign of life, for the reset to the title. */
  touched?(): void;
}

/** Letting go earlier still shoots once the hand has moved this far. */
const SHORTEST_FLICK = 12;
/** A mouse that lets go within this distance has tapped: the ball stays in the hand for a trackpad flick. */
const TAP = 7;
const TAP_TIME = 1600;

interface Press {
  readonly id: number;
  readonly mouse: boolean;
  readonly samples: Sample[];
}

/** Press near the ball, leave the ring, and it is gone. Works the same on the course and on the start lane. */
export function attachHand(element: HTMLElement, target: HandTarget): { cancel(): void; detach(): void } {
  let press: Press | null = null;
  let tapTimer = 0;
  const stop = new AbortController();
  const listen = <K extends keyof HTMLElementEventMap>(name: K, handler: (event: HTMLElementEventMap[K]) => void) =>
    element.addEventListener(name, handler, { signal: stop.signal, passive: false });

  const place = (event: PointerEvent): Sample => {
    const box = element.getBoundingClientRect();
    return [event.timeStamp, event.clientX - box.left, event.clientY - box.top];
  };
  const distance = (p: Press) => {
    const a = p.samples[0]!;
    const b = p.samples[p.samples.length - 1]!;
    return Math.hypot(b[1] - a[1], b[2] - a[2]);
  };
  const add = (p: Press, sample: Sample) => {
    const last = p.samples[p.samples.length - 1]!;
    if (sample[0] > last[0] && (sample[1] !== last[1] || sample[2] !== last[2])) p.samples.push(sample);
  };
  const end = (): Press | null => {
    const p = press;
    press = null;
    window.clearTimeout(tapTimer);
    return p;
  };
  const drop = () => {
    if (end()) target.dropped();
  };
  const shoot = (ring: number) => {
    const p = end();
    if (p) target.flicked(readFlick(p.samples, ring));
  };

  listen('pointerdown', (event) => {
    target.touched?.();
    // Without this, dragging selects text, scrolls the page or opens a menu instead of flicking.
    event.preventDefault();
    if (press || event.button > 0) return;
    const sample = place(event);
    if (!target.canPress(sample[1], sample[2])) return;
    press = { id: event.pointerId, mouse: event.pointerType === 'mouse', samples: [sample] };
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // A pointer made by a script cannot be captured. The flick still works inside the element.
    }
    target.pressed(sample[1], sample[2]);
  });

  listen('pointermove', (event) => {
    target.touched?.();
    if (!press || event.pointerId !== press.id) return;
    const all = event.getCoalescedEvents?.() ?? [];
    for (const one of all.length > 0 ? all : [event]) {
      add(press, place(one));
      const ring = target.ring();
      if (distance(press) >= ring) {
        shoot(ring);
        return;
      }
    }
  });

  const release = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return;
    add(press, place(event));
    const moved = distance(press);
    if (event.type === 'pointerup' && press.mouse && moved < TAP) {
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(drop, TAP_TIME);
    } else if (event.type === 'pointerup' && moved >= SHORTEST_FLICK) shoot(moved);
    else drop();
  };
  listen('pointerup', release);
  listen('pointercancel', release);
  for (const name of ['contextmenu', 'dragstart', 'selectstart'] as const) listen(name, (event) => event.preventDefault());

  return {
    cancel: drop,
    detach: () => {
      end();
      stop.abort();
    },
  };
}
