/**
 * Beam lines that some combinations pull along their axis: the bars of the line carry every
 * combination in each span, and the span bars that reach an end column anchor in it.
 */
import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand } from '../beam-row';
import { beamLine } from '../beam-line';
import { bctx, fmt, pulled } from './fixtures/pulled-line';
import thinEnds from './fixtures/line-thin-end-columns.json';

const cases = [1, 2, 3].flatMap((spans) => [0.15, 0.25].flatMap((half) => [[40, 60], [80, 100], [90, 30]].flatMap(([sag, hog]) => [-60, -160, -300].flatMap((n) => [0, 8].map((tu) => ({ spans, half, sag: sag!, hog: hog!, n, tu }))))));

describe('a line some combinations pull', () => {
  it.each(cases)('carries every combination: $spans spans, columns of $half m each side, M $sag/$hog, N $n, T $tu', ({ spans, half, sag, hog, n, tu }) => {
    const rows = pulled(spans, 5, 0.5, half, [{ sag, hog, n: 40 }, { sag: 0.6 * sag, hog: 0.6 * hog, n }, { sag: 0.5 * sag, hog: 0.66 * hog, n: n / 2 }], tu);
    const line = beamLine(rows, bctx as never, undefined, fmt);
    expect(rows.flatMap((r, k) => beamRow(r.demand, bctx as never, line.spanAdopted[k]!, fmt).combos.rows.filter((x) => !x.ok).map((x) => `${r.name} ${x.combo}`))).toEqual([]);
    expect(line.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
  });

  it('keeps the span bars that run into a thin end column in a diameter that anchors there', () => {
    const rows = (thinEnds.demands as unknown as BeamDemand[]).map((d) => beamRow(d, thinEnds.c as never, undefined, fmt));
    const line = beamLine(rows, thinEnds.c as never, undefined, fmt);
    expect(line.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
  });
});
