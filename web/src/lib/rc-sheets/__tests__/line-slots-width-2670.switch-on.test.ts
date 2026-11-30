import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import { beamRow, type BeamDemand, type SectionEnv } from '../beam-row';
import { beamLine, type LineLayout } from '../beam-line';
import { lineSlots } from '../rebar-3d-lines';

const fmt = makeFmt('.');
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const c = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [12, 16, 20, 25], torsion: 'equilibrium' as const };

function line(widths: number[], lengths: number[]): LineLayout {
  const n = widths.length;
  const rows = widths.map((b, k) => {
    const L = lengths[k]!, w = 60;
    const st = Array.from({ length: 13 }, (_, i) => { const x = (i / 12) * L, m = (w * x * (L - x)) / 2 - (w * L * L) / 12; return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: Math.abs(w * (L / 2 - x)) + 20 }; });
    const d = {
      key: `beam:3:${k}`, name: `V3-${k + 1}`, level: 'N1', length: L, b, h: 0.6,
      start: env(0, 0, st[0]!.neg), span: env(L / 2, st[6]!.pos, 0), end: env(L, 0, st[12]!.neg), negAny: { value: st[0]!.neg }, nNegAny: 0, vu: { value: w * L / 2 + 20 }, nAtV: 0, tu: { value: 0 }, combos: [], env: st,
      supportHalf: { start: 0.15, end: 0.15 }, ends: { start: { kind: 'column', half: 0.15 }, end: { kind: 'column', half: 0.15 } },
      posts: { start: { name: `C${k + 1}`, b: 0.3, h: 0.3 }, end: { name: `C${k + 2}`, b: 0.3, h: 0.3 } },
      line: { group: 3, index: k, spans: n, startNode: k + 1, endNode: k + 2, lineName: 'V3' },
    } as BeamDemand;
    return beamRow(d, c as never, undefined, fmt);
  });
  return beamLine(rows, c as never, undefined, fmt);
}

const inside = (l: LineLayout) => {
  const out: string[] = [];
  for (const [bar, places] of lineSlots(l)) {
    if (bar.kind !== 'continuous') continue;
    for (const s of l.spans) for (const p of places) {
      const limit = s.b / 2 - l.cover - bar.bars.dia / 2000;
      if (Math.abs(p.s) > limit + 1e-9) out.push(`${bar.face} bar at ${p.s.toFixed(4)} outside ±${limit.toFixed(4)} of a ${s.b} m span`);
    }
  }
  return out;
};

describe('a line\'s continuous bars in 3D', () => {
  it.skip('known wrong result: #2670 lie inside every span they run through when the widths change along the line', () => {
    const l = line([0.6, 0.3], [6, 3]);
    expect(new Set(l.spans.map((s) => s.b))).toEqual(new Set([0.6, 0.3]));
    expect(l.bars.some((b) => b.kind === 'continuous')).toBe(true);
    expect(inside(l)).toEqual([]);
  });

  it('keep their places in a line of one width', () => {
    const l = line([0.3, 0.3], [5, 5]);
    expect(inside(l)).toEqual([]);
    const cont = [...lineSlots(l)].filter(([b]) => b.kind === 'continuous');
    for (const [b, places] of cont) expect(Math.max(...places.map((p) => Math.abs(p.s)))).toBeCloseTo(0.15 - l.cover - l.spanAdopted[0]!.stirrups.dia / 1000 - b.bars.dia / 2000, 9);
  });
});
