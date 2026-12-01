import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine, barActsAt, CIRSOC_LINE } from '../beam-line';
import { groupsArea, barArea } from '../bars';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const column: BeamEnd = { kind: 'column', half: 0.2 };
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const n = 24, L = 5;

function span(k: number, spans: number, neg: number, pos: number, at: number): BeamDemand {
  const env = Array.from({ length: n + 1 }, (_, i) => {
    const x = (L * i) / n, m = -neg + (pos + neg) * 4 * (x / L) * (1 - x / L);
    return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: 4 * (pos + neg) / L * Math.abs(1 - 2 * x / L) };
  });
  const sec = (i: number): SectionEnv => ({ x: env[i]!.x, pos: { value: env[i]!.pos }, neg: { value: env[i]!.neg }, nPos: 0, nNeg: 0 });
  const e = env[at]!, m = e.pos > 0 ? e.pos : -e.neg;
  return {
    key: `beam:7:${k}`, name: `V7-${k + 1}`, level: 'N1', length: L, b: 0.25, h: 0.5,
    start: sec(0), span: sec(n / 2), end: sec(n), negAny: { value: neg }, nNegAny: 0,
    vu: { value: 4 * (pos + neg) / L }, nAtV: 0, tu: { value: 0 }, env,
    combos: [{ combo: 'U', stations: [{ x: e.x, m, n: 0, v: 0, t: 0, shear: false }], mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 0, nV: 0, t: 0 }],
    supportHalf: { start: 0.2, end: 0.2 }, ends: { start: column, end: column },
    line: { group: 7, index: k, spans, startNode: k + 1, endNode: k + 2, lineName: 'V7' },
  };
}

const lineAt = (at: number) => {
  const demands = [0, 1, 2].map((k) => span(k, 3, 180, 120, at));
  const rows = demands.map((d) => beamRow(d, ctx as never, undefined, fmt));
  const line = beamLine(rows, ctx as never, undefined, fmt);
  const inLine = rows.map((r, k) => beamRow(r.demand, ctx as never, line.spanAdopted[k]!, fmt));
  return { demands, line, inLine };
};

describe('a combination station between the named sections of a span in a line', () => {
  it('counts the span bars that run past it, as the line envelope does', () => {
    const at = 9;
    const { demands, line, inLine } = lineAt(at);
    for (const k of [0, 1, 2]) {
      const sa = line.spanAdopted[k]!, d = demands[k]!;
      const x = d.env![at]!.x;
      expect(x).not.toBeCloseTo(d.span.x, 6);
      const env = line.envelope[k * (n + 1) + at]!;
      expect(env.pos).toBeCloseTo(d.env![at]!.pos, 9);
      const row = inLine[k]!.combos.rows.find((r) => r.combo === 'U')!;
      expect(row.ratio).toBeCloseTo(env.pos / env.phiPos, 9);
      const recorded = sa.stations?.find((s) => Math.abs(s.x - x) < 1e-9);
      expect(groupsArea(recorded!.bottom)).toBeGreaterThan(groupsArea(sa.bottom) + 1e-6);
    }
  });

  it('lays the same bottom run as a line whose combinations act only at the named sections', () => {
    expect(lineAt(9).line.adopted.bottom).toEqual(lineAt(n / 2).line.adopted.bottom);
  });

  it('counts no bar past where it is developed: never more than the bars that act there', () => {
    const { demands, line } = lineAt(9);
    for (const k of [0, 1, 2]) {
      const sa = line.spanAdopted[k]!, d = demands[k]!;
      for (const s of sa.stations ?? []) {
        const actsBottom = line.bars.filter((b) => b.runs.some((r) => r.face === 'bottom' && s.x + spanStart(line, k) >= r.from - 1e-9 && s.x + spanStart(line, k) <= r.to + 1e-9));
        expect(groupsArea(s.bottom)).toBeLessThanOrEqual(groupsArea(actsBottom.map((b) => b.bars)) + 1e-9);
        expect(s.x).toBeGreaterThan(d.start.x);
      }
    }
  });

  it('credits a bar crossing a station inside its development length only for the share it has developed', () => {
    let partial = 0;
    for (let at = 1; at < n; at++) {
      if (at === n / 2) continue;
      const { line } = lineAt(at);
      for (const k of [0, 1, 2]) {
        for (const s of line.spanAdopted[k]!.stations ?? []) {
          const xl = spanStart(line, k) + s.x;
          const acting = line.bars.filter((b) => barActsAt(b, 'bottom', xl));
          const layer = { count: acting.reduce((m, b) => m + b.bars.count, 0), width: 0.25 };
          let expected = 0, full = 0, hookedShort = false;
          for (const b of acting) {
            const ld = CIRSOC_LINE.development(ctx as never, b.bars.dia, false, 0.5, layer);
            const share = Math.min(1, b.hooks[0] ? 1 : (xl - b.from) / ld, b.hooks[1] ? 1 : (b.to - xl) / ld);
            if ((b.hooks[0] && xl - b.from < ld) || (b.hooks[1] && b.to - xl < ld)) hookedShort = true;
            full += b.bars.count * barArea(b.bars.dia);
            expected += share > 1e-3 ? b.bars.count * share * barArea(b.bars.dia) : 0;
          }
          if (hookedShort || expected >= full - 1e-9) continue;
          partial++;
          expect(groupsArea(s.bottom)).toBeCloseTo(expected, 6);
          expect(groupsArea(s.bottom)).toBeLessThan(full - 1e-6);
        }
      }
    }
    expect(partial).toBeGreaterThan(0);
  });

  it('keeps the named sections on their own cage', () => {
    const { demands, line, inLine } = lineAt(n / 2);
    for (const k of [0, 1, 2]) {
      expect(line.spanAdopted[k]!.stations).toBeUndefined();
      const env = line.envelope[k * (n + 1) + n / 2]!;
      const row = inLine[k]!.combos.rows.find((r) => r.combo === 'U')!;
      const flex = inLine[k]!.flexure.find((f) => f.section === 'span' && f.sign === 'pos')!;
      expect(row.ratio).toBeCloseTo(demands[k]!.span.pos.value / flex.phiMn, 9);
      expect(env.phiPos).toBeGreaterThan(0);
    }
  });
});

describe('a span row reading the bars recorded at a station', () => {
  it('gives the hand-checked capacity of 4 Ø16 where only 2 Ø16 run through', () => {
    const d = span(0, 1, 0, 120, 9);
    const x = d.env![9]!.x, m = 100;
    d.combos = [{ ...d.combos[0]!, stations: [{ x, m, n: 0, v: 0, t: 0, shear: false }] }];
    const none = [{ count: 0, dia: 10 }];
    const adopted = { bottom: [{ count: 2, dia: 16 }], top: none, stirrups: { dia: 8, legs: 2, spacing: 0.15 }, stations: [{ x, bottom: [{ count: 4, dia: 16 }], top: none }] };
    const row = beamRow(d, ctx as never, adopted, fmt);
    const As = 4 * Math.PI * 0.016 ** 2 / 4, fy = 420, fc = 25, b = 0.25;
    const depth = 0.5 - (0.03 + 0.008 + 0.016 / 2);
    const a = (As * fy) / (0.85 * fc * b), c = a / 0.85;
    expect(0.003 * (depth - c) / c).toBeGreaterThan(0.005);
    const phiMn = 0.9 * As * fy * (depth - a / 2) * 1e3;
    expect(phiMn).toBeCloseTo(128.34, 1);
    expect(row.combos.rows.find((r) => r.combo === 'U')!.ratio).toBeCloseTo(m / phiMn, 3);
  });
});

function spanStart(line: ReturnType<typeof beamLine>, k: number): number {
  return line.envelope[k * (n + 1)]!.x;
}
