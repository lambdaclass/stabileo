import { describe, it, expect, vi } from 'vitest';
import * as cirsoc201 from '../../engine/codes/argentina/cirsoc201';
import { beamRow, type BeamDemand, type SectionEnv } from '../beam-row';
import { makeFmt } from '../format';
import type { BeamAdopted } from '../types';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const demand = (o: Partial<BeamDemand> = {}): BeamDemand => ({
  key: 'beam:1:0', name: 'V1', length: 5, b: 0.3, h: 0.6,
  start: sec(0, 0, 80), span: sec(2.5, 60, 0), end: sec(5, 0, 80),
  negAny: { value: 80 }, nNegAny: 0, vu: { value: 120 }, nAtV: 0, tu: { value: 25 }, combos: [], ...o,
});
const bars = (dia: number): BeamAdopted => ({ bottom: [{ count: 3, dia: 16 }], top: [{ count: 4, dia: 16 }], stirrups: { dia, legs: 2, spacing: 0.1 }, torsionLong: { count: 6, dia: 12 } });
const perLeg = (r: ReturnType<typeof beamRow>) => r.verifications.find((v) => v.label === 'rcSheets.v.stirrupsVT')!.demand;

describe('a beam under torsion', () => {
  it('keeps concurrent shear, torque and signed axial force together at each station', () => {
    const stations = [
      { x: 0, m: -80, n: 35, v: 120, t: 5, shear: true },
      { x: 2.5, m: 60, n: -35, v: 120, t: 5, shear: true },
      { x: 5, m: -80, n: -35, v: 40, t: 25, shear: true },
    ];
    const combo = { combo: 'U', mStart: -80, mSpan: 60, mEnd: -80, mPos: 60, mNeg: 80,
      nStart: 35, nSpan: -35, nEnd: -35, v: 120, nV: 35, t: 25, stations };
    const check = vi.spyOn(cirsoc201, 'checkSheetTorsion');
    try {
      beamRow(demand({ combos: [combo] }), ctx, bars(12), fmt);
      const checked = check.mock.calls.filter(args => args[4]?.evaluatedShear).map(([, d]) => [d.Vu, d.Tu, d.Nu]);
      const expected = stations.map(p => [p.v, p.t, p.n]);
      for (const forces of expected) expect(checked).toContainEqual(forces);
      for (const forces of checked) expect(expected).toContainEqual(forces);
    } finally {
      check.mockRestore();
    }
  });

  it('reads Aoh and its torsion steel with the stirrup it holds, not the one the context assumes', () => {
    const thin = beamRow(demand(), ctx, bars(8), fmt), thick = beamRow(demand(), ctx, bars(12), fmt);
    const al = (r: ReturnType<typeof beamRow>) => parseFloat(r.verifications.find((v) => v.label === 'rcSheets.v.al')!.demand!);
    expect(al(thick)).toBeGreaterThan(al(thin));
    expect(parseFloat(perLeg(thick)!)).toBeGreaterThan(parseFloat(perLeg(thin)!));
  });

  it('writes its flange formula without words of one language', () => {
    const r = beamRow(demand({ flange: { bf: 1.2, hf: 0.12 } }), ctx, undefined, fmt);
    const f = r.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.s.flange')!;
    expect(f.formula).not.toMatch(/Tabla|Table/);
  });
});

it.each(['aci318-19', 'cirsoc201-2025'] as const)('known wrong result: #2670 %s crack control uses only bars in the physical outer row', async code => {
  const { rulesFor } = await import('../codes');
  const design = rulesFor(code).beamRow;
  const face = [{ dia: 25, count: 6 }];
  const x = { ...bars(8), bottom: face, top: face };
  const d = demand({ b: 0.45, h: 0.75, tu: { value: 0 } });
  const crack = (cover: number) => design(d, { ...ctx, cover }, x, fmt).verifications.find(v => v.label === 'rcSheets.v.crack');
  expect(crack(0.124)?.ok).toBe(false);
  expect(crack(0.10)?.ok).toBe(true);
});

it.each(['aci318-19', 'cirsoc201-2025'] as const)('known wrong result: #2670 %s distinguishes required flange and skin bars from evidence of provided bars', async code => {
  const { rulesFor } = await import('../codes');
  const design = rulesFor(code).beamRow;
  const r = design(demand({ h: 1.1, flange: { bf: 1.2, hf: 0.12 } }), ctx, bars(8), fmt);
  for (const key of ['flangeJoint', 'skin']) expect(r.verifications.find(v => v.label === 'rcSheets.v.' + key)?.ok).toBe(false);
  expect(r.status).toBe('fail');
  const plain = design(demand(), ctx, bars(8), fmt);
  expect(plain.verifications.some(v => ['rcSheets.v.flangeJoint', 'rcSheets.v.skin'].includes(v.label))).toBe(false);
});

it.each(['aci318-19', 'cirsoc201-2025'] as const)('known wrong result: #2670 %s verifies stirrup leg spacing across an adopted wide beam', async code => {
  const { rulesFor } = await import('../codes');
  const design = rulesFor(code).beamRow, d = demand({ b: 1, h: 0.5, tu: { value: 0 } });
  const test = (legs: number) => design(d, ctx, { ...bars(8), bottom: [{ dia: 16, count: 8 }], stirrups: { dia: 8, spacing: 0.1, legs } }, fmt);
  expect(test(2).verifications.find(v => v.label === 'rcSheets.v.stirrupLegs')?.ok).toBe(false);
  expect(test(8).verifications.find(v => v.label === 'rcSheets.v.stirrupLegs')?.ok).toBe(true);
});

it.each(['aci318-19', 'cirsoc201-2025'] as const)('known wrong result: #2670 %s checks concurrent station forces and rejects axial failure at zero moment', async code => {
  const design = (await import('../codes')).rulesFor(code).beamRow;
  const row = (states: { x: number; m: number; n: number; v: number; t: number; shear: boolean }[]) => {
    const vs = Math.max(...states.map(p => p.v)), ts = Math.max(...states.map(p => p.t));
    const combo = { combo: 'U', mStart: -10, mSpan: 10, mEnd: 0, mPos: 10, mNeg: 10, nStart: 0, nSpan: 0, nEnd: 0, v: vs, nV: 0, t: ts, stations: states };
    return design(demand({ start: sec(0, 0, 10), span: sec(2.5, 10, 0), end: sec(5, 0, 0), negAny: { value: 10 }, vu: { value: vs }, tu: { value: ts }, combos: [combo] }), ctx, bars(12), fmt);
  };
  const s = { x: 0, m: -10, n: 0, v: 130, t: 0, shear: true }, t = { x: 2.5, m: 10, n: 0, v: 0, t: 38, shear: true };
  const vOnly = row([s]), tOnly = row([t]), apart = row([s, t]), together = row([{ ...s, t: t.t }]);
  expect(apart.combos.rows[0]!.ratio).toBeCloseTo(Math.max(vOnly.combos.rows[0]!.ratio!, tOnly.combos.rows[0]!.ratio!), 9);
  expect(apart.combos.rows[0]!.ratio!).toBeLessThan(together.combos.rows[0]!.ratio!);
  const axial = row([s, t, { x: 1.33, m: 0, n: 1e6, v: 0, t: 0, shear: true }]);
  expect(axial.combos.rows[0]!.ok).toBe(false);
  expect(axial.status).toBe('fail');
});

it.each(['aci318-19', 'cirsoc201-2025'] as const)('known wrong result: #2670 %s checks the largest torsion gap on each side and reports final stirrup requirements', async code => {
  const design = (await import('../codes')).rulesFor(code).beamRow;
  const cage = { ...bars(10), stirrups: { dia: 10, legs: 4, spacing: 0.1 } };
  const d = demand({ b: 0.21, h: 0.76 });
  const six = design(d, ctx, cage, fmt);
  expect(six.verifications.find(v => v.label === 'rcSheets.v.alSpacing')!.ok).toBe(false);
  const eight = design(d, ctx, { ...cage, torsionLong: { count: 8, dia: 12 } }, fmt);
  expect(eight.verifications.find(v => v.label === 'rcSheets.v.alSpacing')!.ok).toBe(true);
  expect(eight.req.stirrupPerLeg.toFixed(2)).toBe(parseFloat(perLeg(eight)!).toFixed(2));
});

it.each(['aci318-19', 'cirsoc201-2025'] as const)('known wrong result: #2670 %s withholds mixed action summaries without concurrent stations', async code => {
  const design = (await import('../codes')).rulesFor(code).beamRow;
  const k = { combo: 'old', mStart: 0, mSpan: 10, mEnd: 0, mPos: 10, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 10, nV: 0, t: 1 };
  const verdict = (combo: typeof k) => design(demand({ vu: {value: combo.v}, tu: {value: combo.t}, combos: [combo] }), ctx, bars(10), fmt).combos.rows[0]!.ok;
  expect(verdict(k)).toBe(false);
  expect(verdict({ ...k, t: 0, nStart: 20 })).toBe(false);
  expect(verdict({ ...k, t: 0 })).toBe(true);
});
