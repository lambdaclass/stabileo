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
const L = 8, H = 0.5, HOG = 260, SAG = 120;

function row(k: number) {
  const at = (t: number) => (SAG + HOG) * 4 * t * (1 - t) - HOG;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L, m = at(x / L); return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: 170 * Math.abs(1 - (2 * x) / L) + 20 }; });
  const d: BeamDemand = {
    key: `beam:1:${k}`, name: `V1-${k + 1}`, level: 'N1', length: L, b: 0.35, h: H,
    start: env(0, 0, HOG), span: env(L / 2, SAG, 0), end: env(L, 0, HOG),
    negAny: { value: HOG }, nNegAny: 0, vu: { value: 190 }, nAtV: 0, tu: { value: 0 }, env: stations,
    combos: [{
      combo: 'U', mStart: -HOG, mSpan: SAG, mEnd: -HOG, mPos: SAG, mNeg: HOG, nStart: 0, nSpan: 0, nEnd: 0, v: 190, nV: 0, t: 0,
      stations: stations.map((e) => ({ x: e.x, m: e.pos - e.neg, n: 0, v: e.v, t: 0, shear: true })),
    }],
    supportHalf: { start: 0.25, end: 0.25 }, ends: { start: column, end: column },
    line: { group: 1, index: k, spans: 4, startNode: k + 1, endNode: k + 2, lineName: 'V1' },
  };
  return beamRow(d, ctx as never, undefined, fmt);
}

describe('a seismic lap against the zone within 2h of a column face', () => {
  const line = beamLine([0, 1, 2, 3].map(row), ctx as never, undefined, fmt, CIRSOC_LINE);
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
