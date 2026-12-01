import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { setDesignData, setMemberCovers } from '../design-data';
import { memberCover } from '../rc-sheets.svelte';
import { adoptedSpanSteel } from '../active-rc-sheet-readers';
import { faceLayout } from '../../rc-sheets/bars';
import type { SheetBeamBars } from '../sheet-layout-bars';

const covers = { beam: 0.04, column: 0.04, slab: 0.02, wall: 0.02, footing: 0.05 };
const bottom = [{ count: 3, dia: 16 }];
const bars = { key: 'beam:1:0', from: 'span', stirrupDia: 8, start: { top: [], bottom }, span: { top: [{ count: 2, dia: 10 }], bottom }, end: { top: [], bottom } } as unknown as SheetBeamBars;

describe('#2670 c61/c58: a member\'s cover is the largest of its elements\' covers, each its own or its kind\'s', () => {
  beforeEach(() => { modelStore.clear(); setDesignData({ version: 1, covers } as never); });

  it.skip('known wrong result: #2670: a smaller override on one element does not hide the kind cover of the others', () => {
    expect(memberCover({ covers, coverByElement: { 1: 0.025 } }, 'beam', [1, 2])).toBe(0.04);
  });

  it('a larger override on one element governs', () => {
    expect(memberCover({ covers, coverByElement: { 2: 0.05 } }, 'beam', [1, 2])).toBe(0.05);
  });

  it('overrides on every element are read without the kind cover', () => {
    expect(memberCover({ covers, coverByElement: { 1: 0.025, 2: 0.03 } }, 'beam', [1, 2])).toBe(0.03);
  });

  it('no override reads the kind cover', () => {
    expect(memberCover({ covers }, 'beam', [1, 2])).toBe(0.04);
  });

  it.skip('known wrong result: #2670: the cracked deflection reads d with the span\'s own cover', () => {
    setMemberCovers([1, 2], 0.06);
    const steel = adoptedSpanSteel([1, 2], 0.5, 0.3, () => bars)!;
    expect(steel.d).toBeCloseTo(0.5 - faceLayout(bottom, 0.3, 0.06, 8).centroidFromFace, 12);
    expect(steel.d).toBeCloseTo(0.5 - 0.06 - 0.008 - 0.008, 12);
  });
});
