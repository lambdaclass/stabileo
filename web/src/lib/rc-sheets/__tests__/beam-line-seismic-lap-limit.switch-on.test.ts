/**
 * A seismic lap may reach exactly 2h from a column's face (§18.6.3.3): four 8 m spans put one
 * there, which floating point leaves some 1e-15 m past the limit.
 */
import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine, CIRSOC_LINE } from '../beam-line';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const, seismic: { overstrength: 1.25 } };
const column: BeamEnd = { kind: 'column', half: 0.25 };
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const L = 8;

/** One of four 8 m spans, hogging 260 kN·m and sagging 120 under the whole `load`. */
function row(k: number, H = 0.5, c: object = ctx, load = 1) {
  const HOG = 260 * load, SAG = 120 * load;
  const at = (t: number) => (SAG + HOG) * 4 * t * (1 - t) - HOG;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L, m = at(x / L); return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: load * (170 * Math.abs(1 - (2 * x) / L) + 20) }; });
  const d: BeamDemand = {
    key: `beam:1:${k}`, name: `V1-${k + 1}`, level: 'N1', length: L, b: 0.35, h: H,
    start: env(0, 0, HOG), span: env(L / 2, SAG, 0), end: env(L, 0, HOG),
    negAny: { value: HOG }, nNegAny: 0, vu: { value: 190 * load }, nAtV: 0, tu: { value: 0 }, env: stations,
    combos: [{
      combo: 'U', mStart: -HOG, mSpan: SAG, mEnd: -HOG, mPos: SAG, mNeg: HOG, nStart: 0, nSpan: 0, nEnd: 0, v: 190 * load, nV: 0, t: 0,
      stations: stations.map((e) => ({ x: e.x, m: e.pos - e.neg, n: 0, v: e.v, t: 0, shear: true })),
    }],
    supportHalf: { start: 0.25, end: 0.25 }, ends: { start: column, end: column },
    line: { group: 1, index: k, spans: 4, startNode: k + 1, endNode: k + 2, lineName: 'V1' },
  };
  return beamRow(d, c as never, undefined, fmt);
}

describe('a seismic lap against the zone within 2h of a column face', () => {
  const H = 0.5, line = beamLine([0, 1, 2, 3].map((k) => row(k)), ctx as never, undefined, fmt, CIRSOC_LINE);
  const room = line.splices.map((s) => {
    const k = Math.min(3, Math.floor(s.x / L)), from = k * L + 0.25 + 2 * H, to = (k + 1) * L - 0.25 - 2 * H;
    return Math.min(s.x - s.length / 2 - from, to - s.x - s.length / 2);
  });
  const fits = line.verifications.find((v) => v.label === 'rcSheets.v.lineSplices')!;

  it('is accepted where it ends on the limit', () => {
    expect(Math.min(...room.map(Math.abs))).toBeLessThan(1e-9);
    expect(Math.min(...room)).toBeGreaterThan(-1e-9);
    expect(fits.ok).toBe(true);
  });
});

describe('the hoops along a seismic lap against d/4', () => {
  // 47 cm deep with its bars at 7 cm: d/4 is 10 cm, 0.09999999999999999 m in floating point.
  const deep = { ...ctx, cover: 0.052, diameters: [12, 20] };
  const rows = [0, 1, 2, 3].map((k) => row(k, 0.47, deep, 0.7));
  const line = beamLine(rows, deep as never, undefined, fmt, CIRSOC_LINE);
  const ok = (l: typeof line) => l.verifications.find((v) => v.label === 'rcSheets.v.lineSplices')!.ok;

  it('are accepted at the limit itself, and not 2.5 cm past it', () => {
    expect(line.zones.some((z) => Math.abs(z.stirrups.spacing - 0.1) < 1e-12)).toBe(true);
    expect(ok(line)).toBe(true);
    const wide = { ...line.adopted, stirrups: line.adopted.stirrups!.map((s) => ({ ...s, spacing: 0.125 })) };
    expect(ok(beamLine(rows, deep as never, wide, fmt, CIRSOC_LINE))).toBe(false);
  });
});

describe('a seismic lap that ends where a zone of wider hoops starts', () => {
  const strong = { ...ctx, mat: { fc: 55, fy: 420 }, stirrupDia: 10, diameters: [25] };
  const rows = [0, 1, 2, 3].map((k) => row(k, 0.6, strong, 0.5));
  const line = beamLine(rows, strong as never, undefined, fmt, CIRSOC_LINE);
  const ok = (l: typeof line) => l.verifications.find((v) => v.label === 'rcSheets.v.lineSplices')!.ok;

  it('is judged by its own hoops, not by those of the zone it touches', () => {
    const ends = line.splices.flatMap((s) => [s.x - s.length / 2, s.x + s.length / 2]);
    const touching = line.zones.filter((z) => z.stirrups.spacing > 0.1 + 1e-9 && ends.some((x) => Math.min(Math.abs(z.from - x), Math.abs(z.to - x)) < 1e-9));
    expect(touching.length).toBeGreaterThan(0);
    expect(ok(line)).toBe(true);
    const wide = { ...line.adopted, stirrups: line.adopted.stirrups!.map((s) => ({ ...s, spacing: 0.125 })) };
    expect(ok(beamLine(rows, strong as never, wide, fmt, CIRSOC_LINE))).toBe(false);
  });
});
