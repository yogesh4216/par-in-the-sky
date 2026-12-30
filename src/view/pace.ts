/** Shares of the full sharpness, from the best picture to the fastest. Each step has about half the pixels of the one before. */
const STEPS = [1, 0.7, 0.5, 0.35] as const;
/** A mean gap between two pictures that feels slow, in milliseconds: fewer than 38 pictures a second. */
const SLOW = 26;
/** Watches this many milliseconds before it decides. */
const WINDOW = 1500;
/** Longer gaps come from another tab or a computer that slept, not from painting. */
const PAUSE = 400;
/** A step has to save at least a fifth of the time, or it is not worth it. */
const GAIN = 0.8;

/** Real pixels for each pixel of the page. */
export const density = (sharpness = 1): number => Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * sharpness);

/** Watches how fast the pictures follow each other. A slow computer gets a less sharp picture, so that the ball still moves smoothly. */
export class Pace {
  #step = 0;
  #time = 0;
  #pictures = 0;
  /** The mean gap before the last step. */
  #before = Infinity;
  #settled = false;

  get sharpness(): number {
    return STEPS[this.#step]!;
  }

  /** Takes the milliseconds since the last picture and answers whether the sharpness has changed. */
  picture(gap: number): boolean {
    if (this.#settled || gap > PAUSE) return false;
    this.#time += gap;
    this.#pictures++;
    if (this.#time < WINDOW) return false;
    const mean = this.#time / this.#pictures;
    this.#time = this.#pictures = 0;
    if (mean < SLOW) {
      this.#before = Infinity;
      return false;
    }
    if (mean > this.#before * GAIN) {
      // The last step did not help, so painting is not the reason. Some displays show 30 pictures a second, and phones that save power do, too.
      this.#settled = true;
      this.#step--;
      return true;
    }
    if (this.#step === STEPS.length - 1) {
      this.#settled = true;
      return false;
    }
    this.#before = mean;
    this.#step++;
    return true;
  }
}
