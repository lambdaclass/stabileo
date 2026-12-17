import { describe, expect, it } from 'vitest';
import { beamLineSizes, beamSpanDepth, beamWidth, harmonizeSlabs, slabPanelThickness } from '../rc-sizing';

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

describe('a slab panel', () => {
  it('spans one way when the long side passes twice the short or it rests on fewer than four sides', () => {
    expect(slabPanelThickness({ shortM: 3, longM: 7, supported: 4, continuousLong: 2, continuousShort: 0 })).toEqual({ thicknessM: 0.11, oneWay: true });
    expect(slabPanelThickness({ shortM: 3, longM: 4, supported: 2, continuousLong: 0, continuousShort: 0 })).toEqual({ thicknessM: 0.15, oneWay: true });
    expect(slabPanelThickness({ shortM: 3, longM: 7, supported: 4, continuousLong: 1, continuousShort: 0 }).thicknessM).toBe(0.13);
    expect(slabPanelThickness({ shortM: 1.5, longM: 4, supported: 1, continuousLong: 0, continuousShort: 0 }), 'a cantilever, span/10').toEqual({ thicknessM: 0.15, oneWay: true });
  });

  it('two-way, takes the code\'s formula with stiff beams, at least 12 cm', () => {
    const p = { shortM: 5, longM: 6, supported: 4, continuousLong: 2, continuousShort: 2 } as const;
    expect(slabPanelThickness(p)).toEqual({ thicknessM: 0.15, oneWay: false });
    expect(slabPanelThickness({ ...p, shortM: 3, longM: 3.5 }).thicknessM, 'at least 12 cm: the 125 mm of ACI 318-19 waits for the Argentine edition').toBe(0.12);
    expect(slabPanelThickness({ ...p, shortM: 3, longM: 3.5 }, { code: 'cirsoc-201-2005' }).thicknessM).toBe(0.12);
  });

  it('raises the thinner of two continuous panels to within 2 cm, panel after panel', () => {
    expect(harmonizeSlabs([0.18, 0.12, 0.1], [[0, 1], [1, 2]])).toEqual([0.18, 0.16, 0.14]);
    expect(harmonizeSlabs([0.18, 0.12], [])).toEqual([0.18, 0.12]);
  });
});
