import { describe, expect, it } from 'vitest';
import { faceLayout } from '../../bars';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import type { Serviceable } from '../../deflection';
import { makeFmt } from '../../format';
import { beamRow } from '../beam';
import { beamLine } from '../line';
import type { BeamAdopted } from '../../types';
import { clearSpacing, maxClearSpacing } from '../bar-spacing';

const fmt = makeFmt('.');
const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const ctx = (fy: number, cover = 0.025) => ({ mat: { fc: 25, fy }, cover, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const });
const combo = (pos: number, neg: number, v: number): BeamComboForces => ({ combo: 'U', mStart: 0, mSpan: pos, mEnd: 0, mPos: pos, mNeg: neg, nStart: 0, nSpan: 0, nEnd: 0, v, nV: 0, t: 0 });

describe('the clear distance of Table 15', () => {
  it('is 300, 180 and 150 mm for Fe 250, 415 and 500, and never grows with the steel', () => {
    expect([250, 415, 500].map(maxClearSpacing)).toEqual([0.3, 0.18, 0.15]);
    let last = Infinity;
    for (let fy = 200; fy <= 700; fy += 5) { const s = maxClearSpacing(fy); expect(s).toBeLessThanOrEqual(last + 1e-12); last = s; }
    expect(maxClearSpacing(500.001)).toBeCloseTo(0.15, 5);
  });

  it('is measured between the bars of the outer row, whatever their diameters', () => {
    expect(clearSpacing([{ count: 2, dia: 16 }], 0.3, 0.03, 8)).toBeCloseTo(0.3 - 2 * 0.038 - 2 * 0.016, 9);
    expect(clearSpacing([{ count: 3, dia: 20 }], 0.3, 0.03, 8)).toBeCloseTo((0.3 - 2 * 0.038 - 3 * 0.02) / 2, 9);
    expect(clearSpacing([{ count: 1, dia: 20 }], 0.3, 0.03, 8)).toBeCloseTo(0.224, 9);
    const mixed = clearSpacing([{ count: 2, dia: 20 }, { count: 1, dia: 12 }], 0.3, 0.03, 8);
    expect(mixed).toBeCloseTo((0.3 - 2 * 0.038 - 0.02) / 2 - 0.016, 9);
  });
});

describe('single beams', () => {
  it('two bars 192 mm apart in a 300 mm beam of Fe 500 do not hold; three do', () => {
    const d: BeamDemand = { key: 'b', name: 'V1', length: 6, b: 0.3, h: 0.5, start: sec(0, 0, 0), span: sec(3, 60, 0), end: sec(6, 0, 0), negAny: { value: 0 }, nNegAny: 0, vu: { value: 40 }, nAtV: 0, tu: { value: 0 }, combos: [combo(60, 0, 40)] };
    const at = (count: number) => beamRow(d, ctx(500), { bottom: [{ count, dia: 16 }], top: [{ count: 2, dia: 10 }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } }, fmt);
    const line = (n: number) => at(n).verifications.find((v) => v.label === 'rcSheets.v.crack')!;
    expect(line(2)).toMatchObject({ ok: false, demand: '202 mm', capacity: '≤ 150 mm' });
    expect(at(2).wide).toEqual([{ face: 'bottom', x: 3, run: true }]);
    expect(line(3).ok).toBe(true);
    expect(at(3).wide).toEqual([]);
  });

  it('bars still developing towards an end count whole: three stand there, whatever share of them works', () => {
    const env = [0, 0.1, 3, 6].map((x) => ({ x, pos: x === 3 ? 60 : 5, neg: 0, v: 40 }));
    const d: BeamDemand = { key: 'b', name: 'V1', length: 6, b: 0.3, h: 0.5, start: sec(0, 0, 0), span: sec(3, 60, 0), end: sec(6, 0, 0), negAny: { value: 0 }, nNegAny: 0, vu: { value: 40 }, nAtV: 0, tu: { value: 0 }, env, combos: [combo(60, 0, 40)] };
    const three = [{ count: 3, dia: 16 }], top = [{ count: 2, dia: 10 }], some = { x: 0.1, top, bottom: [{ count: 0.9, dia: 16 }] };
    const wide = (stations: NonNullable<BeamAdopted['stations']>) => beamRow(d, ctx(500), { bottom: three, top, stirrups: { dia: 8, legs: 2, spacing: 0.15 }, stations }, fmt).wide;
    expect(wide([{ ...some, placed: { top, bottom: three } }])).toEqual([]);
    expect(wide([{ ...some, placed: { top, bottom: [{ count: 2, dia: 16 }] } }])).toEqual([{ face: 'bottom', x: 0.1, run: true }]);
  });

  it('every proposal keeps the distance in the faces in tension, and still fits', () => {
    let checked = 0;
    for (const fy of [250, 415, 500, 550]) for (const [b, h] of [[0.2, 0.4], [0.23, 0.45], [0.3, 0.6], [0.45, 0.6], [0.6, 0.5], [0.9, 0.45]] as const) for (const mu of [0.01, 0.05, 0.12]) for (const hog of [0, 1]) for (const cover of [0.025, 0.045]) {
      const m = mu * b * (0.9 * h) ** 2 * 25000;
      const d: BeamDemand = { key: 'b', name: 'V1', length: 6, b, h, start: sec(0, 0, hog * m), span: sec(3, m, 0), end: sec(6, 0, hog * m), negAny: { value: hog * m }, nNegAny: 0, vu: { value: 40 }, nAtV: 0, tu: { value: 0 }, combos: [combo(m, hog * m, 40)] };
      const r = beamRow(d, ctx(fy, cover), undefined, fmt), sd = r.adopted.stirrups.dia, name = `${b}×${h} fy ${fy} μ ${mu} hog ${hog} c ${cover}`;
      expect(r.status, name).not.toBe('fail');
      expect(clearSpacing(r.adopted.bottom, b, cover, sd), name).toBeLessThanOrEqual(maxClearSpacing(fy) + 1e-9);
      if (hog) expect(clearSpacing(r.adopted.top, b, cover, sd), name).toBeLessThanOrEqual(maxClearSpacing(fy) + 1e-9);
      expect(faceLayout(r.adopted.bottom, b, cover, sd).fits, name).toBe(true);
      checked++;
    }
    expect(checked).toBe(288);
  });
});

describe('a continuous beam', () => {
  const L = 6, xs = Array.from({ length: 25 }, (_, i) => (i * L) / 24);
  const rowsOf = (q: number, b: number, h: number, fy: number) => [0, 1].map((k) => {
    const hog = (q * L * L) / 8, m = (x: number) => (q * x * (L - x)) / 2 - hog * (k ? 1 - x / L : x / L);
    const at = (x: number) => sec(x, Math.max(0, m(x)), Math.max(0, -m(x))), peak = xs.reduce((w, x) => (m(x) > m(w) ? x : w));
    return beamRow({
      key: `beam:1:${k}`, name: `V${k + 1}`, length: L, b, h, start: at(0), span: at(peak), end: at(L), negAny: { value: hog, source: { combo: 'U', x: k ? 0 : L } }, nNegAny: 0, vu: { value: 0.625 * q * L }, nAtV: 0, tu: { value: 0 },
      combos: [{ ...combo(m(peak), hog, 0.625 * q * L), mStart: m(0), mEnd: m(L), stations: xs.map((x) => ({ x, m: m(x), n: 0, v: q * Math.abs(L / 2 - x), t: 0 })) } as BeamComboForces],
      line: { group: 1, index: k, spans: 2, startNode: k, endNode: k + 1, lineName: 'V' }, supportHalf: { start: 0.25, end: 0.25 },
      env: xs.map((x) => ({ x, pos: Math.max(0, m(x)), neg: Math.max(0, -m(x)), v: q * Math.abs(L / 2 - x) })), ends: { start: { kind: 'column', half: 0.25 }, end: { kind: 'column', half: 0.25 } },
    } as BeamDemand & Serviceable, ctx(fy), undefined, fmt);
  });

  it.each([[10, 0.23, 0.45], [25, 0.3, 0.6], [45, 0.3, 0.6], [40, 0.45, 0.6], [30, 0.6, 0.5]])('%d kN/m on %d × %d: the bars laid out keep the distance at every section', (q, b, h) => {
    for (const fy of [415, 500]) {
      const rows = rowsOf(q, b, h, fy), line = beamLine(rows, ctx(fy), undefined, fmt);
      expect(line.status, `${fy}`).not.toBe('fail');
      line.spanAdopted!.forEach((a, k) => {
        const span = beamRow(rows[k]!.demand, ctx(fy), a, fmt);
        expect(a.stations!.length).toBeGreaterThan(10);
        expect(a.stations!.every((x) => x.placed!.bottom.every((g) => Number.isInteger(g.count)))).toBe(true);
        expect(span.wide, `${fy} span ${k}`).toEqual([]);
        expect(span.verifications.find((v) => v.label === 'rcSheets.v.crack')!.ok).toBe(true);
      });
    }
  });
});
