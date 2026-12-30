import { describe, it, expect } from 'vitest';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import { faceLayout } from '../../bars';
import { makeFmt } from '../../format';
import { ts500Mat } from '../basis';
import { shearState, torsionState } from '../beam-shear';
import { ts500Rules } from '..';

const f = makeFmt('.');
const C25 = ts500Mat({ fc: 25, fy: 420 });
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'A', x } }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
const L = 6;
const combo = (name: string, v: number, nV: number, t: number): BeamComboForces => ({ combo: name, mStart: 0, mSpan: 60, mEnd: 0, mPos: 60, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v, nV, t });
const demand = (vu: number, tu: number, combos: BeamComboForces[]): BeamDemand => ({
  key: 'beam:1:0', name: 'K1', length: L, b: 0.3, h: 0.5,
  start: env(0, 0), span: env(3, 60), end: env(L, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: vu, source: { combo: 'A', x: 0 } }, nAtV: 0, tu: { value: tu, source: { combo: 'A', x: 0 } },
  combos,
  env: Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 60 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: vu * Math.abs(1 - 2 * x / L) }; }),
  line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'K' },
});
const bottom = [{ count: 3, dia: 16 }];
const top = [{ count: 2, dia: 12 }];
const dEff = 0.5 - faceLayout(bottom, 0.3, ctx.cover, 10).centroidFromFace;

describe('TS 500 beam shear limits per combination', () => {
  it('a lower shear under axial tension past 3·Vcr asks the dense spacing', () => {
    const peak = shearState(C25, 0.3, 0.5, dEff, 150, 0), b = shearState(C25, 0.3, 0.5, dEff, 100, -1600);
    expect(peak.dense).toBe(false);
    expect(b.dense).toBe(true);
    const s = 0.14;
    expect(s).toBeLessThan(peak.sMax);
    expect(s).toBeGreaterThan(b.sMax);
    const r = ts500Rules.beamRow(demand(150, 0, [combo('A', 150, 0, 0), combo('B', 100, -1600, 0)]), ctx, { bottom, top, stirrups: { dia: 10, legs: 4, spacing: s } }, f);
    const spacing = r.verifications.find((v) => v.label === 'rcSheets.v.stirrupSpacing')!;
    expect(spacing.ok).toBe(false);
    expect(spacing.capacity).toBe(`≤ ${f(b.sMax * 100, 1)} cm`);
    expect(r.combos.rows.find((x) => x.combo === 'B')!.ok).toBe(false);
  });

  it('torsion that cracks only under the tension combination needs its longitudinal steel', () => {
    const peak = shearState(C25, 0.3, 0.5, dEff, 60, 0), b = shearState(C25, 0.3, 0.5, dEff, 50, -1000);
    expect(torsionState(C25, ctx, 0.3, 0.5, peak, 12, 'equilibrium', { stirrup: 10, corner: 12 }).cracked).toBe(false);
    const tb = torsionState(C25, ctx, 0.3, 0.5, b, 12, 'equilibrium', { stirrup: 10, corner: 12 });
    expect(tb.cracked).toBe(true);
    const r = ts500Rules.beamRow(demand(60, 12, [combo('A', 60, 0, 12), combo('B', 50, -1000, 12)]), ctx, { bottom, top, stirrups: { dia: 10, legs: 2, spacing: 0.1 } }, f);
    const al = r.verifications.find((v) => v.label === 'rcSheets.v.al')!;
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toContain('rcSheets.v.alSpacing');
    expect(al.demand).toBe(`${f(tb.asl)} cm²`);
    expect(r.req.torsionNeglected).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('combinations no worse than the peak forces keep the peak\'s limits', () => {
    const peak = shearState(C25, 0.3, 0.5, dEff, 150, 0);
    const r = ts500Rules.beamRow(demand(150, 0, [combo('A', 150, 0, 0), combo('B', 100, 0, 0)]), ctx, { bottom, top, stirrups: { dia: 10, legs: 2, spacing: 0.15 } }, f);
    const spacing = r.verifications.find((v) => v.label === 'rcSheets.v.stirrupSpacing')!;
    expect(spacing.ok).toBe(true);
    expect(spacing.capacity).toBe(`≤ ${f(peak.sMax * 100, 1)} cm`);
    expect(r.verifications.some((v) => v.label === 'rcSheets.v.al')).toBe(false);
  });
});
