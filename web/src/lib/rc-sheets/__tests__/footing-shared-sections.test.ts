import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { pressureField } from '../../engine/foundation/pressure-field';
import { footingPunching, plainOf, sectionReadings, sectionStress, toldOf, type Punching } from '../footing-critical';
import { cageLegs, legsCrossed, legsFor } from '../footing-cage';
import { columnRect, grow, type FootingPlan, type Rect } from '../footing-mechanics';
import { designCage, designPunchingFix, punchingReading, type PunchingCase, type PunchingSite } from '../footing-punching';
import { punchingChecks, sectionSteps } from '../footing-punching-row';
import { groupedArea, holding, type OtherLoad } from '../footing-shared-sections';

const fmt = (v: number, d = 2) => v.toFixed(d);
const act = (N: number, rest: object = {}) => ({ combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0, ...rest });
const square = (x: number, y: number, side = 0.4): Rect => ({ x0: x - side / 2, x1: x + side / 2, y0: y - side / 2, y1: y + side / 2 });
const planAt = (B: number, L: number, x: number, y: number, side = 0.4): FootingPlan => ({ B, L, xc: x, yc: y, b: side, h: side });
/** The soil under a plan that holds these loads in equilibrium. */
const soilOf = (B: number, L: number, loads: ReadonlyArray<{ x: number; y: number; N: number }>) => {
  const N = loads.reduce((s, q) => s + q.N, 0);
  return pressureField(B, L, N, loads.reduce((s, q) => s + q.N * q.x, 0), loads.reduce((s, q) => s + q.N * q.y, 0));
};

describe('a section of a footing that holds more than one column', () => {
  /** A 6 × 6 m mat 0,5 m deep with two columns near a corner, 0,8 m apart, and a third that keeps the soil even. */
  const field = { at: () => 60, qMax: 60 } as unknown as ReturnType<typeof pressureField>;
  const others: OtherLoad[] = [{ name: 'C2', area: square(-2.6, -1.8), a: act(900) }];
  const on: Punching = { f: field, p: planAt(6, 6, -1.8, -1.8), a: act(900), stub: 0, held: false, others };

  it('the corner round the first runs out past the second: both loads less the soil under both, over 3,3 m', () => {
    const corner = sectionReadings(columnRect(on.p), 0.25, 0.5, on, plainOf(25, columnRect(on.p))).find((r) => r.section.sides.length === 2)!;
    expect(corner.section.inside).toEqual([0]);
    expect(corner.bo).toBeCloseTo(2 * 1.65, 9);
    expect(corner.Vu).toBeCloseTo(1800 - 60 * 1.65 ** 2, 9);
  });

  it('known wrong result: alone it read 0.40 of its strength; the corner round both takes 1.77, and the steps name them', () => {
    const alone = footingPunching(field, on.p, 0.5, on.a, 0, 25), both = footingPunching(field, on.p, 0.5, on.a, 0, 25, false, others);
    expect(alone.utilization).toBeCloseTo(0.405, 3);
    expect(both.utilization).toBeCloseTo(1.773, 3);
    expect(both.position).toBe('corner');
    expect(sectionSteps(toldOf(both.load), fmt, 'C1')[0]!.formula).toBe('C1 + C2');
  });

  it('the moments are those of both loads and the soil about the sides, by hand', () => {
    const corner = sectionReadings(columnRect(on.p), 0.25, 0.5, on, plainOf(25, columnRect(on.p))).find((r) => r.section.sides.length === 2)!;
    const soil = 60 * 1.65 ** 2, at = -3 + 1.65 / 2, x = 900 * -1.8 + 900 * -2.6 - soil * at, y = 1800 * -1.8 - soil * at;
    const byHand = sectionStress(corner.section.sides, 0.5, { N: 1800 - soil, x, y, at: { x: 0, y: 0 }, own: { x: 0, y: 0 }, held: false });
    expect(corner.vu).toBeCloseTo(byHand.vu, 9);
  });

  it('two columns either side of a joint, 5 cm apart, are punched together: 2 × P over the section round both', () => {
    const gap = 0.05, x = (0.4 + gap) / 2, two = [{ x: -x, y: 0, N: 1000 }, { x, y: 0, N: 1000 }], f = soilOf(3, 3, two), q = 2000 / 9;
    const r = footingPunching(f, planAt(3, 3, -x, 0), 0.5, act(1000), 0, 25, false, [{ name: 'C2', area: square(x, 0), a: act(1000) }]);
    const a = 0.85 + 0.5, b = 0.9;
    expect(r.bo).toBeCloseTo(2 * (a + b), 9);
    expect(r.Vu).toBeCloseTo(2000 - q * a * b, 6);
    expect(r.vu).toBeCloseTo((2000 - q * a * b) / (2 * (a + b) * 0.5) / 1000, 6);
    const wrong = footingPunching(f, planAt(3, 3, -x, 0), 0.5, act(1000), 0, 25);
    expect(r.utilization / wrong.utilization).toBeGreaterThan(1.3);
  });

  it('with their own sections overlapping they are read each on its own and together; past that, each on its own', () => {
    const at = (gap: number) => {
      const o: OtherLoad[] = [{ name: 'C2', area: square(0.4 + gap, 0), a: act(700) }];
      return sectionReadings(square(0, 0), 0.25, 0.5, { f: field, p: planAt(8, 8, 0, 0), a: act(700), stub: 0, held: false, others: o }, plainOf(25, square(0, 0))).map((r) => r.section.inside?.length ?? 0);
    };
    expect(at(0.2)).toEqual([1]);
    expect(at(0.3).sort()).toEqual([0, 1]);
    expect(at(0.6)).toEqual([0]);
  });

  it('no section passes through a column, and each holds the force of every one it goes round', () => {
    const spot = fc.record({ x: fc.double({ min: -2.7, max: 2.7, noNaN: true }), y: fc.double({ min: -2.7, max: 2.7, noNaN: true }), N: fc.double({ min: 50, max: 2000, noNaN: true }), side: fc.double({ min: 0.2, max: 0.6, noNaN: true }) });
    fc.assert(fc.property(fc.array(spot, { minLength: 2, maxLength: 5 }), fc.double({ min: 0.2, max: 0.9, noNaN: true }), (spots, d) => {
      const [own, ...rest] = spots as [typeof spots[number], ...typeof spots], o = rest.map((s): OtherLoad => ({ area: square(s.x, s.y, s.side), a: act(s.N) }));
      const p = planAt(6, 6, own.x, own.y, own.side);
      for (const r of sectionReadings(columnRect(p), d / 2, d, { f: field, p, a: act(own.N), stub: 0, held: false, others: o }, plainOf(25, columnRect(p)))) {
        const k = r.section.rect, soil = 60 * (Math.min(3, k.x1) - Math.max(-3, k.x0)) * (Math.min(3, k.y1) - Math.max(-3, k.y0));
        let N = own.N;
        for (const s of rest) {
          const a = square(s.x, s.y, s.side), within = a.x0 >= k.x0 - 1e-9 && a.x1 <= k.x1 + 1e-9 && a.y0 >= k.y0 - 1e-9 && a.y1 <= k.y1 + 1e-9;
          const apart = a.x1 <= k.x0 + 2e-6 || a.x0 >= k.x1 - 2e-6 || a.y1 <= k.y0 + 2e-6 || a.y0 >= k.y1 - 2e-6;
          expect(within || apart).toBe(true);
          if (within) N += s.N;
        }
        expect(r.Vu).toBeCloseTo(Math.abs(N - soil), 6);
      }
    }), { numRuns: 300 });
  });

  it('whatever the order the columns are told in, and from either of two the same section round both', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 0.24, noNaN: true }), fc.double({ min: 100, max: 1500, noNaN: true }), fc.double({ min: 100, max: 1500, noNaN: true }), (gap, N, M) => {
      const a = square(0, 0), b = square(0.4 + gap, 0), from = (own: Rect, n: number, other: Rect, m: number) => {
        const p: FootingPlan = { B: 9, L: 9, xc: (own.x0 + own.x1) / 2, yc: 0, b: 0.4, h: 0.4 };
        return sectionReadings(own, 0.25, 0.5, { f: field, p, a: act(n), stub: 0, held: false, others: [{ area: other, a: act(m) }] }, plainOf(25, own)).find((r) => r.section.inside)!;
      };
      const one = from(a, N, b, M), two = from(b, M, a, N);
      expect(one.vu).toBeCloseTo(two.vu, 9); expect(one.phiVc).toBeCloseTo(two.phiVc, 9); expect(one.bo).toBeCloseTo(two.bo, 9);
    }), { numRuns: 100 });
  });

  it('the sheet names the columns a section goes round', () => {
    const x = 0.225, o = [{ name: 'C2', area: square(x, 0), a: act(1000) }], f = soilOf(3, 3, [{ x: -x, y: 0, N: 1000 }, { x, y: 0, N: 1000 }]);
    expect(toldOf(footingPunching(f, planAt(3, 3, -x, 0), 0.5, act(1000), 0, 25, false, o).load)[0]!.also).toEqual(['C2']);
    const held = holding(grow(square(0, 0), 0.25), square(0, 0), [{ area: square(0.45, 0), a: act(1) }], 0.25);
    expect(held.loaded).toEqual({ x0: -0.2, x1: 0.65, y0: -0.2, y1: 0.2 });
    expect(groupedArea(square(0, 0), [{ area: square(2, 0), a: act(1) }], 0.25)).toEqual(square(0, 0));
  });
});

describe('a mat and a base that passed and should not', () => {
  it('known wrong result: a 5 × 5 m mat 0,5 m deep at two columns near its corner read 0.49 and takes 1.11', () => {
    const loads = [{ x: -1.5, y: -1.9, N: 800 }, { x: -2.2, y: -1.9, N: 300 }, { x: 1.5, y: 1.5, N: 1000 }, { x: 1.5, y: -1.5, N: 800 }, { x: -1.5, y: 1.5, N: 800 }];
    const f = soilOf(5, 5, loads), use = (shared: boolean) => Math.max(...loads.map((q, i) => footingPunching(f, planAt(5, 5, q.x, q.y, 0.3), 0.5, act(q.N), 0, 25, false, shared ? loads.flatMap((o, j) => (j === i ? [] : [{ area: square(o.x, o.y, 0.3), a: act(o.N) }])) : []).utilization));
    expect(use(false)).toBeCloseTo(0.494, 3);
    expect(use(true)).toBeCloseTo(1.108, 3);
  });

  it('known wrong result: stirrups whose governing section stays under φ·0,5·√f\'c while another is 16 % past it: the ceiling line fails', () => {
    const p = planAt(3, 3, -0.65, 1, 0.3), N = 1400, cases: PunchingCase[] = [{ f: pressureField(3, 3, N, 40 + N * p.xc, 30 + N * p.yc), a: act(N, { Mx: -30, My: 40 }), combo: 'U' }];
    const r = punchingReading(cases, site(p, { d: 0.3, h: 0.4 }), { cage: { dia: 10, spacing: 0.1, first: 0.05, lines: 12, legs: 24 } })!;
    expect(r.ceiling).toBeCloseTo(1.875, 9);
    expect(r.vu).toBeCloseTo(1.817, 3);
    expect(r.peak).toBeCloseTo(2.176, 3);
    const lines = punchingChecks([{ name: 'C1', punching: r }], fmt);
    expect(lines.filter((l) => !l.ok).map((l) => l.label)).toEqual(['rcSheets.v.footPunchCeiling']);
    expect(lines.find((l) => l.label === 'rcSheets.v.footPunchCeiling')!.demand).toBe('2.176 MPa');
    expect(r.utilization).toBeCloseTo(2.176 / 1.875, 3);
  });

  it('known wrong result: a section that runs out past a drop 0,2 m deep read 0.99 on its depth and takes 1.03 on the one each side has', () => {
    const p = planAt(3, 4, 0.75, -0.75, 0.3), N = 1800, f = pressureField(3, 4, N, N * p.xc, -30 + N * p.yc), a = act(N, { Mx: 30 });
    const r = punchingReading([{ f, a, combo: 'U' }], site(p, { d: 0.3, h: 0.4 }), { drop: { w: 0.6, hd: 0.2 } })!;
    const whole = Math.max(...sectionReadings(columnRect(p), 0.25, 0.5, { f, p, a, stub: 0, held: false }, plainOf(25, columnRect(p))).map((x) => x.vu / x.phiVc));
    expect(whole).toBeCloseTo(0.985, 3);
    expect(r.utilization).toBeCloseTo(1.032, 3);
  });
});

describe('a side on two depths', () => {
  const on = (N: number) => ({ N, x: 0, y: 0, at: { x: 0, y: 0 }, own: { x: 0, y: 0 }, held: true }), box = [{ x0: -1, y0: -1, x1: 1, y1: -1 }, { x0: -1, y0: 1, x1: 1, y1: 1 }, { x0: -1, y0: -1, x1: -1, y1: 1 }, { x0: 1, y0: -1, x1: 1, y1: 1 }];
  it('with no moment takes the shear over the area of each piece', () => {
    const r = sectionStress(box, 0.5, on(1000), { within: { x0: -0.5, x1: 0.5, y0: -2, y1: 2 }, d: 0.3 });
    const area = 2 * (1 * 0.5 + 1 * 0.3) + 2 * 2 * 0.3;
    expect(r.vu).toBeCloseTo(1000 / area / 1000, 12);
    expect(r.bo).toBe(8);
    expect(r.d).toBeCloseTo(area / 8, 12);
  });
  it('wholly under the drop it is as deep as the drop, and wholly out of it as the base', () => {
    const all = sectionStress(box, 0.5, on(1000)), under = sectionStress(box, 0.5, on(1000), { within: { x0: -2, x1: 2, y0: -2, y1: 2 }, d: 0.3 }), out = sectionStress(box, 0.5, on(1000), { within: { x0: -0.1, x1: 0.1, y0: -0.1, y1: 0.1 }, d: 0.3 });
    expect(under).toEqual(all);
    expect(out.vu).toBeCloseTo(sectionStress(box, 0.3, on(1000)).vu, 12);
  });
});

const site = (plan: FootingPlan, more: Partial<PunchingSite> = {}): PunchingSite => ({ plan, d: 0.5, stub: 0, fc: 25, fy: 420, h: 0.6, cover: 0.05, reach: 1, ...more });

describe('stirrups round a column near an edge', () => {
  /** The plan of the review: 1,11 × 1,11 m, the column 0,145 m off its middle towards one corner. */
  const tight = (): { cases: PunchingCase[]; s: PunchingSite } => {
    const p: FootingPlan = { B: 1.11, L: 1.11, xc: 0.145, yc: 0.145, b: 0.3, h: 0.3 };
    return { cases: [{ f: { at: () => 500 / 0.81 ** 2, qMax: 762 } as never, a: act(500, { Mx: -2.5, My: 2.5 }), combo: 'U' }], s: site(p, { d: 0.3, h: 0.4, cover: 0.05, fc: 25 }) };
  };

  it('a section that needs steel and crosses none of the first line takes no number of legs', () => {
    const { s } = tight(), cage = { dia: 10, spacing: 0.15, first: 0.075 };
    const out = { sides: [], rect: { x0: -Infinity, y0: -Infinity, x1: s.plan.xc + 0.3, y1: s.plan.yc + 0.3 } };
    expect(legsFor(s.plan, s.d, 0.35, cage, [{ section: out, area: 300 }]).legs).toBe(Infinity);
    expect(legsFor(s.plan, s.d, 0.35, cage, [{ section: out, area: 0 }]).legs).toBe(2);
  });

  it('no cage is drawn there: the design ends, without one, and looks for a drop', () => {
    for (const cover of [0.05, 0.1, 0.15, 0.2, 0.25]) for (const N of [400, 500, 600, 700]) {
      const { cases, s } = tight();
      const one = [{ ...cases[0]!, a: { ...cases[0]!.a, N } }], at = { ...s, cover };
      const cage = designCage(one, at);
      if (cage) { expect(cage.legs).toBeLessThan(200); expect(punchingReading(one, at, { cage })!.utilization).toBeLessThanOrEqual(1 + 1e-9); }
      const fix = designPunchingFix(one, at, true);
      if (fix) expect(punchingReading(one, at, fix)!.utilization).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('the legs of a cage round one column are not counted on the far side of another', () => {
    const p = planAt(6, 6, 0, 0), cage = { dia: 12, spacing: 0.2, first: 0.1, lines: 3, legs: 16 }, lines = cageLegs(p, 0.5, 0.05, cage);
    const whole = { sides: [], rect: grow(columnRect(p), 0.25) }, past = { sides: [], rect: { ...whole.rect, x1: 1.5 } };
    const all = legsCrossed(p, 0.5, cage, lines, whole);
    expect(all).toBe(Math.min(...lines.map((l) => l.length)));
    expect(legsCrossed(p, 0.5, cage, lines, past)).toBe(Math.min(...lines.map((l) => l.filter((q) => q.toward[0] >= 0).length)));
  });
});
