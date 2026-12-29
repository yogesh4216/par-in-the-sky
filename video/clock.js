// Runs in every window of the film before the page's own code.
window.film = {
  now: 0,
  /** Seconds since the scene began, for the sounds. Far away while nothing is filmed. */
  heard: 1e6,
  /** The sounds of the page, written down for the whole scene. */
  audio: null,
  length: 60,
};

// The page makes its sounds as always. They land in a recording, at the second in which they are seen.
window.AudioContext = class {
  constructor() {
    const { film } = window;
    if (film.audio) return film.audio;
    const context = new OfflineAudioContext(1, Math.ceil(48_000 * film.length), 48_000);
    Object.defineProperty(context, 'currentTime', { get: () => film.heard });
    Object.defineProperty(context, 'state', { get: () => 'running' });
    context.resume = () => Promise.resolve();
    film.audio = context;
    return context;
  }
};

// In the windows with the game, time stands still until the film moves it on.
if (window !== window.top) {
  const { film } = window;
  const RealDate = Date;
  const began = RealDate.UTC(2026, 11, 29, 9, 0);
  const timers = new Map();
  let last = 0;
  const later = (run, wait, every) => {
    timers.set(++last, { at: film.now + Math.max(0, wait || 0), run, every });
    return last;
  };
  performance.now = () => film.now;
  window.Date = class extends RealDate {
    constructor(...parts) {
      if (parts.length > 0) super(...parts);
      else super(began + film.now);
    }
    static now() {
      return began + film.now;
    }
  };
  window.setTimeout = (run, wait, ...rest) => later(() => run(...rest), wait, 0);
  window.setInterval = (run, wait, ...rest) => later(() => run(...rest), wait, Math.max(1, wait || 0));
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  // The film draws every picture by itself.
  window.requestAnimationFrame = () => 0;
  // The size of the window in the picture decides how sharp the canvas has to be.
  const sharp = Number(window.name) || 1;
  Object.defineProperty(window, 'devicePixelRatio', { get: () => sharp });

  /** Fades and transitions of the page follow the clock of the film, too. */
  const seen = new WeakMap();
  const fades = () => {
    for (const fade of document.getAnimations()) {
      if (!seen.has(fade)) {
        seen.set(fade, film.now);
        fade.pause();
      }
      const time = film.now - seen.get(fade);
      if (time >= fade.effect.getComputedTiming().endTime) fade.finish();
      else fade.currentTime = time;
    }
  };

  film.tick = (ms) => {
    const goal = film.now + ms;
    for (;;) {
      let next = null;
      for (const [id, timer] of timers) if (timer.at <= goal && (!next || timer.at < next[1].at)) next = [id, timer];
      if (!next) break;
      const [id, timer] = next;
      film.now = Math.max(film.now, timer.at);
      if (timer.every) timer.at += timer.every;
      else timers.delete(id);
      timer.run();
    }
    film.now = goal;
    fades();
  };
}
