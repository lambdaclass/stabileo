import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import { sideBarsPlaced } from '../../side-bars';
import { ts500Rules } from '..';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
const L = 6;
const demand = (h: number): BeamDemand => ({
  key: 'beam:1:0', name: 'K1', length: L, b: 0.3, h,
  start: env(0, 0), span: env(3, 150), end: env(L, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 100 }, nAtV: 0, tu: { value: 0 },
  combos: [{ combo: 'U', mStart: 0, mSpan: 150, mEnd: 0, mPos: 150, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 100, nV: 0, t: 0 }],
  env: Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 150 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 100 * Math.abs(1 - 2 * x / L) }; }),
  line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'K' },
});

describe('TS 500 web steel past 600 mm (7.3)', () => {
  it('a deeper web carries a thousandth of itself on its sides, no farther apart than 300 mm', () => {
    const r = ts500Rules.beamRow(demand(0.8), ctx, undefined, f);
    const skin = r.verifications.find((v) => v.label === 'rcSheets.ts500.v.skin')!;
    const s = sideBarsPlaced(r.adopted);
    expect(skin.ok).toBe(true);
    expect(s.area).toBeGreaterThanOrEqual(0.001 * 0.3 * 0.72 * 1e4 - 1e-6);
    expect(s.dia).toBeGreaterThanOrEqual(10);
    expect((0.8 - 2 * 0.025) / (s.perSide + 1)).toBeLessThanOrEqual(0.3);
    expect(r.status).not.toBe('fail');

    const { torsionLong: _, ...bare } = r.proposed;
    expect(ts500Rules.beamRow(demand(0.8), ctx, bare, f).verifications.find((v) => v.label === 'rcSheets.ts500.v.skin')!.ok).toBe(false);
  });

  it('a web of 600 mm or less asks no skin steel', () => {
    const r = ts500Rules.beamRow(demand(0.6), ctx, undefined, f);
    expect(r.verifications.some((v) => v.label === 'rcSheets.ts500.v.skin')).toBe(false);
  });
});
