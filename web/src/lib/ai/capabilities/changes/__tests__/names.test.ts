import { describe, expect, it } from 'vitest';
import { asWritten, fold, rowsNamed } from '../snap';
import { idsNamed } from '../select';
import { wordsOf } from '../../../providers/types';

const rows = (names: string[]) => names.map((name, k) => ({ id: k + 1, name }));
const named = (names: string[], asked: string) => rowsNamed(rows(names), asked, (r) => r.name).map((r) => r.id);

describe('a name the model was shown without its marks', () => {
  it('"Case #1" is shown as "Case 1": both read alike once folded, and not as they are written', () => {
    expect(fold('Case #1')).toBe(fold('Case 1'));
    expect(asWritten('Case #1')).not.toBe(asWritten('Case 1'));
    expect(asWritten('  viento   x+ ')).toBe('VIENTO X+');
  });

  it('with one row, either way of writing it finds it', () => {
    expect(named(['Case #1', 'Wind'], 'Case 1')).toEqual([1]);
    expect(named(['Case #1', 'Wind'], 'case #1')).toEqual([1]);
    expect(named(['Wind [X+]'], 'wind x+')).toEqual([1]);
  });

  it('with a row written each way, the one written as asked is the one meant', () => {
    expect(named(['Case #1', 'Case 1'], 'Case 1')).toEqual([2]);
    expect(named(['Case #1', 'Case 1'], 'Case #1')).toEqual([1]);
    expect(named(['Wind [X+]', 'Wind X+'], 'WIND X+')).toEqual([2]);
  });

  it('every row written so is taken, as a model may hold a profile twice', () => {
    expect(named(['IPE 300', 'ipe 300', 'IPE #300'], 'IPE 300')).toEqual([1, 2]);
  });

  it('a name nobody has finds nothing', () => {
    expect(named(['Case #1'], 'Case 2')).toEqual([]);
  });

  it('the ids a name stands for follow the same rule', () => {
    const table = [[1, { name: 'Case #1' }], [2, { name: 'Case 1' }]] as const;
    expect([...idsNamed(table, 'Case 1')]).toEqual([2]);
    expect([...idsNamed(table, 'Case #1')]).toEqual([1]);
    expect([...idsNamed(table.slice(0, 1), 'Case 1')]).toEqual([1]);
    expect([...idsNamed(table, 2)]).toEqual([2]);
  });
});

describe('the words of a failure that is not an Error', () => {
  it('are its message, or the message of the error it wraps', () => {
    expect(wordsOf('cut')).toBe('cut');
    expect(wordsOf({ message: 'overloaded' })).toBe('overloaded');
    expect(wordsOf({ error: { error: { message: 'deep' } } })).toBe('deep');
    expect(wordsOf(null)).toBeUndefined();
  });

  it('a chain that turns on itself ends without words', () => {
    const self: { error?: unknown } = {};
    self.error = self;
    expect(wordsOf(self)).toBeUndefined();
  });
});
