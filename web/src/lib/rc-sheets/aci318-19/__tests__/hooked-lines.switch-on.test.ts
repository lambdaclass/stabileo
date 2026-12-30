import { describe, expect, it } from 'vitest';
import type { BeamContext, BeamDemand, SectionEnv } from '../../beam-row';
import type { LineAdopted } from '../../beam-line';
import type { SlabDemand } from '../../slab-row';
import { ACI_SLAB_PLAN, slabPlan, type PlanBeam } from '../../slab-plan';
import { rulesFor } from '../../codes';
import { makeFmt } from '../../format';
import { aciHook } from '../hook';

const f = makeFmt('.');
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const L = 5, M = 65;
const demand = (b: number, post: number): BeamDemand => {
  const end = { kind: 'column' as const, half: post / 2 }, column = { b: post, h: post };
  const at = (x: number) => { const s = 1 - (2 * x / L - 1) ** 2; return { x, pos: Math.max(0, 1.6 * M * s - M), neg: Math.max(0, M - 1.6 * M * s), v: 75 * Math.abs(1 - 2 * x / L) }; };
  return {
    key: 'beam:1:0', name: 'V19', length: L, b, h: 0.5, start: env(0, 0, M), span: env(L / 2, 0.6 * M, 0), end: env(L, 0, M),
    negAny: { value: M }, nNegAny: 0, vu: { value: 75 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: -M, mSpan: 0.6 * M, mEnd: -M, mPos: 0.6 * M, mNeg: M, nStart: 0, nSpan: 0, nEnd: 0, v: 75, nV: 0, t: 0 }],
    env: Array.from({ length: 33 }, (_, i) => at((i / 32) * L)), line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V19' },
    ends: { start: end, end }, posts: { start: column, end: column }, supportHalf: { start: post / 2, end: post / 2 },
  } as never;
};
const ctx: BeamContext = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' };
const line = (code: 'aci318-19' | 'cirsoc201-2025', b: number, post: number, adopted?: LineAdopted) => {
  const rules = rulesFor(code);
  return rules.beamLine([rules.beamRow(demand(b, post), ctx, undefined, f)], ctx, adopted, f);
};
const crowded: LineAdopted = { bottom: { count: 2, dia: 16 }, top: { count: 2, dia: 10 }, supportTop: [{ count: 2, dia: 16 }, { count: 2, dia: 16 }], spanBottom: [{ count: 0, dia: 16 }], stirrups: [{ dia: 8, legs: 2, spacing: 0.2 }] };
const label = 'rcSheets.v.lineEndAnchor';

describe('the hooks of a beam at its end columns under ACI 318-19', () => {
  it('read the bars beside them and the concrete to the side of the column', () => {
    for (const [b, post] of [[0.3, 0.35], [0.3, 0.5], [0.25, 0.35]] as const) {
      const l = line('aci318-19', b, post, crowded), side = 0.038 + (post - b) / 2;
      const need = (dia: number, n: number) => aciHook(ctx.mat, dia, { pitch: (b - 0.076 - dia / 1000) / (n - 1), side, core: true });
      for (const x of l.bars.filter((y) => y.hooks[0] && y.kind !== 'bent')) expect(x.hookNeed![0]).toBeCloseTo(need(x.bars.dia, x.face === 'top' ? 4 : 2), 12);
      expect(l.anchorage.find((a) => a.dia === 16)!.ldh).toBeCloseTo(need(16, 4), 12);
    }
  });

  it('Ø16 among four in a 30 cm web do not hold in a 35 cm column, which CIRSOC 201-25 lets them', () => {
    const failing = (code: 'aci318-19' | 'cirsoc201-2025') => line(code, 0.3, 0.35, crowded).verifications.filter((v) => !v.ok).map((v) => v.label);
    expect(failing('aci318-19')).toContain(label);
    expect(line('cirsoc201-2025', 0.3, 0.35, crowded).bars.every((b) => b.hookNeed === undefined)).toBe(true);
  });

  it('the proposal takes bars that hold there', () => {
    for (const [b, post] of [[0.3, 0.35], [0.25, 0.35], [0.3, 0.5]] as const) {
      const l = line('aci318-19', b, post);
      expect(l.verifications.filter((v) => !v.ok).map((v) => v.label), `${b} ${post}`).toEqual([]);
      for (const x of l.bars) for (const i of [0, 1] as const) if (x.hooks[i]) expect(x.hookNeed![i]!).toBeLessThanOrEqual(post - 0.03);
    }
  });
});

describe('the hooks of a slab at its edge beams under ACI 318-19', () => {
  it('read the spacing of its bars', () => {
    const slab = { mat: ctx.mat, cover: 0.02, diameters: [10, 12, 16] };
    const d: SlabDemand = { key: 'A', name: 'A', level: 'N1', lx: 4, ly: 5, h: 0.2, bounds: { x0: 0, x1: 4, y0: 0, y1: 5, z: 3 }, m: { bottomX: { value: 60 }, bottomY: { value: 20 }, topX: { value: 60 }, topY: { value: 20 } } };
    const beam = (x1: number, y1: number, x2: number, y2: number): PlanBeam => ({ x1, y1, x2, y2, b: 0.3, kind: 'beam' });
    const row = rulesFor('aci318-19').slabRow(d, slab, undefined, f);
    const p = slabPlan('N1', [row], { level: 'N1', beams: [beam(0, 0, 0, 5), beam(4, 0, 4, 5), beam(0, 0, 4, 0), beam(0, 5, 4, 5)], columns: [] }, { ...slab, bent: false }, ACI_SLAB_PLAN);
    const edges = p.packages.filter((k) => k.anchor);
    expect(edges.length).toBeGreaterThan(0);
    for (const k of edges) expect(k.anchor!.needed).toBeCloseTo(aciHook(ctx.mat, k.bars.dia, { pitch: k.bars.spacing, side: Infinity }), 12);
    for (const a of p.anchorage) expect(a.ldh).toBeCloseTo(aciHook(ctx.mat, a.dia, { pitch: Math.min(...p.packages.filter((k) => k.bars.dia === a.dia).map((k) => k.bars.spacing)), side: Infinity }), 12);
  });
});
