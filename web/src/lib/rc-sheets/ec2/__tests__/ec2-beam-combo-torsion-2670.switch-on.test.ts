import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { BeamAdopted } from '../../types';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const combo = (t: number): BeamComboForces => ({ combo: 'U', mStart: 0, mSpan: 40, mEnd: 0, mPos: 40, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 100, nV: 0, t });
const demand = (t: number): BeamDemand => ({
  key: 'beam:1:0', name: 'V1', length: 5, b: 0.3, h: 0.6,
  start: sec(0, 0), span: sec(2.5, 40), end: sec(5, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 100 }, nAtV: 0, tu: { value: t }, combos: [combo(t)],
  service: { dead: { k: 0, m: 40 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } },
} as BeamDemand);
const cage = (stirrups: BeamAdopted['stirrups'], torsionLong?: BeamAdopted['torsionLong']): BeamAdopted => ({ bottom: [{ count: 4, dia: 16 }], top: [{ count: 2, dia: 16 }], stirrups, ...(torsionLong ? { torsionLong } : {}) });
const heavy = { dia: 12, legs: 2, spacing: 0.075 }, light = { dia: 8, legs: 2, spacing: 0.15 };
const row = (t: number, a: BeamAdopted) => rulesFor('en1992-1-1').beamRow(demand(t), ctx, a, fmt);

describe('EC2 combination verdict includes the torsion checks', () => {
  it('fails a torsion combination with no side bars between its faces', () => {
    const r = row(40, cage(heavy));
    expect(r.req.torsionNeglected).toBe(false);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toContain('rcSheets.v.alSpacing');
    expect(r.combos!.rows[0]!.ok).toBe(false);
  });

  it('fails a torsion combination beyond the strut limit', () => {
    const r = row(80, cage(heavy, { count: 14, dia: 25 }));
    expect(r.verifications.filter((v) => !v.ok && v.label !== 'rcSheets.v.everyCombo').map((v) => v.label)).toEqual(['rcSheets.v.torsionSection']);
    expect(r.combos!.rows[0]!.ok).toBe(false);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')?.ok).toBe(false);
  });

  it('passes it with the torsion steel the envelope asks for', () => {
    const r = row(40, cage(light, { count: 6, dia: 20 }));
    expect(r.verifications.filter((v) => ['rcSheets.v.al', 'rcSheets.v.torsionSection', 'rcSheets.v.stirrupsVT'].includes(v.label)).every((v) => v.ok)).toBe(true);
    expect(r.combos!.rows[0]!.ok).toBe(true);
  });
});
