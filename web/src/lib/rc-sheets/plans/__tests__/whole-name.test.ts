import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { replaceName } from '../whole-name';

describe('a name in a text', () => {
  it('is replaced where it is a word, not inside another name', () => {
    expect(replaceName('Column C1 · N1', 'C1', () => 'C1 = C2')).toBe('Column C1 = C2 · N1');
    for (const text of ['C10', 'C1-2', 'C1.5', 'AC1', 'V-C1', 'c1', 'C1ª']) expect(replaceName(text, 'C1', () => '§'), text).toBe(text);
    expect(replaceName('Columna C · C.', 'C', (n) => (n ? 'X' : 'C, D'))).toBe('Columna C, D · X.');
    expect(replaceName('Säule Ñ (a+b)', 'a+b', () => '$&')).toBe('Säule Ñ ($&)');
    expect(replaceName('柱 C1', 'C1', () => 'C2')).toBe('柱 C2');
    expect(replaceName('柱C1立面', 'C1', () => 'C2')).toBe('柱C2立面');
    expect(replaceName('Column', '', () => 'X')).toBe('Column');
  });

  it('leaves two texts different when they differ in more than the name', () => {
    const name = fc.tuple(fc.constantFrom('C', 'V', 'B-'), fc.integer({ min: 1, max: 99 })).map(([a, n]) => `${a}${n}`);
    fc.assert(fc.property(name, name, name, (a, b, other) => {
      fc.pre(a !== b && other !== a);
      expect(replaceName(`${a} on ${other}`, a, () => '§')).toBe(`§ on ${other}`);
    }), { seed: 3134, numRuns: 300 });
  });
});
