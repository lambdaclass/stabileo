import { describe, it, expect } from 'vitest';
import { displayedEnvelopeRange } from '../draw-diagrams';

describe('known wrong result: #1927 — envelope probe range in display sign', () => {
  it('reads an engine moment range as sagging positive and leaves shear and axial as they are', () => {
    expect(displayedEnvelopeRange('moment', [-12, 3])).toEqual([-3, 12]);
    expect(displayedEnvelopeRange('moment', [2, 5])).toEqual([-5, -2]);
    expect(displayedEnvelopeRange('shear', [-12, 3])).toEqual([-12, 3]);
    expect(displayedEnvelopeRange('axial', [-12, 3])).toEqual([-12, 3]);
  });
});
