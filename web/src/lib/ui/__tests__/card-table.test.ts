import { describe, expect, it } from 'vitest';
import { readCells } from '../card-table';

const heads = [{ text: 'Name', span: 1 }, { text: ' Level ', span: 1 }, { text: 'Bars', span: 2 }, { text: 'State', span: 1 }];
const cell = (text: string, span = 1, control = false) => ({ text, span, control });

describe('a row read as a card', () => {
  it('names every cell by its column, the spans of heads and cells counted', () => {
    expect(readCells(heads, ['V1', 'N1', '2 Ø12', '3 Ø16', 'OK'].map((t) => cell(t))).map((c) => c.label)).toEqual(['Name', 'Level', 'Bars', 'Bars', 'State']);
    expect(readCells(heads, [cell('V1'), cell('N1'), cell('2 Ø12', 2), cell('OK')]).map((c) => c.label)).toEqual(['Name', 'Level', 'Bars', 'State']);
    expect(readCells(heads, [cell('a', 5), cell('b')])[1]!.label).toBe('');
  });

  it('leaves out what says nothing, never a zero nor something to press', () => {
    expect(readCells(heads, [cell(''), cell(' — '), cell('0'), cell('0,00'), cell('', 1, true)]).map((c) => c.empty)).toEqual([true, true, false, false, false]);
  });
});
