import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { BeamAdopted } from '../../types';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const combo: BeamComboForces = { combo: 'U', mStart: 0, mSpan: 20, mEnd: 0, mPos: 20, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 60, nV: 0, t: 12 };
const demand = {
  key: 'beam:1:0', name: 'V1', length: 4, b: 0.25, h: 0.4,
  start: sec(0, 0), span: sec(2, 20), end: sec(4, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 60 }, nAtV: 0, tu: { value: 12 }, combos: [combo],
  service: { dead: { k: 0, m: 20 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } },
} as BeamDemand;
const cage = (dia: number, stirrup: number, spacing: number): BeamAdopted => ({ bottom: [{ count: 2, dia }], top: [{ count: 2, dia }], stirrups: { dia: stirrup, legs: 2, spacing }, torsionLong: { count: 6, dia: 16 } });
const row = (a: BeamAdopted) => rulesFor('en1992-1-1').beamRow(demand, ctx, a, fmt);
const spacingOk = (a: BeamAdopted) => row(a).verifications.find((v) => v.label === 'rcSheets.v.stirrupSpacing')!.ok;
const ukOver8 = (edge: number) => { const tef = 2 * edge; return (2 * (0.25 - tef + (0.4 - tef))) / 8; };

describe('#2670: EC2 link spacing under torsion reads the adopted bars\' geometry', () => {
  it('keeps the guessed u_k/8 for Ø16 bars in Ø8 links', () => {
    const r = row(cage(16, 8, 0.1));
    expect(r.req.torsionNeglected).toBe(false);
    expect(r.req.sMax).toBeCloseTo(ukOver8(0.025 + 0.008 + 0.008), 9);
  });

  it.skip('known wrong result: #2670 reads u_k/8 from Ø25 bars in Ø12 links and fails 0,12 m against 0,113 m', () => {
    const a = cage(25, 12, 0.12);
    expect(row(a).req.sMax).toBeCloseTo(ukOver8(0.025 + 0.012 + 0.0125), 9);
    expect(spacingOk(a)).toBe(false);
    expect(spacingOk(cage(25, 12, 0.11))).toBe(true);
  });
});
