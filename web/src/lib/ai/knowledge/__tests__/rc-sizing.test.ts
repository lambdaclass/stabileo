import { describe, expect, it } from 'vitest';
import { beamLineSizes, beamSpanDepth, beamWidth, harmonizeSlabs, slabPanelThickness, type SlabPanel } from '../rc-sizing';

describe('a beam span by its ends', () => {
  it('takes the economic ratio or the deflection minimum of its support, in 5 cm steps', () => {
    expect(beamSpanDepth(6, 0)).toBe(0.6);
    expect(beamSpanDepth(6, 2)).toBe(0.5);
    expect(beamSpanDepth(6, 1)).toBe(0.5);
    expect(beamSpanDepth(2.4, 'cantilever')).toBe(0.3);
    expect(beamSpanDepth(3.2, 'cantilever')).toBe(0.4);
    expect(beamSpanDepth(7, 2, { partitions: true }), 'under partitions span/14 governs past the economic span/12').toBe(0.6);
  });

  it('is as wide as a third of its depth, wider where it takes earthquake', () => {
    expect(beamWidth(0.6, 6)).toBe(0.2);
    expect(beamWidth(0.6, 7, { seismic: true })).toBe(0.3);
  });
});

describe('a beam line, as it is built', () => {
  it('keeps one depth over spans of like length, the deepest any needs', () => {
    const s = beamLineSizes([{ spanM: 5, ends: 1 }, { spanM: 5.6, ends: 2 }, { spanM: 4.8, ends: 1 }]);
    expect(s.depths).toEqual([0.5, 0.5, 0.5]);
    expect(new Set(s.depths).size).toBe(1);
  });

  it('drops the depth along a long run worth it, once, and not for a short span on its own', () => {
    const long = beamLineSizes([{ spanM: 8, ends: 1 }, { spanM: 4, ends: 2 }, { spanM: 4, ends: 2 }, { spanM: 4.5, ends: 1 }]);
    expect(long.depths).toEqual([0.7, 0.4, 0.4, 0.4]);
    const short = beamLineSizes([{ spanM: 8, ends: 1 }, { spanM: 3, ends: 2 }, { spanM: 8, ends: 1 }]);
    expect(short.depths, 'a 3 m span between two 8 m ones keeps their depth').toEqual([0.7, 0.7, 0.7]);
    expect(long.width).toBe(0.25);
  });

  it('breaks no more than twice however many runs could drop', () => {
    const spans = [8, 4, 4.5, 8, 4, 4.5, 8, 4, 4.5, 8].map((spanM, i) => ({ spanM, ends: (i === 0 || i === 9 ? 1 : 2) as 1 | 2 }));
    const s = beamLineSizes(spans);
    const runs = s.depths.filter((d, i) => i > 0 && d !== s.depths[i - 1]).length;
    expect(runs).toBeLessThanOrEqual(4);
    expect(s.depths.filter((d) => d < 0.7).length).toBe(4);
  });
});

const sides = (on: string, cont = ''): Pick<SlabPanel, 'supported' | 'continuous'> => ({
  supported: { x0: on.includes('x0'), x1: on.includes('x1'), y0: on.includes('y0'), y1: on.includes('y1') },
  continuous: { x0: cont.includes('x0'), x1: cont.includes('x1'), y0: cont.includes('y0'), y1: cont.includes('y1') },
});

describe('a slab panel', () => {
  it('spans one way across the short span when the long side passes twice the short on four sides', () => {
    expect(slabPanelThickness({ xM: 3, yM: 7, ...sides('x0x1y0y1', 'x0x1') })).toMatchObject({ thicknessM: 0.11, oneWay: true, bearing: { kind: 'oneWay', along: 'x', spanM: 3, ends: 2 } });
    expect(slabPanelThickness({ xM: 3, yM: 7, ...sides('x0x1y0y1', 'x0') }).thicknessM).toBe(0.13);
    expect(slabPanelThickness({ xM: 7, yM: 3, ...sides('x0x1y0y1', 'y1') }).bearing).toEqual({ kind: 'oneWay', along: 'y', spanM: 3, ends: 1 });
  });

  it('a 3 × 6 panel spans 3 m resting on its long sides and 6 m resting on its short ones', () => {
    // x is the 3 m side: the long sides are x0 and x1 (6 m each), the short ones y0 and y1.
    const onLong = slabPanelThickness({ xM: 3, yM: 6, ...sides('x0x1') });
    const onShort = slabPanelThickness({ xM: 3, yM: 6, ...sides('y0y1') });
    expect(onLong).toMatchObject({ bearing: { kind: 'oneWay', along: 'x', spanM: 3, ends: 0 }, thicknessM: 0.15 });
    expect(onShort).toMatchObject({ bearing: { kind: 'oneWay', along: 'y', spanM: 6, ends: 0 }, thicknessM: 0.3 });
  });

  it('on three sides spans between the opposite pair, continuous where that pair is', () => {
    expect(slabPanelThickness({ xM: 3, yM: 6, ...sides('x0x1y0', 'x0') }).bearing).toEqual({ kind: 'oneWay', along: 'x', spanM: 3, ends: 1 });
    expect(slabPanelThickness({ xM: 3, yM: 6, ...sides('y0y1x1', 'y0y1') }).bearing).toEqual({ kind: 'oneWay', along: 'y', spanM: 6, ends: 2 });
  });

  it('is a cantilever from its one supported side only where a back span holds it, over the span that leaves the support, in either direction', () => {
    expect(slabPanelThickness({ xM: 1.5, yM: 4, ...sides('x0', 'x0') })).toMatchObject({ thicknessM: 0.15, bearing: { kind: 'cantilever', along: 'x', spanM: 1.5 } });
    expect(slabPanelThickness({ xM: 4, yM: 1.2, ...sides('y1', 'y1') })).toMatchObject({ thicknessM: 0.12, bearing: { kind: 'cantilever', along: 'y', spanM: 1.2 } });
    expect(slabPanelThickness({ xM: 4, yM: 1.5, ...sides('x0', 'x0') }).bearing, 'the 4 m that leaves the x0 support, not the short side').toEqual({ kind: 'cantilever', along: 'x', spanM: 4 });
    expect(slabPanelThickness({ xM: 1.5, yM: 4, ...sides('x0') })).toEqual({ thicknessM: null, oneWay: null, bearing: { kind: 'ambiguous' } });
  });

  it('resting on no side, or on two adjacent sides, is not sized: it is said so', () => {
    expect(slabPanelThickness({ xM: 4, yM: 5, ...sides('') }).bearing).toEqual({ kind: 'unsupported' });
    expect(slabPanelThickness({ xM: 4, yM: 5, ...sides('x0y0', 'x0y0') }).bearing).toEqual({ kind: 'ambiguous' });
  });

  it('two-way on four sides, the code\'s formula under αfm = 2, at least 12 cm (CIRSOC 201-25 Table 8.3.1.2 at αfm = 2)', () => {
    const p = { xM: 5, yM: 6, ...sides('x0x1y0y1', 'x0x1y0y1') };
    expect(slabPanelThickness(p)).toMatchObject({ thicknessM: 0.15, oneWay: false, bearing: { kind: 'twoWay', shortM: 5, longM: 6 } });
    expect(slabPanelThickness({ ...p, xM: 3, yM: 3.5 }).thicknessM).toBe(0.12);
    expect(slabPanelThickness({ ...p, xM: 3, yM: 3.5 }, { code: 'cirsoc-201-2005' }).thicknessM).toBe(0.12);
    expect(slabPanelThickness({ ...p, xM: 3, yM: 6 }).bearing.kind, 'exactly twice: still two-way').toBe('twoWay');
  });

  it('raises the thinner of two continuous panels to within 2 cm, panel after panel, whatever the order the pairs come in', () => {
    expect(harmonizeSlabs([0.18, 0.12, 0.1], [[0, 1], [1, 2]])).toEqual([0.18, 0.16, 0.14]);
    expect(harmonizeSlabs([0.18, 0.12, 0.1], [[1, 2], [0, 1]])).toEqual([0.18, 0.16, 0.14]);
    expect(harmonizeSlabs([0.1, 0.12, 0.18], [[2, 1], [1, 0]])).toEqual([0.14, 0.16, 0.18]);
    expect(harmonizeSlabs([0.18, 0.12], [])).toEqual([0.18, 0.12]);
  });
});
