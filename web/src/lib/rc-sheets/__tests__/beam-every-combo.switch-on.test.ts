import { describe, it, expect } from 'vitest';
import { resolveCage, secondaryShearFace } from '../../codes/cirsoc201/torsion';
import type { BeamDemand, SectionEnv } from '../beam-row';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { BeamAdopted } from '../types';

const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'A', x } }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
const combo = (name: string, mSpan: number, n: number) => ({ combo: name, mStart: 0, mSpan, mEnd: 0, mPos: mSpan, mNeg: 0, nStart: n, nSpan: n, nEnd: n, v: 40, nV: n, t: 0 });
const service = { dead: { k: 0, m: 80 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } };
const beam = (combos: BeamDemand['combos'], code?: string): BeamDemand => ({
  key: 'beam:1:0', name: 'K1', length: 5, b: 0.3, h: 0.5, start: env(0, 0), span: env(2.5, 80), end: env(5, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 40 }, nAtV: 0, tu: { value: 0 }, combos,
  ...(code === 'en1992-1-1' ? { service } : {}),
} as BeamDemand);
const bars: BeamAdopted = { bottom: [{ count: 3, dia: 16 }], top: [{ count: 2, dia: 12 }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } };
const everyCombo = (r: { verifications: Array<{ label: string; ok: boolean; demand?: string }> }) => r.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!;

describe.each(['cirsoc201-2025', 'aci318-19', 'en1992-1-1'] as const)('a %s beam', (code) => {
  const beamRow = rulesFor(code).beamRow;

  it('fails where a smaller moment with more tension fails with the adopted bars, though the envelope passes', () => {
    const fine = beamRow(beam([combo('A', 80, 0)]), ctx, bars, f);
    expect(everyCombo(fine).ok).toBe(true);
    const r = beamRow(beam([combo('A', 80, 0), combo('B', 70, -900)]), ctx, bars, f);
    expect(everyCombo(r).ok).toBe(false);
    expect(everyCombo(r).demand).toBe('B');
    expect(r.status).toBe('fail');
  });

  it('is proposed with the bars that combination asks for', () => {
    const p = beamRow(beam([combo('A', 80, 0), combo('B', 70, -900)], code), ctx, undefined, f);
    expect(everyCombo(p).ok).toBe(true);
    expect(p.status).not.toBe('fail');
  });
});

it.each(['cirsoc201-2025', 'aci318-19'] as const)('%s keeps each summary aligned with its own capacities among station checks and refusals', (code) => {
  const row = (combos: BeamDemand['combos']) => rulesFor(code).beamRow(beam(combos), ctx, bars, f);
  const station = { x: 2.5, m: 60, n: 0, v: 0, t: 0, shear: false };
  const mixed = [
    { ...combo('station', 60, 0), stations: [station] },
    combo('ordinary', 80, 0),
    { ...combo('ambiguous', 70, 0), nEnd: -20 },
    { ...combo('empty', 70, 0), stations: [] },
    combo('tension', 70, -900),
    { ...combo('station with tension', 60, -900), stations: [{ ...station, n: -900 }] },
  ];
  const result = row(mixed);
  expect(result.combos.rows).toStrictEqual(mixed.map((k) => row([k]).combos.rows[0]));
  expect(result.combos.rows.map((r) => r.ok)).toEqual([true, true, false, false, false, false]);
  expect(result.combos.rows.slice(2, 4).map((r) => r.ratio)).toEqual([Infinity, Infinity]);
  expect(result.verifications).toContainEqual(expect.objectContaining({ label: 'rcSheets.v.concurrentBeamStations', ok: false }));
});

it('checks the adopted compression bars even when the tension bars and stirrups match the proposal', () => {
  const row = rulesFor('cirsoc201-2025').beamRow;
  const station = { x: 2.5, m: 260, n: 0, v: 40, t: 0, shear: true };
  const d = { ...beam([{ ...combo('A', station.m, 0), stations: [station] }]), span: env(station.x, station.m) };
  const first = row(d, ctx, undefined, f);
  const changed = { ...first.proposed, top: [{ count: 4, dia: 20 }] };
  const r = row(d, ctx, changed, f);
  expect(r.proposed.bottom).toEqual(changed.bottom);
  expect(r.proposed.stirrups).toEqual(changed.stirrups);
  const capacity = r.flexure.find((v) => v.section === 'span' && v.sign === 'pos')!.phiMn;
  expect(r.combos.rows[0]!.ratio).toBe(station.m / capacity);
  expect(r.combos.rows[0]!.ratio).not.toBe(first.combos.rows[0]!.ratio);
});

it('checks a change of stirrup spacing alone against the same station forces', () => {
  const row = rulesFor('aci318-19').beamRow;
  const station = { x: 2.5, m: 0, n: 0, v: 180, t: 0, shear: true };
  const d = { ...beam([{ ...combo('A', 0, 0), v: station.v, stations: [station] }]), vu: { value: station.v } };
  const first = row(d, ctx, undefined, f);
  const changed = { ...first.proposed, stirrups: { ...first.proposed.stirrups, spacing: 0.5 } };
  const r = row(d, ctx, changed, f);
  expect(first.combos.rows[0]!.ok).toBe(true);
  expect(r.combos.rows[0]!.ok).toBe(false);
  expect(r.combos.rows[0]!.ratio).toBeGreaterThan(first.combos.rows[0]!.ratio);
});

it('checks the secondary shear face even when the stirrup dimensions match the proposal', () => {
  const row = rulesFor('cirsoc201-2025').beamRow;
  const station = { x: 2.5, m: 80, n: 0, v: 40, t: 0, shear: true };
  const d = beam([{ ...combo('A', station.m, 0), stations: [station] }]);
  const first = row(d, ctx, undefined, f);
  const st = first.proposed.stirrups;
  const section = { b: d.b, h: d.h, cover: ctx.cover };
  const cage = resolveCage(section, { diameter: st.dia, spacing: st.spacing, legs: st.legs });
  const secondaryFace = secondaryShearFace(section, cage, { kind: 'beam-or-wall', diameters: [16] });
  expect(secondaryFace.kind).toBe('secondary-face');
  const changed = { ...first.proposed, stirrups: { ...st, secondaryFace } };
  const r = row(d, ctx, changed, f);
  expect(first.verifications).toContainEqual(expect.objectContaining({ label: 'rcSheets.v.shear', ok: true }));
  expect(r.verifications).toContainEqual(expect.objectContaining({ label: 'rcSheets.v.shear', ok: false }));
  expect(r.status).toBe('fail');
});
