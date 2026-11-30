import { describe, expect, it } from 'vitest';
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine } from '../beam-line';
import { beamSeismic } from '../seismic';
import { probableMoment } from '../../engine/design/seismic/capacity';
import { makeFmt } from '../format';
import type { BarGroup } from '../types';
import { groupsArea } from '../bars';

const fmt = makeFmt('.');
const column: BeamEnd = { kind: 'column', half: 0.2 };
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const, coverTable: { control: true }, seismic: { overstrength: 1.25 } };

function demand(L: number): BeamDemand {
  const steps = 24, neg = 160, pos = 80;
  const env = Array.from({ length: steps + 1 }, (_, i) => {
    const x = (L * i) / steps, m = -neg + (pos + neg) * 4 * (x / L) * (1 - x / L);
    return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: 4 * (pos + neg) / L * Math.abs(1 - 2 * x / L), nPos: 0, nNeg: 0, nV: 0 };
  });
  const at = (i: number): SectionEnv => ({ x: env[i]!.x, pos: { value: env[i]!.pos }, neg: { value: env[i]!.neg }, nPos: 0, nNeg: 0 });
  return {
    key: 'beam:7:0', name: 'V7-1', level: 'N1', length: L, b: 0.25, h: 0.5,
    start: at(0), span: at(steps / 2), end: at(steps), negAny: { value: neg }, nNegAny: 0,
    vu: { value: 4 * (pos + neg) / L }, nAtV: 0, tu: { value: 0 }, combos: [{ combo: 'E', seismic: true, mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: env[0]!.v, nV: 0, t: 0 }, { combo: 'D', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 40, nV: 0, t: 0 }], env,
    supportHalf: { start: 0.2, end: 0.2 }, ends: { start: column, end: column },
    line: { group: 7, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V7' },
  };
}

const d = demand(6);
const line = beamLine([beamRow(d, ctx as never, undefined, fmt)], ctx as never, undefined, fmt);
const sa = { ...line.spanAdopted[0]!, stirrups: { dia: 8, legs: 2, spacing: 0.1 } };
const g = (count: number, dia: number): BarGroup[] => [{ count, dia }];
const As = (count: number, dia: number) => groupsArea(g(count, dia));
const face = (dia: number) => 0.03 + 0.008 + dia / 2000;
const pm = (dt: number, dc: number, t: number, c: number) => probableMoment(0.25, 0.5 - dt, dc, 25, 420, 1.25, t, c);

function run(S: { top: BarGroup[]; bottom: BarGroup[] }, E: { top: BarGroup[]; bottom: BarGroup[] }) {
  const sections = { start: S, span: { top: g(2, 12), bottom: g(2, 12) }, end: E };
  return beamSeismic({ ...d, faces: { start: 0.2, end: 0.2, shearAt: 0.45 } } as never, { ...ctx, overstrength: 1.25 }, sa, (s) => sections[s], fmt);
}

describe('#2670 a seismic beam reads each end and each sense of bending at its own depths', () => {
  it.skip('known wrong result: #2670 different top and bottom bars at each end: the probable moments use the tension face of that end', () => {
    const r = run({ top: g(3, 25), bottom: g(2, 12) }, { top: g(2, 16), bottom: g(3, 20) });
    const neg0 = pm(face(25), face(12), As(3, 25), As(2, 12));
    const pos0 = pm(face(12), face(25), As(2, 12), As(3, 25));
    const neg1 = pm(face(16), face(20), As(2, 16), As(3, 20));
    const pos1 = pm(face(20), face(16), As(3, 20), As(2, 16));
    expect(r.ln).toBeCloseTo(5.6, 9);
    expect(r.vg).toBe(40);
    expect(r.ve).toBeCloseTo(Math.max(neg0 + pos1, pos0 + neg1) / 5.6 + 40, 6);
    expect(r.steps.find((s) => s.label === 'rcSheets.s.seisMpr')!.value).toBe(`${fmt(neg0)} · ${fmt(pos1)} kN·m`);
  });

  it.skip.each([[25, 12], [12, 25]])('known wrong result: #2670 top Ø%i and bottom Ø%i at both ends: each sense reads its own tension face', (top, bottom) => {
    const r = run({ top: g(3, top), bottom: g(3, bottom) }, { top: g(3, top), bottom: g(3, bottom) });
    const neg = pm(face(top), face(bottom), As(3, top), As(3, bottom));
    const pos = pm(face(bottom), face(top), As(3, bottom), As(3, top));
    expect(r.ve).toBeCloseTo((neg + pos) / 5.6 + 40, 6);
  });

  it('the same bars on both faces at both ends keep their answer', () => {
    const r = run({ top: g(3, 16), bottom: g(3, 16) }, { top: g(3, 16), bottom: g(3, 16) });
    const m = pm(face(16), face(16), As(3, 16), As(3, 16));
    expect(r.ve).toBeCloseTo(2 * m / 5.6 + 40, 6);
  });
});
