import { describe, expect, it } from 'vitest';
import { modelFeatures } from '../model-features';

const told = (typology: string, o: { sheet?: string; seismic?: string }) => modelFeatures({
  groups: [[1, { name: 'W1', kind: 'physical', data: { kind: 'wall', typology }, members: { quads: [1] } }]],
  ...(o.sheet ? { designData: { specialElements: { masonrySheet: { code: o.sheet } } } } : {}),
  ...(o.seismic ? { regulations: { roles: { seismic: { adapterId: o.seismic, state: 'applied' } } } } : {}),
} as never).has('masonryWallsByTmsOrEc6');

describe('the notice of the masonry walls in tension', () => {
  it('is for the walls checked by TMS 402 or EN 1996-1-1, stated or by the seismic code', () => {
    expect(told('masonry', { sheet: 'tms402' })).toBe(true);
    expect(told('masonry', { sheet: 'ec6' })).toBe(true);
    expect(told('masonry', { seismic: 'asce7-22-seismic' })).toBe(true);
    expect(told('masonry', { seismic: 'en1998-1' })).toBe(true);
  });

  it('is not for another code, nor for a concrete wall', () => {
    expect(told('masonry', {})).toBe(false);
    expect(told('masonry', { sheet: 'e070', seismic: 'asce7-22-seismic' })).toBe(false);
    expect(told('masonry', { sheet: 'inpres-cirsoc-103-iii' })).toBe(false);
    expect(told('masonry', { seismic: 'e030-seismic' })).toBe(false);
    expect(told('solid', { sheet: 'tms402' })).toBe(false);
  });
});
