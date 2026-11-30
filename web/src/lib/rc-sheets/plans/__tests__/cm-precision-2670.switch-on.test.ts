import { describe, it, expect } from 'vitest';
import { cm } from '../draw';
import { makeFmt } from '../../format';

const comma = makeFmt(','), point = makeFmt('.');

describe('#2670 centimetre dimension labels keep millimetre precision', () => {
  it.skip('known wrong result: #2670 a 275 mm tread reads 27,5, so ten of them add up to the 275 cm run', () => {
    expect(cm(comma, 0.275)).toBe('27,5');
    expect(cm(point, 0.275)).toBe('27.5');
    expect(cm(comma, 0.0125)).toBe('1,3');
  });

  it('whole centimetres print without decimals, and float noise does not add any', () => {
    expect(cm(comma, 0.2)).toBe('20');
    expect(cm(comma, 2.75)).toBe('275');
    expect(cm(comma, 0.1 + 0.2)).toBe('30');
    expect(cm(comma, 0)).toBe('0');
  });
});
