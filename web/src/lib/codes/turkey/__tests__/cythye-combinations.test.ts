import { describe, expect, it } from 'vitest';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { cythyeStrength } from '../cythye-combinations';

const NONE = { L: false, Lr: false, S: false, R: false, W: false, E: false, F: false, H: false };
const labels = (present: Partial<CombinationInputs['present']>) => cythyeStrength({ present: { ...NONE, ...present } }).map((c) => c.label);

describe('ÇYTHYE 2018 5.3.1, (1) to (7)', () => {
  it('D and L', () => expect(labels({ L: true })).toEqual(['1.4 D', '1.2 D + 1.6 L']));

  it('every action: Qr, S or R one at a time', () => {
    expect(labels({ L: true, Lr: true, S: true, W: true, E: true })).toEqual([
      '1.4 D',
      '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 Lr', '1.2 D + 1.6 Lr + 1.0 L', '1.2 D + 1.6 Lr + 0.8 W', '1.2 D + 1.6 W + 1.0 L + 0.5 Lr',
      '1.2 D + 1.6 L + 0.5 S', '1.2 D + 1.6 S', '1.2 D + 1.6 S + 1.0 L', '1.2 D + 1.6 S + 0.8 W', '1.2 D + 1.6 W + 1.0 L + 0.5 S',
      '0.9 D + 1.6 W', '1.2 D + 1.0 E + 1.0 L + 0.2 S', '0.9 D + 1.0 E',
    ]);
  });

  it('T joins every one at 1.0 (note c)', () => expect(labels({ T: true, W: true })).toEqual(['1.4 D + 1.0 T', '1.2 D + 1.0 T', '1.2 D + 1.6 W + 1.0 T', '0.9 D + 1.6 W + 1.0 T']));

  it('does not combine earth pressure or a fluid', () => {
    expect(() => labels({ H: true })).toThrow();
    expect(() => labels({ F: true })).toThrow();
  });
});
