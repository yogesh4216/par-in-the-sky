/**
 * The sound of the film: the voice, the sounds of the game, and a small tune that is made here, note by note.
 * `node video/sound.ts <scene> …` reads what `film.ts` has written, and `voice/<line>.f32`. `join.ts` calls it.
 * All sounds have 48,000 samples per second.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Line, Mark } from './studio.ts';

const RATE = 48_000;
const BEAT = 0.5;
const STEP = BEAT / 4;
const out = process.env.FILM_OUT ?? join(import.meta.dirname, 'out');

interface Take {
  readonly name: string;
  readonly begin: number;
  readonly seconds: number;
  readonly lines: readonly Line[];
  readonly marks: readonly (readonly [number, Mark])[];
  readonly sounds: number;
}

let length = 0;
const takes: Take[] = process.argv.slice(2).map((name) => {
  const take = { name, begin: length, ...JSON.parse(readFileSync(join(out, `${name}.json`), 'utf8')) };
  length += take.seconds;
  return take;
});
const samples = Math.round(length * RATE);

/** Two channels as long as the film. */
class Bus {
  readonly left = new Float32Array(samples);
  readonly right = new Float32Array(samples);

  add(i: number, value: number, pan = 0): void {
    if (i < 0 || i >= samples) return;
    this.left[i]! += value * Math.min(1, 1 - pan);
    this.right[i]! += value * Math.min(1, 1 + pan);
  }

  mix(other: Bus, gain: (i: number) => number): void {
    for (let i = 0; i < samples; i++) {
      const g = gain(i);
      this.left[i]! += other.left[i]! * g;
      this.right[i]! += other.right[i]! * g;
    }
  }
}

const music = new Bus();
/** What also goes into the echo and into the room. */
const room = new Bus();
const effects = new Bus();
const voice = new Bus();
const game = new Bus();

let seed = 7;
const noise = () => {
  seed = (Math.imul(seed, 1_103_515_245) + 12_345) | 0;
  return seed / 2 ** 31;
};
const TURN = Math.PI * 2;
const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Calls `at` for every sample of a sound, with the seconds since its start. */
function play(time: number, seconds: number, at: (i: number, t: number) => void): void {
  const start = Math.round(time * RATE);
  for (let i = 0; i < seconds * RATE; i++) at(start + i, i / RATE);
}

/** A soft wooden key, like on a kalimba. */
function key(bus: Bus, time: number, note: number, strength: number, pan = 0, wet = 0.5): void {
  const f = TURN * pitch(note);
  play(time, 1.7, (i, t) => {
    const attack = Math.min(1, t / 0.002);
    const s = Math.sin(f * t) * Math.exp(-t * 3.6) + 0.3 * Math.sin(2 * f * t + 0.4) * Math.exp(-t * 8) + 0.13 * Math.sin(5.4 * f * t) * Math.exp(-t * 34);
    const value = s * strength * attack * 0.16;
    bus.add(i, value, pan);
    if (wet) room.add(i, value * wet, pan * 1.4);
  });
}

/** A plucked nylon string: a short noise that goes round and gets softer. */
function string(time: number, note: number, strength: number, pan: number): void {
  const period = RATE / pitch(note) - 0.5;
  const size = Math.floor(period);
  const part = period - size;
  const loop = new Float32Array(size + 1);
  let soft = 0;
  for (let i = 0; i <= size; i++) loop[i] = soft = soft * 0.55 + noise() * 0.45;
  let at = 0;
  let last = 0;
  play(time, 0.7, (i, t) => {
    const next = (at + 1) % (size + 1);
    const now = loop[at]! * part + loop[next]! * (1 - part);
    loop[at] = (now + last) * 0.4965;
    last = now;
    at = next;
    const value = now * strength * 0.3 * Math.exp(-t * 5) * Math.min(1, t / 0.0015);
    music.add(i, value, pan);
    room.add(i, value * 0.35, -pan);
  });
}

function bass(time: number, note: number, seconds: number, strength: number): void {
  const f = TURN * pitch(note);
  play(time, seconds + 0.06, (i, t) => {
    const shape = Math.min(1, t / 0.008) * Math.min(1, Math.max(0, (seconds + 0.06 - t) / 0.06)) * (0.55 + 0.45 * Math.exp(-t * 5));
    music.add(i, Math.tanh(1.5 * (Math.sin(f * t) + 0.38 * Math.sin(2 * f * t) + 0.1 * Math.sin(3 * f * t))) * shape * strength * 0.17);
  });
}

function pad(time: number, notes: readonly number[], seconds: number, strength: number): void {
  notes.forEach((note, n) => {
    for (const side of [-1, 1]) {
      const f = TURN * pitch(note) * (1 + side * 0.0016);
      play(time, seconds + 0.5, (i, t) => {
        const shape = Math.min(1, t / 0.35) * Math.min(1, Math.max(0, (seconds + 0.5 - t) / 0.5));
        const value = (Math.sin(f * t + n) + 0.3 * Math.sin(2 * f * t) + 0.12 * Math.sin(3 * f * t) + 0.05 * Math.sin(5 * f * t)) * shape * strength * 0.021;
        music.add(i, value, side * 0.6);
        room.add(i, value * 0.6, side * 0.8);
      });
    }
  });
}

function kick(time: number, strength: number, bus = music): void {
  play(time, 0.32, (i, t) => bus.add(i, Math.sin(TURN * (46 * t + 3.1 * (1 - Math.exp(-32 * t)))) * Math.exp(-t * 13) * strength * 0.5));
}

function clap(time: number, strength: number): void {
  let low = 0;
  let band = 0;
  play(time, 0.22, (i, t) => {
    const bursts = t < 0.024 ? 1 - ((t * 1000) % 8) / 9 : Math.exp(-(t - 0.024) * 26);
    // A filter around 1,500 Hz.
    const high = noise() - low - 0.9 * band;
    band += 0.19 * high;
    low += 0.19 * band;
    const value = band * bursts * strength * 0.2;
    music.add(i, value, 0.08);
    room.add(i, value * 0.5, -0.2);
  });
}

function shaker(time: number, strength: number, pan: number): void {
  let last = 0;
  play(time, 0.09, (i, t) => {
    const now = noise();
    music.add(i, (now - last) * Math.min(1, t / 0.012) * Math.exp(-t * 48) * strength * 0.05, pan);
    last = now;
  });
}

/** A small block of wood. */
function wood(time: number, high: boolean, strength: number, pan: number): void {
  const f = TURN * (high ? 1180 : 860);
  play(time, 0.12, (i, t) => {
    const value = (Math.sin(f * t) + 0.4 * Math.sin(2.7 * f * t)) * Math.exp(-t * 58) * Math.min(1, t / 0.001) * strength * 0.09;
    music.add(i, value, pan);
    room.add(i, value * 0.5, -pan);
  });
}

/** Air: before a cut it gets louder, after a cut it goes away. */
function air(time: number, before: number, after: number, strength: number, bus = music): void {
  let soft = 0;
  play(time - before, before + after, (i, t) => {
    const shape = t < before ? (t / before) ** 3 : Math.exp(((before - t) * 5) / after);
    const now = noise();
    soft += 0.32 * (now - soft);
    bus.add(i, (now - soft) * shape * strength * 0.06, Math.sin(t * 5) * 0.5);
  });
}

type Chord = readonly [bass: number, ...notes: number[]];
const F: Chord = [41, 57, 60, 64, 67];
const G: Chord = [43, 59, 62, 64, 67];
const Em: Chord = [40, 55, 59, 62, 67];
const Am: Chord = [45, 55, 60, 64, 67];
const Dm: Chord = [38, 57, 60, 65, 69];
const C: Chord = [36, 55, 60, 64, 67];
const E7: Chord = [40, 56, 59, 62, 64];
const Bb: Chord = [34, 57, 62, 65, 69];

type Pattern = readonly (readonly [step: number, note: number, strength: number])[];
const EASY: Pattern = [[0, 0, 1], [3, 2, 0.8], [6, 1, 0.7], [8, 3, 0.9], [11, 2, 0.7], [14, 1, 0.6]];
const BUSY: Pattern = [[0, 0, 1], [2, 1, 0.55], [3, 2, 0.8], [6, 3, 0.8], [8, 1, 0.9], [10, 2, 0.55], [11, 3, 0.8], [14, 2, 0.6]];
const WAVE: Pattern = [[0, 0, 0.9], [2, 1, 0.6], [4, 2, 0.7], [6, 3, 0.8], [8, 2, 0.8], [10, 1, 0.6], [12, 3, 0.8], [14, 2, 0.6]];
const THIN: Pattern = [[0, 2, 0.8], [6, 3, 0.6], [12, 1, 0.55]];

type Song = readonly (readonly [beat: number, note: number])[];
/** Two little songs. This one goes with F, G, Em, Am. */
const SONG: Song = [[0, 76], [1.5, 72], [2, 74], [3, 76], [4, 74], [5.5, 71], [6, 67], [8, 79], [9, 76], [9.5, 74], [10, 71], [11, 74], [12, 72], [14, 69], [15, 67]];
/** And this one with F, G, Am, G, F, G, C. */
const REPLY: Song = [[0, 81], [1, 79], [2, 76], [4, 74], [5.5, 76], [6, 79], [8, 76], [9, 72], [10, 69], [12, 71], [13, 74], [14, 79], [16, 81], [17.5, 84], [18, 79], [20, 83], [21, 79], [22, 74], [24, 76], [26, 79]];

interface Part {
  /** One chord for each bar of four beats. The next scene cuts the last bar short. */
  readonly chords: readonly Chord[];
  readonly keys: Pattern;
  /** 0: none, 1: light, 2: all. */
  readonly drums: 0 | 1 | 2;
  readonly strings?: boolean;
  readonly pad?: number;
  readonly song?: Song;
  readonly wood?: boolean;
  /** The music stops at this second of the scene. */
  readonly until?: number;
}

const PARTS: Record<string, Part> = {
  hook: { chords: [F, G, Em, Am, G], keys: EASY, drums: 1, song: SONG, pad: 0.7 },
  start: { chords: [F, G, Em, Am, Dm, G, G], keys: EASY, drums: 2, strings: true },
  race: { chords: [F, G, Em, Am, Dm, G, C, C, F, G], keys: BUSY, drums: 2, strings: true },
  end: { chords: [Am, F, C, G, Am, F, G], keys: EASY, drums: 1, strings: true, pad: 0.6 },
  board: { chords: [F, G, Am, G, F, G, C, C], keys: WAVE, drums: 2, wood: true, song: REPLY },
  morning: { chords: [F, C, Dm, F, G], keys: WAVE, drums: 1, wood: true, pad: 0.8 },
  gold: { chords: [Am, F, G], keys: BUSY, drums: 2, wood: true, strings: true },
  evening: { chords: [F, G, C], keys: BUSY, drums: 2, strings: true, pad: 0.6 },
  exact: { chords: [Am, F, Am, F, Dm, E7], keys: THIN, drums: 0, pad: 1 },
  exam: { chords: [Dm, Am, G, C, C], keys: EASY, drums: 1, pad: 0.9 },
  swarm: { chords: [Dm, Dm, Bb, Bb, Dm], keys: BUSY, drums: 1, pad: 1 },
  repair: { chords: [Dm, F, Am, G, C, C], keys: WAVE, drums: 1, wood: true, pad: 0.6 },
  close: { chords: [F, G, F, C, C], keys: EASY, drums: 1, song: SONG, strings: true, pad: 0.8, until: 6 },
};

function compose(take: Take): void {
  const part = PARTS[take.name]!;
  const alarm = take.marks.find(([, mark]) => mark === 'alarm')?.[0];
  const end = Math.min(take.seconds, part.until ?? Infinity, alarm ?? Infinity);
  const { begin } = take;
  for (let bar = 0; bar * 2 < end; bar++) {
    const from = bar * 4 * BEAT;
    // In the last scene two chords share a bar before the last one.
    const chord = part.chords[Math.min(bar, part.chords.length - 1)]!;
    const left = Math.min(4 * BEAT, end - from);
    const [low, ...notes] = chord;
    const inside = (step: number) => step * STEP < left - 0.01;
    if (part.pad) pad(begin + from, notes, left, part.pad);
    for (const [step, note, strength] of part.keys) if (inside(step)) key(music, begin + from + step * STEP, notes[note]! + 12, strength * 0.75, note % 2 ? 0.35 : -0.35);
    if (part.drums > 0) {
      for (let step = 0; step < 16; step += part.drums === 2 ? 1 : 2) if (inside(step)) shaker(begin + from + step * STEP, step % 4 === 2 ? 1 : step % 2 ? 0.32 : 0.55, step % 4 ? 0.3 : -0.2);
      for (const step of part.drums === 2 ? [0, 6, 8] : [0, 8]) if (inside(step)) kick(begin + from + step * STEP, step === 6 ? 0.6 : 0.9);
      if (part.drums === 2) for (const step of [4, 12]) if (inside(step)) clap(begin + from + step * STEP, 0.9);
    }
    if (part.wood) for (const [step, high] of [[3, 1], [6, 0], [10, 1], [13, 0]] as const) if (inside(step)) wood(begin + from + step * STEP, high === 1, 0.9, high ? 0.45 : -0.45);
    if (part.strings) for (const step of [4, 7, 12, 14]) if (inside(step)) notes.forEach((note, n) => string(begin + from + step * STEP + n * 0.012, note + 12, step % 4 ? 0.45 : 0.75, 0.25 - n * 0.16));
    if (alarm) {
      // The bass runs until the alarm.
      for (let step = 0; step < 16; step += 2) if (inside(step)) bass(begin + from + step * STEP, low + 12, STEP * 1.5, 0.4 + 0.3 * ((from + step * STEP) / alarm));
    } else {
      for (const [step, seconds, up] of part.drums === 2 ? [[0, 0.62, 0], [6, 0.2, 12], [8, 0.4, 0], [12, 0.34, 7]] as const : [[0, 1.8, 0]] as const) {
        if (inside(step)) bass(begin + from + step * STEP, low + up, Math.min(seconds, left - step * STEP - 0.02), up ? 0.6 : 0.85);
      }
    }
  }
  if (part.song) for (const [beat, note] of part.song) if (beat * BEAT < end - 0.4) key(music, begin + beat * BEAT, note, 0.8, 0.1, 0.8);
  if (take !== takes[0]) air(begin, 0.45, 0.9, 1);
  if (alarm) {
    air(begin + alarm, 2, 0.25, 0.9);
    // After the alarm it is quiet for a moment. Then a soft chord leads to the next scene.
    pad(begin + alarm + 2, [57, 62, 65, 69], take.seconds - alarm - 2, 1.1);
  }
  if (part.until) {
    // The last chord of the film rings out.
    const at = begin + part.until;
    pad(at, [48, 55, 60, 64, 67, 72], 1.8, 1.1);
    bass(at, 36, 2, 1);
    kick(at, 1);
    air(at, 0.5, 1.6, 1.3);
    [60, 64, 67, 72, 76, 79, 84].forEach((note, i) => key(music, at + i * 0.045, note, 0.95 - i * 0.07, i % 2 ? 0.4 : -0.4, 0.9));
  }
}

let ticks = 0;
const MARKS: Record<Mark, (time: number) => void> = {
  tick: (time) => key(effects, time, [79, 81, 83, 84][ticks++ % 4]!, 1, 0, 0.5),
  good: (time) => [72, 76, 79, 84].forEach((note, i) => key(effects, time + i * 0.05, note, 1, i % 2 ? 0.3 : -0.3, 0.7)),
  back: (time) => [67, 61].forEach((note, i) => key(effects, time + i * 0.13, note, 1.3, 0, 0.3)),
  alarm: (time) => {
    kick(time, 0.8, effects);
    [50, 51].forEach((note) => key(effects, time, note, 1.1, 0, 0.8));
  },
  off: (time) => play(time, 0.28, (i, t) => effects.add(i, Math.sin(TURN * (110 * t + 26 * (1 - Math.exp(-14 * t)))) * Math.exp(-t * 9) * Math.min(1, t / 0.004) * 0.3)),
  card: (time) => air(time, 0.05, 0.16, 2.2, effects),
};

const read = (path: string) => {
  const bytes = readFileSync(path);
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};

/** How loud the loud half of a sound is. */
const loudness = (sound: Float32Array) => {
  const parts: number[] = [];
  for (let i = 0; i + 2400 <= sound.length; i += 2400) {
    let sum = 0;
    for (let k = 0; k < 2400; k++) sum += sound[i + k]! ** 2;
    parts.push(sum / 2400);
  }
  parts.sort((a, b) => b - a);
  const loud = parts.slice(0, Math.ceil(parts.length / 2));
  return Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length);
};

/** 1 while somebody speaks, with soft edges. */
const talk = new Float32Array(samples);

for (const take of takes) {
  ticks = 0;
  compose(take);
  for (const [at, mark] of take.marks) MARKS[mark](take.begin + at);
  for (let n = 0; n < take.sounds; n++) {
    const sound = read(join(out, `${take.name}-${n}.f32`));
    const start = Math.round(take.begin * RATE);
    // The sounds of a scene end with it.
    const last = Math.round(take.seconds * RATE);
    for (let i = 0; i < Math.min(sound.length, last); i++) game.add(start + i, sound[i]! * Math.min(1, (last - i) / 4800));
  }
  for (const line of take.lines) {
    const path = join(out, 'voice', `${line.id}.f32`);
    if (!existsSync(path)) throw new Error(`No voice for ${line.id}`);
    const sound = read(path);
    const gain = 0.16 / loudness(sound);
    const start = Math.round((take.begin + line.at) * RATE);
    for (let i = 0; i < sound.length; i++) voice.add(start + i, sound[i]! * gain);
    for (let i = start; i < start + sound.length && i < samples; i++) talk[i] = 1;
  }
}

/** The room: eight echoes that feed each other. */
function reverb(input: Bus): Bus {
  const result = new Bus();
  const sizes = [1553, 1867, 2131, 2399, 2741, 3089, 3491, 3907];
  const lines = sizes.map((size) => new Float32Array(size));
  const soft = new Float32Array(8);
  const values = new Float32Array(8);
  // A slower echo in time with the music, from side to side.
  const wait = Math.round(3 * STEP * RATE);
  const echo = new Bus();
  for (let i = 0; i < samples; i++) {
    const [l, r] = [input.left[i]!, input.right[i]!];
    if (i >= wait) {
      echo.left[i] = 0.34 * (echo.right[i - wait]! + input.right[i - wait]!);
      echo.right[i] = 0.34 * (echo.left[i - wait]! + input.left[i - wait]!);
    }
    let sum = 0;
    for (let n = 0; n < 8; n++) {
      const line = lines[n]!;
      soft[n]! += 0.42 * (line[i % line.length]! - soft[n]!);
      sum += values[n] = soft[n]! * 0.86;
    }
    for (let n = 0; n < 8; n++) lines[n]![i % lines[n]!.length] = values[n]! - sum / 4 + (n % 2 ? r + echo.right[i]! * 0.5 : l + echo.left[i]! * 0.5) * 0.35;
    result.left[i] = (values[0]! + values[2]! + values[4]! + values[6]!) * 0.5 + echo.left[i]!;
    result.right[i] = (values[1]! + values[3]! + values[5]! + values[7]!) * 0.5 + echo.right[i]!;
  }
  return result;
}

const wet = reverb(room);
// Music and game step back while somebody speaks: quickly down, slowly up, and a moment before the first word.
let back = 0;
const ahead = Math.round(0.1 * RATE);
const step = new Float32Array(samples);
for (let i = 0; i < samples; i++) {
  const goal = Math.max(talk[i]!, talk[Math.min(samples - 1, i + ahead)]!);
  back += (goal - back) / (RATE * (goal > back ? 0.06 : 0.22));
  step[i] = back;
}
const level = (free: number, talking: number) => (i: number) => free + (talking - free) * step[i]!;
const ending = (i: number) => Math.min(1, (samples - i) / (0.9 * RATE));

const all = new Bus();
const under = new Bus();
under.mix(music, level(0.62, 0.23));
under.mix(wet, level(0.62, 0.23));
under.mix(game, level(0.9, 0.5));
under.mix(effects, level(0.8, 0.45));
all.mix(voice, () => 1);
all.mix(under, ending);

const save = (bus: Bus, name: string) => {
  const both = new Float32Array(samples * 2);
  for (let i = 0; i < samples; i++) {
    both[2 * i] = bus.left[i]!;
    both[2 * i + 1] = bus.right[i]!;
  }
  writeFileSync(join(out, `${name}.f32`), new Uint8Array(both.buffer));
};
save(all, 'sound');
save(under, 'sound-under');
save(voice, 'sound-voice');

const clock = (time: number) => {
  const ms = Math.round(time * 1000);
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
  return `${two(ms / 3_600_000)}:${two((ms / 60_000) % 60)}:${two((ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`;
};
const spoken = takes.flatMap((take) => take.lines.map((line) => ({ ...line, from: take.begin + line.at, to: take.begin + line.end + 0.25 })));
writeFileSync(join(out, 'par-in-the-sky.srt'), spoken.map((line, i) => `${i + 1}\n${clock(line.from)} --> ${clock(line.to)}\n${line.text}\n`).join('\n'));
console.log(`${length} seconds,`, takes.map((take) => `${take.name} ${take.begin}`).join(', '));
