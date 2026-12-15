import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { barPositions, slabPlan, type PlanBeam, type SlabPackage } from '../slab-plan';
import { stripCheck } from '../slab-corner-integrity';
import { rulesFor } from '../codes';
import { SHEET_CODE_LIST } from '../types';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [6, 8, 10, 12, 16] };
const demand = (key: string, x0: number, x1: number, y0: number, y1: number, m: [number, number, number, number]): SlabDemand => ({
  key, name: key, level: 'N1', lx: x1 - x0, ly: y1 - y0, h: 0.15, bounds: { x0, x1, y0, y1, z: 3 },
  m: { bottomX: { value: m[0] }, bottomY: { value: m[1] }, topX: { value: m[2] }, topY: { value: m[3] } },
});
const beam = (x1: number, y1: number, x2: number, y2: number): PlanBeam => ({ x1, y1, x2, y2, b: 0.2, kind: 'beam' });
const frame = (xs: number[], ys: number[]): PlanBeam[] => [
  ...ys.map((y) => beam(xs[0]!, y, xs[xs.length - 1]!, y)),
  ...xs.map((x) => beam(x, ys[0]!, x, ys[ys.length - 1]!)),
];
const rules = rulesFor('cirsoc201-2025');
const twoPanels = (bent: boolean) => {
  const rows = [demand('A', 0, 4, 0, 5, [8, 5, 12, 6]), demand('B', 4, 9, 0, 5, [10, 6, 14, 7])].map((d) => rules.slabRow(d, ctx, undefined, f));
  return { rows, plan: slabPlan('N1', rows, { level: 'N1', beams: frame([0, 4, 9], [0, 5]), columns: [] }, { ...ctx, bent }) };
};

const pkg = (over: Partial<SlabPackage>): SlabPackage => ({
  id: 'p', mark: '1', layer: 'bottom', dir: 'x', kind: 'span', bars: { dia: 10, spacing: 0.4 }, count: 13, from: 0, to: 5,
  band: { from: 0, to: 5 }, shape: { pts: [[0, 0], [5, 0]], mandrel: 0.04, dia: 10 }, length: 5, weight: 0,
  runs: [{ face: 'bottom', from: 0, to: 5 }], panels: ['A'], reach: [], ...over,
});

const bottomAcross = (pks: readonly SlabPackage[], at: number) =>
  pks.filter((pk) => pk.dir === 'x' && pk.runs.some((r) => r.face === 'bottom' && at >= r.from && at <= r.to)).flatMap((pk) => barPositions(pk)).sort((a, b) => a - b);

describe('bars of two packages on one strip', () => {
  it('a straight and a bent package laid together alternate across the strip, at the panel mesh spacing', () => {
    const { rows, plan } = twoPanels(true);
    const s = rows[0]!.adopted.bottomX.spacing;
    expect(plan.packages.some((pk) => pk.kind === 'bent' && pk.dir === 'x' && pk.panels[0] === 'A')).toBe(true);
    const ys = bottomAcross(plan.packages.filter((pk) => pk.panels[0] === 'A'), 2);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i]! - ys[i - 1]!).toBeGreaterThan(0.01);
      expect(ys[i]! - ys[i - 1]!).toBeLessThanOrEqual(s + 1e-9);
    }
    expect(ys[0]!).toBeGreaterThanOrEqual(0);
    expect(ys[ys.length - 1]!).toBeLessThanOrEqual(5);
  });

  it('each package keeps its bars inside its strip', () => {
    const { plan } = twoPanels(true);
    for (const pk of plan.packages) for (const v of barPositions(pk)) {
      expect(v).toBeGreaterThanOrEqual(pk.band.from - 1e-9);
      expect(v).toBeLessThanOrEqual(pk.band.to + 1e-9);
    }
  });

  it('the bottom field check reports the gap the bars actually leave', () => {
    const { rows, plan } = twoPanels(true);
    const c = plan.checks.find((x) => x.layer === 'bottom' && x.dir === 'x' && x.where === 'A')!;
    expect(c.spacing).toBeCloseTo(rows[0]!.adopted.bottomX.spacing, 9);
  });

  it('two packages whose bars coincide are spaced at their own spacing, and fail a smaller limit', () => {
    const c = stripCheck([pkg({}), pkg({ id: 'q' })], 'bottom', 'x', 2, 2.5, 'A', 0, 0.3);
    expect(c.spacing).toBeCloseTo(0.4, 9);
    expect(c.ok).toBe(false);
  });

  it('two packages staggered by half their spacing are spaced at half of it', () => {
    const c = stripCheck([pkg({}), pkg({ id: 'q', stagger: 0.2, count: 12 })], 'bottom', 'x', 2, 2.5, 'A', 0, 0.3);
    expect(c.spacing).toBeCloseTo(0.2, 9);
    expect(c.ok).toBe(true);
  });

  it('one package is spaced at its spacing', () => {
    const c = stripCheck([pkg({})], 'bottom', 'x', 2, 2.5, 'A', 0, 0.4);
    expect(c.spacing).toBeCloseTo(0.4, 9);
    expect(c.ok).toBe(true);
  });

  it('over every support, under every code, with bent bars or not, the top bars laid leave no gap wider than the support check allows', () => {
    for (const code of SHEET_CODE_LIST) for (const bent of [false, true]) {
      const r = rulesFor(code);
      const rows = [demand('A', 0, 4, 0, 5, [8, 5, 12, 6]), demand('B', 4, 9, 0, 5, [10, 6, 14, 7])].map((d) => r.slabRow(d, ctx, undefined, f));
      const p = slabPlan('N1', rows, { level: 'N1', beams: frame([0, 4, 9], [0, 5]), columns: [] }, { ...ctx, bent }, r.slabPlan);
      for (const s of p.supports) {
        const c = p.checks.find((x) => x.where === s.id);
        if (!c) continue;
        const at = s.at;
        const ys = [...new Set(p.packages.filter((pk) => pk.dir === s.dir && pk.runs.some((q) => q.face === 'top' && at >= q.from && at <= q.to))
          .flatMap((pk) => barPositions(pk)).filter((v) => v >= s.from && v <= s.to).map((v) => Math.round(v * 1e6)))].sort((u, v) => u - v);
        expect(ys.length, `${code} ${bent} ${s.id}`).toBeGreaterThan(1);
        const widest = Math.max(...ys.slice(1).map((v, i) => (v - ys[i]!) / 1e6));
        expect(widest, `${code} ${bent} ${s.id}`).toBeLessThanOrEqual(c.sMax + 1e-6);
      }
    }
  });

  it('without bent bars the mesh is laid at its spacing', () => {
    const { rows, plan } = twoPanels(false);
    const c = plan.checks.find((x) => x.layer === 'bottom' && x.dir === 'x' && x.where === 'A')!;
    expect(c.spacing).toBeCloseTo(rows[0]!.adopted.bottomX.spacing, 9);
    expect(c.ok).toBe(true);
  });
});
