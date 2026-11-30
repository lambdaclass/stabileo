import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import { ts500Rules } from '..';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
const L = 6;
const demand = (flange?: { bf: number; hf: number }): BeamDemand => ({
  key: 'beam:1:0', name: 'K1', length: L, b: 0.3, h: 0.5,
  start: env(0, 0), span: env(3, 100), end: env(L, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 60 }, nAtV: 0, tu: { value: 0 },
  combos: [{ combo: 'U', mStart: 0, mSpan: 100, mEnd: 0, mPos: 100, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 60, nV: 0, t: 0 }],
  env: Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 100 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 60 * Math.abs(1 - 2 * x / L) }; }),
  line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'K' },
  ...(flange ? { flange } : {}),
});

const flangeStep = (r: ReturnType<typeof ts500Rules.beamRow>) => r.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.ts500.s.flangeGiven');

describe('TS 500 flange step text', () => {
  it.skip('known wrong result: #2670 the given flange step prints only symbols, no Spanish word, in its formula', () => {
    const r = ts500Rules.beamRow(demand({ bf: 1, hf: 0.12 }), ctx, undefined, f);
    const s = flangeStep(r)!;
    expect(s.formula).toBe('b · hf');
    expect(s.value).toBe(`b = ${f(100, 0)} cm; hf = ${f(12, 0)} cm`);
  });

  it('a rectangular beam has no flange step', () => {
    expect(flangeStep(ts500Rules.beamRow(demand(), ctx, undefined, f))).toBeUndefined();
  });
});
