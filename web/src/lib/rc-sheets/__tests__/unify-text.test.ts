import { describe, expect, it } from 'vitest';
import type { ColumnAdopted } from '../types';
import type { UnifyItem, UnifyType } from '../unify';
import { sharedTypes, typeParts } from '../unify-text';
import { makeFmt } from '../format';

const bars = (corner: number): ColumnAdopted => ({ corner, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 6, tieSpacing: 0.175 }) as ColumnAdopted;
const type = (level: string | undefined, names: string[], corner = 16, set = `column|${level}`): UnifyType => ({
  family: 'column', set, ...(level === undefined ? {} : { level }), adopted: bars(corner),
  items: names.map((name) => ({ key: `${level}/${name}`, name, family: 'column', set, own: bars(corner), cost: () => 0 }) as unknown as UnifyItem),
});

describe('the shared arrangements as listed', () => {
  it('names once the same members with the same bars, with every storey, in order', () => {
    const got = sharedTypes([type('N1', ['C10', 'C2', 'C1']), type('N2', ['C1', 'C2', 'C10'])]);
    expect(got).toHaveLength(1);
    expect(got[0]!.names).toEqual(['C1', 'C2', 'C10']);
    expect(got[0]!.levels).toEqual(['N1', 'N2']);
  });

  it('keeps apart other bars, other members and sets with no storey, and leaves out a member alone', () => {
    const got = sharedTypes([
      type('N1', ['C1', 'C2']), type('N2', ['C1', 'C2'], 20), type('N3', ['C1', 'C3']), type('N4', ['C9']),
      type(undefined, ['B1', 'B2'], 16, 'a'), type(undefined, ['B1', 'B2'], 16, 'b'),
    ]);
    expect(got.map((x) => [x.names.join(), x.levels.join()])).toEqual([['C1,C2', 'N1'], ['C1,C2', 'N2'], ['C1,C3', 'N3'], ['B1,B2', ''], ['B1,B2', '']]);
  });

  it('writes the tie spacing with the decimal mark asked for', () => {
    const text = (d: ',' | '.') => typeParts({ family: 'column', adopted: bars(16) }, makeFmt(d))[1]!.text;
    expect(text(',')).toBe('Ø6 c/17,5');
    expect(text('.')).toBe('Ø6 c/17.5');
  });
});
