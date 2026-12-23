import { describe, expect, it } from 'vitest';
import { secondsLeft } from '../progress';

describe('the time an analysis has left', () => {
  it('follows the pace so far', () => {
    expect(secondsLeft(0.25, 10)).toBeCloseTo(30, 9);
    expect(secondsLeft(0.5, 8)).toBeCloseTo(8, 9);
  });

  it('is not told before enough is behind, nor when the share is not known', () => {
    expect(secondsLeft(0.01, 10)).toBeNull();
    expect(secondsLeft(0.5, 0.4)).toBeNull();
    expect(secondsLeft(null, 30)).toBeNull();
    expect(secondsLeft(1, 30)).toBeNull();
  });
});
