import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { slabPlan, type PlanBeam } from '../slab-plan';
import type { SlabPlanCheck } from '../slab-plan';
import { rulesFor } from '../codes';
import { standardHook } from '../../codes/cirsoc201/bar-geometry';
import type { SlabPackage } from '../slab-plan';

const coarse = vi.hoisted(() => ({ where: '', across: NaN, along: NaN }));
vi.mock('../slab-corner-integrity', async (orig) => {
  const m = await orig<typeof import('../slab-corner-integrity')>();
  return {
    ...m,
    stripCheck: (...a: Parameters<typeof m.stripCheck>): SlabPlanCheck => {
      const r = m.stripCheck(...a);
      const hit = a[1] === 'top' && a[5] === coarse.where && (Number.isNaN(coarse.across) || Math.abs(a[4] - coarse.across) < 1e-9) && (Number.isNaN(coarse.along) || Math.abs(a[3] - coarse.along) < 1e-9);
      return hit ? { ...r, provided: r.provided * 3, spacing: r.sMax * 2, ok: false } : r;
    },
  };
});

const f = makeFmt('.');

const hookRise = (dia: number) => { const k = standardHook(dia, 90, 'longitudinal'); return k.centrelineRadius + k.extension; };
const unfittedHooksOnly = (p: { packages: readonly SlabPackage[] }, h: number, cover: number) => {
  const short = p.packages.filter((pk) => pk.anchor && !pk.anchor.ok);
  for (const pk of short) expect([pk.anchor!.hook, pk.anchor!.needed <= pk.anchor!.available + 1e-9, cover + pk.bars.dia / 2000 + hookRise(pk.bars.dia) > h - cover], pk.mark).toEqual([false, true, true]);
  return short;
};
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [6, 8, 10, 12, 16] };
const rules = rulesFor('cirsoc201-2025');
const demand = (key: string, x0: number, x1: number, y0: number, y1: number, m: [number, number, number, number], o: Partial<SlabDemand> = {}): SlabDemand => ({
  key, name: key, level: 'N1', lx: x1 - x0, ly: y1 - y0, h: 0.15, bounds: { x0, x1, y0, y1, z: 3 },
  m: { bottomX: { value: m[0] }, bottomY: { value: m[1] }, topX: { value: m[2] }, topY: { value: m[3] } }, ...o,
});
const beam = (x1: number, y1: number, x2: number, y2: number, b = 0.2): PlanBeam => ({ x1, y1, x2, y2, b, kind: 'beam' });
const box = (x0: number, x1: number, y0: number, y1: number, b = 0.2): PlanBeam[] => [beam(x0, y0, x1, y0, b), beam(x0, y1, x1, y1, b), beam(x0, y0, x0, y1, b), beam(x1, y0, x1, y1, b)];

const threePanels = () => {
  const ds = [demand('A', 0, 4, 0, 5, [8, 5, 8, 6]), demand('B', 4, 8, 0, 2.5, [8, 5, 8, 6]), demand('C', 4, 8, 2.5, 5, [8, 5, 25, 6])];
  const beams = [beam(0, 0, 8, 0), beam(0, 5, 8, 5), beam(0, 0, 0, 5), beam(4, 0, 4, 5), beam(8, 0, 8, 5), beam(4, 2.5, 8, 2.5)];
  return slabPlan('N1', ds.map((d) => rules.slabRow(d, ctx, undefined, f)), { level: 'N1', beams, columns: [] }, { ...ctx, bent: false });
};
const fieldPanel = () => {
  const field = [{ x: 2, y: 2.5, topX: 18, topY: 0 }, { x: 1, y: 1, topX: 15, topY: 0 }];
  const rows = [demand('A', 0, 4, 0, 5, [8, 5, 20, 6], { topField: field })].map((d) => rules.slabRow(d, ctx, undefined, f));
  return slabPlan('N1', rows, { level: 'N1', beams: box(0, 4, 0, 5), columns: [] }, { ...ctx, bent: false });
};

describe('a slab plan keeps the failing sample of a support or field check', () => {
  beforeEach(() => { coarse.where = ''; coarse.across = NaN; coarse.along = NaN; });

  it('passes the support with three samples when none fails', () => {
    const p = threePanels();
    const x3 = p.checks.filter((c) => c.where === 'X3');
    expect(x3).toHaveLength(1);
    expect(x3[0]!.ok).toBe(true);
    expect(p.checks.every((c) => c.ok)).toBe(true);
    expect(unfittedHooksOnly(p, 0.15, ctx.cover).length).toBeGreaterThan(0);
    expect(p.ok).toBe(false);
  });

  for (const across of [1.25, 2.5, 3.75]) {
    it(`fails the support when its sample at ${across} m has more steel but too wide a spacing`, () => {
      coarse.where = 'X3'; coarse.across = across;
      const p = threePanels();
      const x3 = p.checks.filter((c) => c.where === 'X3');
      expect(x3).toHaveLength(1);
      expect(x3[0]!.ok).toBe(false);
      expect(x3[0]!.spacing).toBeGreaterThan(x3[0]!.sMax);
      expect(p.ok).toBe(false);
    });
  }

  it('passes the field when both samples pass', () => {
    const p = fieldPanel();
    const field = p.checks.filter((c) => c.where === 'A' && c.layer === 'top' && c.dir === 'x' && !c.kind);
    expect(field).toHaveLength(1);
    expect(field[0]!.ok).toBe(true);
    expect(p.checks.every((c) => c.ok)).toBe(true);
    expect(unfittedHooksOnly(p, 0.15, ctx.cover).length).toBeGreaterThan(0);
    expect(p.ok).toBe(false);
  });

  for (const along of [1, 2]) {
    it(`fails the field when its sample at x = ${along} m has the larger ratio but too wide a spacing`, () => {
      coarse.where = 'A'; coarse.along = along; coarse.across = along === 1 ? 1 : 2.5;
      const p = fieldPanel();
      const field = p.checks.filter((c) => c.where === 'A' && c.layer === 'top' && c.dir === 'x' && !c.kind);
      expect(field).toHaveLength(1);
      expect(field[0]!.ok).toBe(false);
      expect(p.ok).toBe(false);
    });
  }
});
