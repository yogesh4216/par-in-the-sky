import { describe, expect, it } from 'vitest';
import { Pace } from '../src/view/pace.ts';

/** Shows pictures for some seconds. `gap` gives the milliseconds between two of them for a sharpness. */
function show(pace: Pace, seconds: number, gap: (sharpness: number) => number): number[] {
  const seen = [pace.sharpness];
  for (let time = 0; time < seconds * 1000;) {
    const wait = gap(pace.sharpness);
    time += wait;
    if (pace.picture(wait)) seen.push(pace.sharpness);
  }
  return seen;
}

describe('the sharpness of the picture', () => {
  it('stays full on a normal computer', () => {
    expect(show(new Pace(), 60, () => 16.7)).toEqual([1]);
  });

  it('goes down until the picture is smooth, and no further', () => {
    // The time grows with the number of pixels: 60 ms at full sharpness.
    expect(show(new Pace(), 60, (sharpness) => Math.max(16.7, 60 * sharpness ** 2))).toEqual([1, 0.7, 0.5]);
  });

  it('stays full when painting is not to blame, for example on a phone that saves power', () => {
    expect(show(new Pace(), 60, () => 33.3)).toEqual([1, 0.7, 1]);
  });

  it('gives no sharpness away for a small gain', () => {
    expect(show(new Pace(), 60, (sharpness) => 34 + 6 * sharpness ** 2)).toEqual([1, 0.7, 1]);
  });

  it('has a lowest step', () => {
    expect(show(new Pace(), 60, (sharpness) => 390 * sharpness ** 2)).toEqual([1, 0.7, 0.5, 0.35]);
  });

  it('keeps the lowest step when a slow computer has a slower moment', () => {
    const pace = new Pace();
    const slow = (sharpness: number) => 390 * sharpness ** 2;
    expect(show(pace, 30, slow).at(-1)).toBe(0.35);
    // Another program takes half of the computer for three seconds.
    show(pace, 3, (sharpness) => 2 * slow(sharpness));
    expect(show(pace, 60, slow)).toEqual([0.35]);
  });

  it('ignores pauses, such as another tab in front', () => {
    const pace = new Pace();
    for (let i = 0; i < 50; i++) expect(pace.picture(5000)).toBe(false);
    expect(pace.sharpness).toBe(1);
  });

  it('notices when a computer gets slow later', () => {
    const pace = new Pace();
    show(pace, 20, () => 16.7);
    expect(show(pace, 20, (sharpness) => 40 * sharpness ** 2)).toEqual([1, 0.7]);
  });
});
