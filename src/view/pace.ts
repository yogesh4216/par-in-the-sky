/** Shares of the full sharpness, from the best picture to the fastest. */
const STEPS = [1, 0.7, 0.5, 0.35] as const;
/** A mean gap between two pictures that feels slow, in milliseconds: fewer than 38 pictures a second. */
const SLOW = 26;
/** Watches this many milliseconds before it decides. */
const WINDOW = 1500;
/** Longer gaps come from another tab or a computer that slept, not from painting. */
const PAUSE = 400;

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
    if (mean > this.#before * 0.9) {
      // The last step did not help, so painting is not the reason. Some displays show 30 pictures a second, and phones that save power do, too.
      this.#settled = true;
      this.#step--;
      return true;
    }
    if (this.#step === STEPS.length - 1) return false;
    this.#before = mean;
    this.#step++;
    return true;
  }
}
