import { describe, expect, it } from 'vitest';
import { LOAD_EPS, planarNodalPartsOnceMisread } from '../plane-projection';

describe('the parts of a planar nodal load that a 2D solve off XY once misread', () => {
  it('none in XY', () => {
    expect(planarNodalPartsOnceMisread('xy', { fx: 7, fz: -5, my: 4 })).toEqual([]);
  });

  it('in XZ the vertical force and the moment: they were left out', () => {
    expect(planarNodalPartsOnceMisread('xz', { fx: 7, fz: -5, my: 4 })).toEqual(['fz', 'my']);
    expect(planarNodalPartsOnceMisread('xz', { fx: 7, fz: 0, my: 0 })).toEqual([]);
  });

  it('in YZ every part: the force across and the moment were left out, and the vertical force acted across', () => {
    expect(planarNodalPartsOnceMisread('yz', { fx: 7, fz: -5, my: 4 })).toEqual(['fx', 'fz', 'my']);
    expect(planarNodalPartsOnceMisread('yz', { fx: 0, fz: -5, my: 0 })).toEqual(['fz']);
  });

  it('a part that is missing or is nothing but rounding is no part', () => {
    expect(planarNodalPartsOnceMisread('yz', {})).toEqual([]);
    expect(planarNodalPartsOnceMisread('xz', { fz: LOAD_EPS / 2, my: -LOAD_EPS / 2 })).toEqual([]);
    expect(planarNodalPartsOnceMisread('xz', { fz: 2 * LOAD_EPS })).toEqual(['fz']);
  });
});
