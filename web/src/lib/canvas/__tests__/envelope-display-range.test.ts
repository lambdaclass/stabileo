import { describe, it, expect } from 'vitest';
import * as diagrams from '../draw-diagrams';

describe('known wrong result: #1927 — envelope probe range in display sign', () => {
  it.fails('reads an engine moment range as sagging positive and leaves shear and axial as they are', () => {
    const display = (diagrams as unknown as { displayedEnvelopeRange?: (kind: diagrams.DiagramKind, bounds: [number, number]) => [number, number] }).displayedEnvelopeRange;
    expect(display).toBeTypeOf('function');
    expect(display!('moment', [-12, 3])).toEqual([-3, 12]);
    expect(display!('moment', [2, 5])).toEqual([-5, -2]);
    expect(display!('shear', [-12, 3])).toEqual([-12, 3]);
    expect(display!('axial', [-12, 3])).toEqual([-12, 3]);
  });
});
