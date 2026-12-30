import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { rulesFor } from '../codes';
import { columnBars, type ColumnDemand, type ColumnRow } from '../column-row';
import { makeFmt } from '../format';
import { axialCurve, columnCapacity, momentContour, pierCapacity, wallCapacity, worstState, type Capacity } from '../interaction';
import { checkPier, pierBars } from '../pier-design';
import { recognizePiers, type PierColumn, type PierWall } from '../piers';
import type { ColumnAdopted, ForceState, SheetCode, WallAdopted } from '../types';
import { wallVerticalBars } from '../wall-member';
import type { WallDemand, WallRow } from '../wall-row';

const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'tcvn5574-2018', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'ntc-concreto-2023', 'bnbc2020-concrete', 'sni2847-2019'];
const EC2: SheetCode[] = ['en1992-1-1', 'bs-en1992-1-1'];
const RUNS = { numRuns: 12, seed: 20261227 };

type Load = { n: number; mx: number; my: number };
const mat = { fc: 25, fy: 420 };
const demand = (b: number, h: number, loads: readonly Load[]): ColumnDemand => ({
  key: 'column:1:0', name: 'C1', b, h, length: 3, lu: 2.6, psiTop: 1, psiBot: 1,
  cases: loads.map((l, i) => ({ combo: `U${i}`, pu: l.n, mxTop: l.mx, mxBot: l.mx, myTop: l.my, myBot: l.my, vx: 5, vy: 5 })),
});
const layout = (corner: number, nx: number, ny: number): ColumnAdopted => ({ corner, nx, dx: 16, ny, dy: 16, tieDia: 8, tieSpacing: 0.15 });
const column = (code: SheetCode, b: number, h: number, loads: readonly Load[], a = layout(20, 1, 1)): ColumnRow =>
  rulesFor(code).columnRow(demand(b, h, loads), { mat, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] }, a, fmt);
const wall = (code: SheetCode, loads: readonly Load[], adopted?: WallAdopted): WallRow => {
  const d: WallDemand = { key: 'wall:1', name: 'M1', length: 3, height: 3, thickness: 0.25, combos: loads.map((l, i) => ({ combo: `U${i}`, pu: l.n, mu: l.my, vu: 20, muV: 0, muH: 0 })) };
  return rulesFor(code).wallRow(d, { mat, cover: 0.025, barDia: 12, diameters: [12, 16, 20, 25] }, adopted, fmt);
};
const states = (r: { combos: { rows: Array<{ state?: ForceState }> } }): ForceState[] => r.combos.rows.map((x) => x.state!);

function using<T>(c: Capacity | null, f: (c: Capacity) => T): T {
  expect(c).not.toBeNull();
  try { return f(c!); } finally { c!.free?.(); }
}

/** What the drawing says of a point: 1 on the curve, past it above 1. */
const drawn = (c: Capacity, s: ForceState): number => {
  const m = Math.hypot(s.mx, s.my), cap = c.along(s.n, s.mx, s.my);
  return cap === null ? Infinity : cap > 1e-9 ? m / cap : Infinity;
};

const sectionArb = fc.record({
  b: fc.integer({ min: 6, max: 14 }).map((k) => k * 0.05), h: fc.integer({ min: 6, max: 14 }).map((k) => k * 0.05),
  corner: fc.constantFrom(16, 20, 25), nx: fc.integer({ min: 0, max: 3 }), ny: fc.integer({ min: 0, max: 3 }),
});
/** The axial force as a share of the gross section's crushing load, the moments of the axial force's own scale. */
const share = (min: number, max: number) => fc.integer({ min, max }).noBias().map((k) => k / 1000);
const loadArb = fc.record({ n: share(-50, 700), mx: share(-110, 110), my: share(-110, 110) });
const scaled = (b: number, h: number, l: Load): Load => { const p = b * h * mat.fc * 1000; return { n: l.n * p, mx: l.mx * p * h, my: l.my * p * b }; };

describe('the interaction diagram and the check read the same capacity', () => {
  it.each(CODES)('%s: a column combination lies inside the contour exactly when its ratio is at most 1', (code) => {
    let inside = 0, outside = 0;
    fc.assert(fc.property(sectionArb, fc.array(loadArb, { minLength: 1, maxLength: 5 }), (s, ls) => {
      const r = column(code, s.b, s.h, ls.map((l) => scaled(s.b, s.h, l)), layout(s.corner, s.nx, s.ny));
      using(columnCapacity(r, code), (c) => {
        for (const st of states(r)) {
          const u = drawn(c, st);
          if (st.ratio > 1) outside++; else inside++;
          if (Math.abs(st.ratio - 1) > 5e-3) expect(u <= 1, `${JSON.stringify(st)} drawn ${u}`).toBe(st.ratio <= 1);
          if (!EC2.includes(code) && Number.isFinite(u) && Math.hypot(st.mx, st.my) > 1) expect(u / st.ratio).toBeCloseTo(1, 2);
        }
      });
    }), RUNS);
    expect(inside).toBeGreaterThan(5);
    expect(outside).toBeGreaterThan(5);
  });

  it.each(CODES)('%s: a wall combination reads on its curve the ratio its row gives it', (code) => {
    let read = 0;
    fc.assert(fc.property(fc.array(loadArb, { minLength: 1, maxLength: 5 }), fc.constantFrom(0, 2, 4), (ls, count) => {
      const adopted: WallAdopted = { curtains: 2, vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, ...(count ? { boundary: { count, diameter: 16 } } : {}) } as WallAdopted;
      const r = wall(code, ls.map((l) => scaled(3, 0.25, { ...l, mx: 0 })), adopted);
      using(wallCapacity(r, code), (c) => {
        for (const st of states(r)) {
          if (Math.abs(st.my) < 1) continue;
          const u = drawn(c, st);
          read++;
          if (Number.isFinite(u) && Number.isFinite(st.ratio)) expect(u / st.ratio, JSON.stringify(st)).toBeCloseTo(1, 3);
          else expect(u > 1 && st.ratio > 1, `${JSON.stringify(st)} drawn ${u}`).toBe(true);
        }
      });
    }), RUNS);
    expect(read).toBeGreaterThan(10);
  });

  it.each(CODES)('%s: the contour meets the axes on the two uniaxial curves', (code) => {
    const r = column(code, 0.3, 0.6, [{ n: 600, mx: 40, my: 20 }], layout(20, 1, 2));
    using(columnCapacity(r, code), (c) => {
      for (const share of [0.05, 0.3, 0.6]) {
        const n = share * c.limits.max, pts = momentContour(c, n);
        expect(pts[0]!.mx).toBeCloseTo(c.along(n, 1, 0)!, 6);
        expect(pts[0]!.my).toBeCloseTo(0, 6);
        expect(pts.at(-1)!.my).toBeCloseTo(c.along(n, 0, 1)!, 6);
        expect(pts.at(-1)!.mx).toBeCloseTo(0, 6);
        for (const p of pts) {
          expect(p.mx).toBeLessThanOrEqual(pts[0]!.mx * 1.001);
          expect(p.my).toBeLessThanOrEqual(pts.at(-1)!.my * 1.001);
          expect(p.mx / pts[0]!.mx + p.my / pts.at(-1)!.my).toBeGreaterThan(0.99);
        }
      }
    });
  });

  it.each(CODES)('%s: a curve runs from pure tension to the axial cap, closed on the axis and never negative', (code) => {
    const r = column(code, 0.4, 0.4, [{ n: 600, mx: 40, my: 20 }]);
    using(columnCapacity(r, code), (c) => {
      expect(c.limits.min).toBeLessThan(0);
      expect(c.limits.max).toBeGreaterThan(0);
      const pts = axialCurve(c, 1, 0);
      expect(pts.length).toBeGreaterThan(40);
      expect(pts[0]).toEqual({ m: 0, n: c.limits.min });
      expect(pts.at(-1)).toEqual({ m: 0, n: c.limits.max });
      for (let i = 1; i < pts.length; i++) { expect(pts[i]!.n).toBeGreaterThanOrEqual(pts[i - 1]!.n); expect(pts[i]!.m).toBeGreaterThanOrEqual(0); }
      expect(c.along(c.limits.max * 1.01, 1, 0)).toBeNull();
      expect(c.along(c.limits.min * 1.01, 1, 0)).toBeNull();
      const square = axialCurve(c, 0, 1);
      pts.forEach((p, i) => expect(square[i]!.m).toBeCloseTo(p.m, 3));
    });
  });
});

describe('the curve against a calculation by hand', () => {
  const Ast = 4 * Math.PI * 0.0125 ** 2, Ag = 0.16, half = Ast / 2;
  const square = (code: SheetCode) => column(code, 0.4, 0.4, [{ n: 600, mx: 40, my: 0 }], layout(25, 0, 0));
  /** The corner bars where the tie's bend leaves them. */
  const dt = 0.2 + Math.max(...columnBars({ b: 0.4, h: 0.4 }, layout(25, 0, 0), { cover: 0.03 }).map((p) => p.y)), d1 = 0.4 - dt;

  it('ACI 318-19: the axial cap of §22.4.2 with φ = 0,65, pure tension with 0,90 and the balanced point', () => {
    using(columnCapacity(square('aci318-19'), 'aci318-19'), (c) => {
      expect(c.limits.max).toBeCloseTo(0.65 * 0.8 * (0.85 * 25 * (Ag - Ast) + 420 * Ast) * 1000, 0);
      expect(c.limits.min).toBeCloseTo(-0.9 * 420 * Ast * 1000, 0);
      const cb = (0.003 / (0.003 + 420 / 200000)) * dt, a = 0.85 * cb;
      const fs1 = Math.min(420, 0.003 * (1 - d1 / cb) * 200000) - 0.85 * 25;
      const Cc = 0.85 * 25 * a * 0.4 * 1000, Cs = half * fs1 * 1000, T = half * 420 * 1000;
      const phiPn = 0.65 * (Cc + Cs - T), phiMn = 0.65 * (Cc * (0.2 - a / 2) + Cs * (0.2 - d1) + T * (dt - 0.2));
      expect(c.along(phiPn, 1, 0)! / phiMn).toBeCloseTo(1, 3);
    });
  });

  it('EN 1992-1-1: the squash load with the steel at εc3 and the moment at a chosen neutral axis', () => {
    const fcd = columnFcd(), fyd = 420 / 1.15;
    using(columnCapacity(square('en1992-1-1'), 'en1992-1-1'), (c) => {
      expect(c.limits.max / ((fcd * (Ag - Ast) + Math.min(fyd, 0.00175 * 200000) * Ast) * 1000)).toBeCloseTo(1, 2);
      expect(c.limits.min).toBeCloseTo(-fyd * Ast * 1000, 0);
      const x = 0.2, y = 0.8 * x, es1 = 0.0035 * (1 - d1 / x), es2 = 0.0035 * (dt / x - 1);
      const F1 = half * (Math.min(fyd, es1 * 200000) - fcd) * 1000, F2 = half * Math.min(fyd, es2 * 200000) * 1000, Fc = fcd * y * 0.4 * 1000;
      const N = Fc + F1 - F2, M = Fc * (0.2 - y / 2) + F1 * (0.2 - d1) + F2 * (dt - 0.2);
      expect(c.along(N, 1, 0)! / M).toBeCloseTo(1, 3);
    });
  });

  function columnFcd(): number {
    const as0 = columnCapacity(square('en1992-1-1'), 'en1992-1-1')!;
    const steel = Math.min(420 / 1.15, 350) * Ast * 1000, fcd = (as0.limits.max - steel) / ((Ag - Ast) * 1000);
    const exact = [25 / 1.5, (0.85 * 25) / 1.5].find((v) => Math.abs(v - fcd) < 0.05);
    expect(exact).toBeDefined();
    return exact!;
  }
});

describe('the section at the ends of its range', () => {
  it('reads a moment in no direction as the least of its two planes', () => {
    for (const code of CODES) {
      const m = using(columnCapacity(column(code, 0.3, 0.5, [{ n: 500, mx: 30, my: 20 }]), code), (c) => [c.along(500, 0, 0), c.along(500, 1, 0)!, c.along(500, 0, 1)!]);
      expect(Number.isNaN(m[0]), code).toBe(false);
      if (EC2.includes(code)) expect(m[0]).toBeCloseTo(Math.min(m[1]!, m[2]!), 6);
    }
  });

  it('EN 1992-1-1: a wall ends in tension at the yield of all its bars', () => {
    const row = wall('en1992-1-1', [{ n: 300, mx: 0, my: 100 }]);
    const as = wallVerticalBars(row.length, row.thickness, row.cover, row.adopted).reduce((s, b) => s + b.area, 0);
    using(wallCapacity(row, 'en1992-1-1'), (c) => expect(c.limits.min).toBeCloseTo(-as * (420 / 1.15) * 1000, 1));
  });
});

describe('a pier', () => {
  const W: PierWall = { key: 'w1', name: 'M1', plan: { x1: 0, y1: 0, x2: 3, y2: 0 }, thickness: 0.2, z: 0, height: 3 };
  const C: PierColumn = { key: 'c', name: 'C1', x: 0, y: 0, z: 0, height: 3, b: 0.4, h: 0.4, ey: [0, -1], ez: [1, 0] };
  const pier = recognizePiers([W], [C])[0]!;
  const curtains: WallAdopted = { curtains: 2, vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 } } as WallAdopted;
  const zone = { column: { ...demand(0.4, 0.4, []), plan: { x: 0, y: 0, z: 0, ey: [0, -1] as [number, number], ez: [1, 0] as [number, number] } }, adopted: layout(20, 1, 1), cover: 0.03 };
  const bars = pierBars(pier, [{ wall: W, cover: 0.025, adopted: curtains }], [{ ...zone, corners: [{ x: -0.2, y: -0.2 }, { x: 0.2, y: -0.2 }, { x: 0.2, y: 0.2 }, { x: -0.2, y: 0.2 }] }]);

  it('keeps the signs of its moments and reads every combination as its check does', () => {
    const combos = [[900, 60, 1200], [900, 60, -1200], [400, -80, 900], [2500, 0, -2500], [-100, 20, 300]].map(([n, mx, my], i) => ({ combo: `U${i}`, n: n!, mx: mx!, my: my!, vx: 0, vy: 0 }));
    const k = checkPier(pier, bars, mat, combos);
    using(pierCapacity(k.section!), (c) => {
      combos.forEach((q, i) => expect(Math.hypot(q.mx, q.my) / c.along(q.n, q.mx, q.my)! / k.ratios[i]!).toBeCloseTo(1, 6));
      expect(Math.abs(c.along(900, 0, 1)! - c.along(900, 0, -1)!)).toBeGreaterThan(10);
      const ring = momentContour(c, 900);
      expect(Math.min(...ring.map((p) => p.my))).toBeLessThan(0);
      expect(Math.max(...ring.map((p) => p.my))).toBeGreaterThan(0);
      expect(ring[0]!.mx).toBeCloseTo(ring.at(-1)!.mx, 6);
    });
  });
});

describe('what the diagram opens with', () => {
  it('the combination that uses the section most, and none where no forces were read', () => {
    const s = (ratio: number): ForceState => ({ n: 1, mx: 1, my: 1, ratio });
    expect(worstState([s(0.2), undefined, s(0.9), s(0.4)])).toBe(2);
    expect(worstState([undefined])).toBe(-1);
    expect(worstState([])).toBe(-1);
  });

  it('no diagram for a row without its materials', () => {
    const r = column('aci318-19', 0.4, 0.4, [{ n: 600, mx: 40, my: 0 }]);
    expect(columnCapacity({ ...r, mat: undefined }, 'aci318-19')).toBeNull();
  });
});
