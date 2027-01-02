import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ACI_ONE_WAY, CIRSOC_ONE_WAY } from '../footing-design';
import { capShear, widestGap } from '../pile-cap-shear';
import { pilePatterns } from '../pile-cap';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { CapPiles, FootingAdopted, FootingContext, FootingDemand } from '../footing-types';

const D = 0.6, four = (k: number) => pilePatterns(4, k * D, 'x')[0]!, root = Math.sqrt(25);

describe('the shear strengths of a pile cap', () => {
  it('CIRSOC 201-2025 §13.4.6.8 leaves the size effect out up to four diameters between piles, and no further', () => {
    for (const k of [2.5, 3, 4]) {
      const s = capShear(CIRSOC_ONE_WAY, four(k), D);
      expect([s.size(0.8), s.sizeClause, s.oneWayClause]).toEqual([1, '§13.4.6.8(b)', '§13.4.6.8(a)']);
      expect(s.oneWayVc(25, 0.002, 0.8)).toBeCloseTo(0.17 * root, 12);
    }
    const s = capShear(CIRSOC_ONE_WAY, four(4.01), D);
    expect(s.size(0.8)).toBeCloseTo(Math.sqrt(2 / (1 + 0.004 * 800)), 12);
    expect(s.size(0.8)).toBeCloseTo(0.69, 3);
    expect(s.oneWayVc(25, 0.002, 0.8)).toBeCloseTo(0.66 * 0.69007 * 0.12599 * root, 4);
  });

  it('a layout at four diameters stays at four once its piles are rounded to the millimetre', () => {
    for (const n of [2, 3, 4, 5, 6, 8, 9]) for (const d of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) for (const layout of pilePatterns(n, 4 * d, 'x')) {
      const placed = layout.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] as const);
      expect(capShear(CIRSOC_ONE_WAY, placed, d).sizeClause, `${n} piles of ${d}`).toBe('§13.4.6.8(b)');
    }
  });

  it('the rounding lets in what the millimetre moved and no pile that stands apart', () => {
    for (const d of [0.3, 0.6, 1.2]) {
      const pair = (gap: number) => capShear(CIRSOC_ONE_WAY, [[0, 0], [gap, 0]], d).sizeClause;
      expect([pair(4 * d), pair(4 * d + 0.0019), pair(4 * d + 0.0021), pair(4 * d + 0.01)], `piles of ${d}`)
        .toEqual(['§13.4.6.8(b)', '§13.4.6.8(b)', '§22.5.5.1.3', '§22.5.5.1.3']);
    }
  });

  it('ACI 318-19 counts it at any distance, as its text gives no cap leave to do without it', () => {
    for (const k of [2.5, 3, 6]) expect(capShear(ACI_ONE_WAY, four(k), D).size(0.8)).toBeCloseTo(0.69, 3);
  });

  it('the distance read is the widest the piles leave between them, groups set apart included', () => {
    const grid = (nx: number, ny: number, sx: number, sy: number) => Array.from({ length: nx * ny }, (_, k) => [(k % nx) * sx * D, Math.floor(k / nx) * sy * D] as const);
    for (const [name, piles, apart] of [
      ['a quincunx at three', pilePatterns(5, 3 * D, 'x')[0]!, 3], ['four at three', grid(2, 2, 3, 3), 3], ['nine at four', grid(3, 3, 4, 4), 4],
      ['three in a line, one of them far', [[0, 0], [3 * D, 0], [8 * D, 0]], 5], ['four at three by eight', grid(2, 2, 3, 8), 8], ['two rows of three, seven apart', grid(3, 2, 3, 7), 7],
    ] as const) {
      expect(widestGap(piles), name).toBeCloseTo(apart * D, 9);
      expect(capShear(CIRSOC_ONE_WAY, piles, D).size(0.8) === 1, name).toBe(apart <= 4);
    }
    expect(widestGap([[0, 0]])).toBe(Infinity);
  });

  it('the widest distance does not depend on the order of the piles, and no wider set of links would do', () => {
    const at = fc.tuple(fc.double({ min: -6, max: 6, noNaN: true }), fc.double({ min: -6, max: 6, noNaN: true }));
    fc.assert(fc.property(fc.array(at, { minLength: 2, maxLength: 9 }), (piles) => {
      const gap = widestGap(piles), near = (p: readonly number[], q: readonly number[], r: number) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!) <= r;
      const joined = (r: number) => { const seen = [piles[0]!]; for (const p of seen) for (const q of piles) if (!seen.includes(q) && near(p, q, r)) seen.push(q); return seen.length === piles.length; };
      expect(widestGap([...piles].reverse())).toBeCloseTo(gap, 9);
      expect(joined(gap + 1e-9)).toBe(true);
      if (gap > 1e-6) expect(joined(gap - 1e-9 * Math.max(1, gap))).toBe(false);
    }));
  });

  it('never gives more than the strength without the size effect, nor a thicker cap more stress', () => {
    fc.assert(fc.property(fc.double({ min: 0.3, max: 2.4, noNaN: true }), fc.double({ min: 0, max: 0.6, noNaN: true }), fc.double({ min: 0, max: 0.03, noNaN: true }), fc.double({ min: 2, max: 8, noNaN: true }), fc.constantFrom(ACI_ONE_WAY, CIRSOC_ONE_WAY), (d, more, rho, k, code) => {
      const s = capShear(code, four(k), D);
      expect(s.size(d)).toBeLessThanOrEqual(1);
      expect(s.size(d + more)).toBeLessThanOrEqual(s.size(d));
      expect(s.oneWayVc(25, rho, d + more)).toBeLessThanOrEqual(s.oneWayVc(25, rho, d) + 1e-12);
      expect(s.oneWayVc(25, rho, d)).toBeLessThanOrEqual(Math.max(0.17, Math.min(0.66 * Math.cbrt(rho), 0.42)) * root + 1e-12);
    }));
  });
});

describe('a cap whose piles stand wide apart', () => {
  const act = { combo: 'U', N: 4200, Mx: 0, My: 0, Vx: 0, Vy: 0 }, fmt = makeFmt('.');
  const demand: FootingDemand = { key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 }, service: { ...act, combo: 'D + L', N: 3000 }, lateralLeftOut: 0, combos: [act], soil: { name: 'S', allowable: 150 }, piles: { diameter: D, length: 14, capacity: 900, source: 'presumed', efficiency: 0.9 } };
  const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
  const cap = (k: number, h: number): FootingAdopted & { piles: CapPiles } => ({ B: (k + 2) * D, L: (k + 2) * D, h, ex: 0, ey: 0, x: { dia: 20, spacing: 0.15 }, y: { dia: 20, spacing: 0.15 }, piles: { diameter: D, length: 14, at: four(k), bars: { count: 8, dia: 16 }, hoop: { dia: 8, spacing: 0.2 } } });
  const read = (k: number, h = 0.95) => { const r = rulesFor('cirsoc201-2025').footingRow(demand, ctx, cap(k, h), fmt), v = r.verifications.find((x) => x.label === 'rcSheets.v.footPunching')!; return { r, v }; };

  it('takes 0.70 of the punching strength past four diameters, says why and shows the spacing it read', () => {
    const near = read(4), far = read(5), d = far.r.cap!.size.factor;
    expect(far.r.cap!.punching[0]!.phiVc / near.r.cap!.punching[0]!.phiVc).toBeCloseTo(d, 9);
    expect(d).toBeCloseTo(Math.sqrt(2 / (1 + 0.004 * 805)), 9);
    expect([near.v.ok, far.v.ok]).toEqual([true, false]);
    expect([near.v.clause, far.v.clause]).toEqual(['§13.4.6.7, §22.6, §13.4.6.8(b) · C1', '§13.4.6.7, §22.6, §22.5.5.1.3 · C1']);
    const step = far.r.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.s.capSize')!;
    expect(step.value).toBe('s = 5.00·Ø · λs = 0.69');
  });
});
