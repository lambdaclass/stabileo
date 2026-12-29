import { describe, expect, it } from 'vitest';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import { stairRules } from '../../stair-codes';
import { ribRules } from '../../rib-codes';
import { optionRule } from '../../design-options';
import { concreteClassOf, concreteClasses, concreteModulus } from '../../concrete-classes';
import { CE_SET, EC2_SET, NTC_SET, designAnchorage, grossModulus, lapLength, matOf, minSteel } from '../basis';
import { linkSpacing, slabSpacing, tieLimits, wallHorizontalMin } from '../rules';
import { ntcClause, ntcFormula } from '../ntc-clauses';
import type { ColumnDemand } from '../../column-row';

const f = makeFmt('.');
const fyd = 500 / 1.15;
const column = (b: number, h: number, pu: number): ColumnDemand => ({
  key: 'column:1:0', name: 'C1', b, h, length: 3, lu: 2.6, psiTop: 1, psiBot: 1,
  cases: [{ combo: 'U', pu, puMin: pu, puD: 0.7 * pu, mxTop: 10, mxBot: -5, myTop: 5, myBot: -5, vx: 10, vy: 5 }],
});
const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] };
const line = (r: { verifications: Array<{ label: string; ok: boolean; clause?: string; capacity?: string }> }, label: string) => r.verifications.find((v) => v.label === label);

describe('Código Estructural, Anejo 19', () => {
  it('takes As,min from the cracking moment, 9.2.1.1 (A19.9.1)', () => {
    const m = matOf(25, 500, CE_SET.p), fctmFl = (1.6 - 0.5) * 0.3 * 25 ** (2 / 3);
    const rect = (0.0125 * fctmFl) / (0.8 * 0.5 * fyd);
    expect(minSteel(m, CE_SET.p, 0.3, 0.45, 0.5)).toBeCloseTo(rect, 9);
    const tee = { b: 0.3, h: 0.5, bf: 1.2, hf: 0.12 };
    expect(grossModulus({ b: 0.3, h: 0.5 }, true)).toBeCloseTo(0.0125, 9);
    expect(grossModulus(tee, false)).toBeGreaterThan(grossModulus(tee, true));
    expect(minSteel(m, CE_SET.p, 0.3, 0.45, 0.5, grossModulus(tee, true))).toBeGreaterThan(rect);
  });

  it('holds columns, slabs and walls to its own spacings and ratios', () => {
    expect(tieLimits(CE_SET, 16, 0.3, 0.3)).toEqual({ scl: 0.24, reduction: 0.6 });
    expect(slabSpacing(0.2, true, true, CE_SET)).toBeCloseTo(0.3, 9);
    expect(slabSpacing(0.08, false, false, CE_SET)).toBeCloseTo(0.24, 9);
    expect(wallHorizontalMin(CE_SET, 500, 0.2, 0.004)).toBeCloseTo(0.0032, 9);
    expect(wallHorizontalMin(CE_SET, 400, 0.2, 0.004)).toBeCloseTo(0.004, 9);
    expect(wallHorizontalMin(CE_SET, 500, 1, 0.004)).toBeCloseTo(0.0016, 9);
    expect(wallHorizontalMin(EC2_SET, 500, 0.2, 0.004)).toBeCloseTo(0.001, 9);
  });

  it('designs a column with fyc,d capped at 400 MPa and keeps the clause numbers of EN 1992-1-1', () => {
    const r = rulesFor('ce2021-concrete').columnRow(column(0.3, 0.3, 1500), ctx, undefined, f);
    expect(r.status).not.toBe('fail');
    expect(r.req.ast).toBeGreaterThanOrEqual((0.1 * 1500) / 400 * 10 - 1e-6);
    expect(line(r, 'rcSheets.v.tieSpacing')!.clause).toContain('9.5.3');
    expect(r.adopted.tieSpacing).toBeLessThanOrEqual(0.6 * Math.min(0.015 * r.adopted.corner, 0.3) + 1e-9);
    expect(stairRules('ce2021-concrete').clause.flexure).toBe('§6.1');
  });

  it('names its concretes HA', () => {
    expect(concreteClassOf('ce2021-concrete', 25).name).toBe('HA-25');
    expect(concreteClasses('ce2021-concrete').some((k) => k.fc < 25)).toBe(false);
    expect(concreteModulus('ce2021-concrete', 30)).toBe(concreteModulus('en1992-1-1', 30));
  });
});

describe('NTC 2018, 4.1', () => {
  it('spaces links and ties by 4.1.6.1', () => {
    expect(linkSpacing(NTC_SET, 0.3)).toBeCloseTo(0.24, 9);
    expect(linkSpacing(NTC_SET, 0.6)).toBeCloseTo(0.333, 9);
    expect(tieLimits(NTC_SET, 16, 0.3, 0.3)).toEqual({ scl: 0.192, reduction: 1 });
    expect(tieLimits(NTC_SET, 25, 0.2, 0.2).scl).toBeCloseTo(0.25, 9);
  });

  it('anchors straight bars over 20 diameters and 150 mm, 4.1.2.3.10', () => {
    const m = matOf(60, 200, NTC_SET.p), en = matOf(60, 200, EC2_SET.p);
    expect(designAnchorage(en, 10, true)).toBeLessThan(0.2);
    expect(designAnchorage(m, 10, true)).toBeCloseTo(0.2, 9);
    expect(designAnchorage(m, 6, true)).toBeCloseTo(0.15, 9);
    expect(lapLength(m, 16, true)).toBeGreaterThanOrEqual(0.32 - 1e-9);
  });

  it('designs a column with 0.003·Ac, bars within 300 mm and its own clauses', () => {
    const r = rulesFor('ntc2018-concrete').columnRow(column(0.3, 0.3, 500), ctx, undefined, f);
    expect(r.status).not.toBe('fail');
    expect(r.req.ast).toBeGreaterThanOrEqual(2.7 - 1e-6);
    expect(line(r, 'rcSheets.v.tieSpacing')!.clause).toBe('4.1.6.1.2');
    const wide = rulesFor('ntc2018-concrete').columnRow(column(0.6, 0.6, 500), ctx, { corner: 20, nx: 0, dx: 20, ny: 0, dy: 20, tieDia: 8, tieSpacing: 0.2 }, f);
    expect(line(wide, 'rcSheets.v.colMaxPitch')).toMatchObject({ ok: false, clause: '4.1.6.1.2' });
    expect(line(rulesFor('en1992-1-1').columnRow(column(0.6, 0.6, 500), ctx, undefined, f), 'rcSheets.v.colMaxPitch')).toBeUndefined();
    const printed = [...r.verifications.map((v) => v.clause ?? ''), ...r.steps!.flatMap((g) => g.steps.map((s) => s.formula ?? ''))].join('\n');
    expect(printed).toContain('4.1.2.3.9.2');
    expect(printed).not.toMatch(/\(5\.8\.3\.1\)|(^|\n)9\.5\.3/);
  });

  it('cites its own clause where it has one and EN 1992-1-1 for the rest', () => {
    expect(ntcClause('9.2.2(6), 9.2.3(3)')).toBe('4.1.6.1.1, EN 1992-1-1 9.2.3(3)');
    expect(ntcClause('§6.4.4')).toBe('EN 1992-1-1 §6.4.4');
    expect(ntcClause(ntcClause('9.5.3(3)'))).toBe('4.1.6.1.2');
    expect(ntcFormula('As,min = max(0.10·NEd/fyd; 0.003·Ac) (9.5.2(2)) ≤ As ≤ 0.04·Ac (9.5.2(3))')).toBe('As,min = max(0.10·NEd/fyd; 0.003·Ac) (4.1.6.1.2) ≤ As ≤ 0.04·Ac (4.1.6.1.2)');
    expect(ntcFormula('λlim = 25/√n (5.8.3.1(1)), l0 = hw')).toBe('λlim = 25/√n (4.1.2.3.9.2), l0 = hw');
    expect(stairRules('ntc2018-concrete').clause.shear).toBe('§4.1.2.3.5.1');
    expect(ribRules('ntc2018-concrete').clause.stirrups).toBe('§4.1.2.3.5.2');
    expect(optionRule('endZones', 'ntc2018-concrete')).toEqual({ clause: 'NTC 2018 4.1.6.1.2' });
    expect(optionRule('flange', 'ntc2018-concrete').clause).toBe('EN 1992-1-1 5.3.2.1');
    expect(optionRule('alternatives', 'ce2021-concrete').clause).toBe('Código Estructural A19 Tabla A19.3.1');
  });

  it('offers C28/35 and C32/40 beside the classes of Tab. 4.1.I', () => {
    expect(concreteClassOf('ntc2018-concrete', 28).name).toBe('C28/35');
    expect(concreteClassOf('ntc2018-concrete', 32).name).toBe('C32/40');
  });
});
