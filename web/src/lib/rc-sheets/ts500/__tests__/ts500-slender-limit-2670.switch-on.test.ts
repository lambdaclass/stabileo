import { describe, it, expect } from 'vitest';
import type { ColumnDemand } from '../../column-row';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, tieDia: 8, diameters: [12, 14, 16, 20, 25] };

const column = (lambda: number): ColumnDemand => ({
  key: 'column:1:0', name: 'C1', b: 0.4, h: 0.4, length: lambda * 0.12 + 0.4, lu: lambda * 0.12, psiTop: 20, psiBot: 20,
  cases: [{ combo: 'U', pu: 600, mxTop: 40, mxBot: -40, myTop: 10, myBot: -10, vx: 10, vy: 10 }],
});

const run = (lambda: number) => rulesFor('ts500-2000').columnRow(column(lambda), ctx, undefined, f);
const magnified = (lambda: number) => run(lambda).steps.flatMap((g) => g.steps).some((s) => s.label === 'rcSheets.s.magnifier');

describe('#2670 TS 500 non-sway exemption: ℓk/i ≤ 34 − 12·M1/M2 ≤ 40 (7.17)', () => {
  it('stops at 40 where 34 − 12·M1/M2 gives 46: 39 is short, 43 and 47 are magnified', () => {
    expect(magnified(39)).toBe(false);
    expect(magnified(43)).toBe(true);
    expect(magnified(47)).toBe(true);
  });

  it('none of them is left to be confirmed: the row passes or fails on its own checks', () => {
    for (const lambda of [39, 43, 47]) expect(run(lambda).verifications.every((v) => v.ok), String(lambda)).toBe(true);
  });
});
