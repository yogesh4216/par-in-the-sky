import words from './words.json' with { type: 'json' };
import lengths from './lengths.json' with { type: 'json' };
import { makeSky } from '../src/view/sky.ts';
import { scenes } from './scenes.ts';

export interface Line {
  readonly id: string;
  readonly text: string;
  readonly at: number;
  readonly end: number;
}

export type Mark = 'tick' | 'good' | 'back' | 'alarm' | 'off' | 'card';

/** The music has two beats in a second. Cuts fall on a beat, small things on half of one. */
export const onBeat = (time: number): number => Math.round(time * 2) / 2;
export const onHalfBeat = (time: number): number => Math.round(time * 4) / 4;

export interface Scene {
  readonly seconds: number;
  readonly lines: readonly Line[];
  /** Draws the picture of one moment. Called 60 times for each second, in order. */
  frame(time: number, number: number): void | Promise<void>;
  /** Moments with a small sound of the film: second, and the name of the sound. */
  readonly marks?: readonly (readonly [number, Mark])[];
  /** Windows whose sounds belong into the film. */
  readonly heard?: readonly { readonly film: any }[];
  /** Notes for whoever makes the film, for example what went differently than planned. */
  report?(): unknown;
}

/** Sets the spoken lines of a scene one after the other. `gaps` are the seconds before each line. */
export function speak(scene: keyof typeof words, gaps: readonly number[]): Line[] {
  let time = 0;
  return words[scene].map((text, i) => {
    const id = `${scene}-${i}`;
    const at = time + (gaps[i] ?? 0.35);
    time = at + lengths[id as keyof typeof lengths];
    return { id, text, at, end: time };
  });
}

const caption = document.querySelector<HTMLElement>('#caption')!;
const parts = ['#set', '#hand', '#front'].map((name) => document.querySelector<HTMLElement>(name)!);
const back = document.querySelector<HTMLCanvasElement>('#sky')!.getContext('2d')!;
const sky = makeSky(1920, 1080, 1, [0.5, -0.4]);
let scene: Scene | null = null;
let first = false;

const wav = (sound: Float32Array): string => {
  const bytes = new Uint8Array(sound.buffer, sound.byteOffset, sound.byteLength);
  let text = '';
  for (let i = 0; i < bytes.length; i += 32_768) text += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return btoa(text);
};

Object.assign(window, {
  studio: {
    async open(name: keyof typeof scenes) {
      await document.fonts.ready;
      await Promise.all(['400 30px "Lilita One"', '700 20px "Barlow Condensed"', '600 20px "Barlow Condensed"', '600 20px Barlow', '400 20px Barlow'].map((font) => document.fonts.load(font)));
      const made = await scenes[name]();
      first = name === 'hook';
      // The next scene begins on a beat.
      scene = { ...made, seconds: Math.ceil(made.seconds * 2 - 0.1) / 2 };
      return { seconds: scene.seconds, lines: scene.lines, marks: scene.marks ?? [] };
    },
    async frame(number: number) {
      const time = number / 60;
      // The set: the sky of the game at night, so that the windows stand out.
      sky.draw(back, 0);
      back.fillStyle = 'rgba(3,22,40,.80)';
      back.fillRect(0, 0, 1920, 1080);
      await scene!.frame(time, number);
      // Every scene comes and goes with a very short fade. The film itself begins at once.
      const strength = Math.min(1, first ? 1 : (time + 0.02) / 0.16, (scene!.seconds - time) / 0.13);
      for (const part of parts) part.style.opacity = String(Math.max(0, strength));
      const line = scene!.lines.find((line) => time >= line.at - 0.08 && time < line.end + 0.3);
      caption.textContent = line?.text ?? '';
    },
    /** All sounds of the scene, each a list of samples at 48,000 per second. */
    async sounds() {
      const sounds: string[] = [];
      for (const { film } of scene!.heard ?? []) if (film.audio) sounds.push(wav((await film.audio.startRendering()).getChannelData(0)));
      return sounds;
    },
    report: () => scene!.report?.() ?? null,
  },
});
