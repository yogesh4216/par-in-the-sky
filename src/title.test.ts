import { describe, expect, it } from 'vitest';
import { gameTitle } from './title';

describe('game title', () => {
  it('uses the project title', () => {
    expect(gameTitle).toBe('Par in the Sky');
  });
});