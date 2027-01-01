/**
 * What a line costs: how many times it reads one of its spans whole, every combination at every
 * section, and how many section strengths it asks of the code. A building's time follows them.
 */
import { describe, it, expect } from 'vitest';
import { beamLine, CIRSOC_LINE } from '../beam-line';
import { bctx, fmt, pulled } from './fixtures/pulled-line';

describe('a line some combinations pull reads its spans whole', () => {
  it.each([
    { spans: 3, sag: 120, hog: 60, n: -450, tu: 8, most: 42 },
    { spans: 2, sag: 120, hog: 60, n: -300, tu: 0, most: 24 },
    { spans: 3, sag: 90, hog: 30, n: -300, tu: 16, most: 28 },
  ])('no more than $most times in $spans spans: M $sag/$hog, N $n, T $tu', ({ spans, sag, hog, n, tu, most }) => {
    const rows = pulled(spans, 5, 0.4, 0.125, [{ sag, hog, n: 40 }, { sag: 0.6 * sag, hog: 0.6 * hog, n }, { sag: 0.5 * sag, hog: 0.66 * hog, n: n / 2 }], tu);
    let whole = 0;
    const counted: typeof CIRSOC_LINE = { ...CIRSOC_LINE, spanRow: (d, ...rest) => { if (d.combos.length === 3) whole++; return CIRSOC_LINE.spanRow!(d, ...rest); } };
    const line = beamLine(rows, bctx as never, undefined, fmt, counted);
    expect(line.proposed).toEqual(beamLine(rows, bctx as never, undefined, fmt).proposed);
    expect(whole).toBeGreaterThan(spans);
    expect(whole).toBeLessThanOrEqual(most);
  });

  it('and asks for each section strength once', () => {
    const rows = pulled(3, 5, 0.4, 0.125, [{ sag: 120, hog: 60, n: 40 }, { sag: 72, hog: 36, n: -450 }, { sag: 60, hog: 40, n: -225 }], 8);
    const asked: string[] = [];
    const counted: typeof CIRSOC_LINE = { ...CIRSOC_LINE, moments: (c, qs) => { asked.push(...qs.map(({ demand, ...q }) => `${rows.findIndex((r) => r.demand === demand)}|${JSON.stringify(q)}`)); return CIRSOC_LINE.moments(c, qs); } };
    const line = beamLine(rows, bctx as never, undefined, fmt, counted);
    expect(line.proposed).toEqual(beamLine(rows, bctx as never, undefined, fmt).proposed);
    expect(asked.length).toBeGreaterThan(50);
    expect(asked.length - new Set(asked).size).toBe(0);
  });
});
