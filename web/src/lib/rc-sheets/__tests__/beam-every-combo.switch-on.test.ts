import { describe, it, expect, vi } from 'vitest';
import * as kernel from '../../engine/codes/argentina/cirsoc201-beam-kernel';
import { beamRow, beamSpanTrials, type BeamDemand, type SectionEnv } from '../beam-row';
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

it('reuses the proposal but checks every stirrup spacing in a span', () => {
  const d = beam([{ ...combo('A', 80, 0), stations: [{ x: 2.5, m: 80, n: 0, v: 40, t: 0, shear: true }] }]);
  const wide = { ...bars, stirrups: { ...bars.stirrups, spacing: 0.5 } };
  const expected = beamRow(d, ctx, wide, f);
  expect(expected.status).toBe('fail');
  const trial = beamSpanTrials(d, ctx, f);
  const sections = vi.spyOn(kernel, 'evaluateBeamSections');
  try {
    expect(trial(bars).status).toBe('ok');
    const first = sections.mock.calls.length;
    sections.mockClear();
    expect(trial(wide)).toStrictEqual(expected);
    expect(sections.mock.calls.length).toBeGreaterThan(0);
    expect(sections.mock.calls.length).toBeLessThan(first);
    expect(trial(bars)).toStrictEqual(beamRow(d, ctx, bars, f));
  } finally {
    sections.mockRestore();
  }
});

it('matches independent designs when changing the effective depth and minimum steel', () => {
  const d = { ...beam([combo('A', 20, 0)]), span: env(2.5, 20) };
  const trial = beamSpanTrials(d, ctx, f);
  const first = { ...bars, at: { span: { top: bars.top, bottom: bars.bottom } } };
  const deeperCover = { ...first, stirrups: { ...bars.stirrups, dia: 12 } };
  const a = trial(first), b = trial(deeperCover);
  expect(a.req.bottom).not.toBe(b.req.bottom);
  expect(a).toStrictEqual(beamRow(d, ctx, first, f));
  expect(b).toStrictEqual(beamRow(d, ctx, deeperCover, f));
});
