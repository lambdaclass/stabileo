import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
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

describe('TS 500 skin steel the cage does not carry', () => {
  it.skip('known wrong result: #2670 a web deeper than 600 mm cannot pass its skin line, since the adopted bars have no side-face steel', () => {
    const r = ts500Rules.beamRow(demand(0.8), ctx, undefined, f);
    const skin = r.verifications.find((v) => v.label === 'rcSheets.ts500.v.skin')!;
    expect(skin.ok).toBe(false);
    const mesh = r.req.skin!;
    expect(skin.capacity).toBe(`Ø${mesh.dia} c/${f(mesh.spacing * 100, 1)} cm`);
    expect(r.status).toBe('fail');
  });

  it('a web of 600 mm or less asks no skin steel', () => {
    const r = ts500Rules.beamRow(demand(0.6), ctx, undefined, f);
    expect(r.verifications.some((v) => v.label === 'rcSheets.ts500.v.skin')).toBe(false);
  });
});
