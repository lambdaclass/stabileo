import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import { stairRow, type StairDemand } from '../stair-row';
import { stairRules, stripSteel } from '../stair-codes';
import type { SheetCode } from '../types';

const fmt = makeFmt('.');
const ctx = { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] };
const spec = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic' as const, finishes: 1, live: 5 };
const demand: StairDemand = { key: 'stair:e1', name: 'E1', source: 'desk', spec, place: null, quads: [], presumed: [] };
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000'];

describe('a stair under each code the sheets design to', () => {
  it('is designed, barred and checked by that code, and verifies', () => {
    for (const code of CODES) {
      const r = stairRow(demand, ctx, undefined, fmt, code);
      expect(r.design, code).not.toBeNull();
      expect(r.status, `${code}: ${r.verifications.filter((v) => !v.ok).map((v) => v.label).join(', ')}`).toBe('ok');
      expect(r.verifications.map((v) => v.label), code).toEqual(['rcSheets.v.stairThickness', 'rcSheets.v.stairFlexure', 'rcSheets.v.stairMin', 'rcSheets.v.stairSpacing', 'rcSheets.v.stairTop', 'rcSheets.v.stairDistribution', 'rcSheets.v.stairShear']);
      expect(r.bars.length, code).toBeGreaterThan(0);
    }
  });

  it("takes the code's load factors and cites its clauses", () => {
    const at = (code: SheetCode) => stairRow(demand, ctx, undefined, fmt, code);
    const aci = at('aci318-19').design!, ec = at('en1992-1-1').design!, ts = at('ts500-2000').design!;
    const { deadFlight: g, live: q } = aci.loads;
    expect(aci.loads.wuFlight).toBeCloseTo(Math.max(1.4 * g, 1.2 * g + 1.6 * q), 2);
    expect(ec.loads.wuFlight).toBeCloseTo(1.35 * g + 1.5 * q, 2);
    expect(ts.loads.wuFlight).toBeCloseTo(1.4 * g + 1.6 * q, 2);
    const clauses = (code: SheetCode) => at(code).verifications.map((v) => v.clause);
    expect(clauses('en1992-1-1')).toEqual(['§7.4.2', '§6.1', '§9.3.1.1(1)', '§9.3.1.1(3)', '§9.3.1.2(2)', '§9.3.1.1(2)', '§6.2.2(1)']);
    expect(clauses('bs-en1992-1-1')).toEqual(clauses('en1992-1-1'));
    expect(clauses('ts500-2000').slice(0, 4)).toEqual(['Çizelge 13.1, §11.2.2', '§7.1', '§11.2.3', '§11.2.3']);
    expect(clauses('ts500-2000')[4]).toBe('§11.2.2');
  });

  it("over a support cast with it, takes ACI's wu·ℓn²/24 and EN 1992's quarter of the span's moment", () => {
    const aci = stairRow(demand, ctx, undefined, fmt, 'aci318-19'), ec = stairRow(demand, ctx, undefined, fmt, 'en1992-1-1');
    const top = (r: typeof aci) => Number(r.verifications.find((v) => v.label === 'rcSheets.v.stairTop')!.demand!.split(' ')[0]);
    const span = aci.design!.geometry.span, W = aci.design!.loads.wuFlight * aci.design!.geometry.run + aci.design!.loads.wuLanding * 1.2;
    expect(top(aci)).toBeCloseTo((W * span) / 24, 1);
    expect(top(ec)).toBeCloseTo(0.25 * ec.design!.mu, 1);
  });

  it('is as deep as TS 500 Table 13.1 asks where nothing calculates its deflection: ℓ/20 on simple supports, ℓ/25 cast with one, 80 mm at least', () => {
    const at = (developed: number, ends: 'simple' | 'monolithic') => stairRules('ts500-2000').depth({ developed, ends, h: 0.18, d: 0.15, asReq: 5e-4, asProv: 5e-4, m: { fc: 25, fy: 420 } }).demand;
    expect(at(4, 'simple')).toBeCloseTo(0.2, 9);
    expect(at(4, 'monolithic')).toBeCloseTo(0.16, 9);
    expect(at(1.2, 'simple')).toBe(0.08);
  });

  it("is limited by each code's spacing: 3h ≤ 30 cm, 3h ≤ 40 cm, 1.5h ≤ 20 cm", () => {
    expect(stairRules('aci318-19').sMax(0.18)).toBeCloseTo(0.3, 9);
    expect(stairRules('en1992-1-1').sMax(0.18)).toBeCloseTo(0.4, 9);
    expect(stairRules('ts500-2000').sMax(0.18)).toBeCloseTo(0.2, 9);
  });

  it('finds the least steel whose strip carries the moment, and none where no ductile strip does', () => {
    for (const code of CODES) {
      const R = stairRules(code), m = { fc: 25, fy: 420 };
      const as = stripSteel(R, 30, 0.18, 0.15, m)!;
      expect(R.strip(as, 0.18, 0.15, m).phiMn, code).toBeGreaterThanOrEqual(30 - 1e-6);
      expect(R.strip(as * 0.98, 0.18, 0.15, m).phiMn, code).toBeLessThan(30);
      expect(stripSteel(R, 2000, 0.18, 0.15, m), code).toBeNull();
    }
  });
});
