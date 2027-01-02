/**
 * The member checkers of the other materials, against hand values: timber by the adjustment
 * factors (KF, φ, λ, CP, CL), aluminium by EN 1999-1-1 (class, χ, resistances), composite columns
 * and beams by AISC 360-10 Chapter I. Every row names its clause and its inequality.
 */
import { describe, expect, it } from 'vitest';
import { beamStability, columnStability, timeEffectFactor, timberCheckRows, timberSection, KF, PHI } from '../timber';
import { aluminiumCheckRows, bucklingClass, chi, sectionClass } from '../aluminium';
import { ALL_PROFILES, familyToShape } from '../../../../data/steel-profiles';
import { compositeBeamMoment, compositeCheckRows, compositeColumnStrength, columnCurve, ecOf } from '../composite';

const dm = (o: Partial<{ n: number; vStrong: number; vWeak: number; mStrong: number; mWeak: number }>, caseTypes: string[] = ['D']) =>
  ({ n: 0, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: 'U1', x: 1, caseTypes, ...o });

describe('timber', () => {
  const ref = { fb: 10, ft: 6, fc: 8, fv: 1, e: 10000, kind: 'sawn' as const };
  const sec = timberSection({ b: 0.1, h: 0.2, a: 0.02 })!;

  it('λ from the kinds of load in the combination', () => {
    expect(timeEffectFactor(['D'])).toBe(0.6);
    expect(timeEffectFactor(['D', 'L'])).toBe(0.8);
    expect(timeEffectFactor(['D', 'L', 'W'])).toBe(1);
  });

  it('bending: Fb′ = Fb·KF·φb·λ, braced (CL = 1)', () => {
    const rows = timberCheckRows(ref, sec, { wet: false }, { L: 3, Lb: 0 }, [dm({ mStrong: 5 })]);
    const r = rows.find((x) => x.titleKey === 'check.timber.bendingStrong')!;
    const fbP = 10 * KF.b * PHI.b * 0.6, mn = (fbP * (0.1 * 0.2 ** 2)) / 6 * 1000;
    expect(r.capacity).toBeCloseTo(mn, 2);
    expect(r.ratio).toBeCloseTo(5 / mn, 3);
    expect(r.clause).toBe('3.3');
  });

  it('compression: CP from the weaker slenderness, by hand', () => {
    const rows = timberCheckRows(ref, sec, { wet: false }, { L: 3, Lb: 3 }, [dm({ n: -50 }, ['D', 'L'])]);
    const r = rows.find((x) => x.titleKey === 'check.timber.compression')!;
    const eminP = 0.365 * 10000 * KF.emin * PHI.emin, fcStar = 8 * KF.c * PHI.c * 0.8;
    const { cp } = columnStability(fcStar, eminP, 30, 'sawn');
    expect(cp).toBeCloseTo(0.3286, 3);
    expect(r.capacity).toBeCloseTo(fcStar * cp * 0.02 * 1000, 1);
  });

  it('beam stability lowers a deep unbraced beam; a wet service lowers Fb', () => {
    const b = beamStability(20, 5000, 4, 0.05, 0.3);
    expect(b.cl).toBeLessThan(1);
    expect(b.le).toBeCloseTo(1.63 * 4 + 3 * 0.3, 9);
    const dry = timberCheckRows(ref, sec, { wet: false }, { L: 3, Lb: 0 }, [dm({ mStrong: 5 })])[0]!;
    const wet = timberCheckRows(ref, sec, { wet: true }, { L: 3, Lb: 0 }, [dm({ mStrong: 5 })])[0]!;
    expect(wet.capacity! / dry.capacity!).toBeCloseTo(0.85, 3);
  });

  it('every row names its clause and inequality', () => {
    const rows = timberCheckRows(ref, sec, { wet: false }, { L: 3, Lb: 3 }, [dm({ n: -20, mStrong: 3, mWeak: 0.5, vStrong: 4 }, ['D', 'L']), dm({ n: 10, mStrong: 2 })]);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    expect(rows.filter((r) => !r.clause || !r.formula)).toEqual([]);
  });
});

describe('aluminium', () => {
  it('class A for heat-treated tempers, B otherwise', () => {
    expect(bucklingClass('6061-T6')).toBe('A');
    expect(bucklingClass('5083-H111')).toBe('B');
  });

  it('χ of a class A column, by hand', () => {
    expect(chi(2.5826, 'A')).toBeCloseTo(0.13801, 4);
    expect(chi(0.05, 'A')).toBe(1);
  });

  it('tension and buckling of a solid bar, by hand', () => {
    const s = { kind: 'rect' as const, b: 0.05, h: 0.1, a: 0.005, iy: (0.05 * 0.1 ** 3) / 12, iz: (0.1 * 0.05 ** 3) / 12, j: 0 };
    const g = { fo: 240, fu: 260, designation: '6061-T6' };
    const t = aluminiumCheckRows(s, g, { L: 2, Lb: 2 }, [{ n: 100, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }])[0]!;
    expect(t.capacity).toBeCloseTo(936, 1);
    const c = aluminiumCheckRows(s, g, { L: 2, Lb: 2 }, [{ n: -100, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }])[0]!;
    expect(c.titleKey).toBe('check.alu.buckling');
    expect(c.capacity).toBeCloseTo(0.13801 * 1090.909, 0);
  });

  it('weak-axis shear is checked on the flanges of an I, by hand (#532)', () => {
    const s = { kind: 'I' as const, b: 0.2, h: 0.3, tw: 0.015, tf: 0.016, a: 0.0103, iy: 1.6e-4, iz: 2.1e-5, j: 6e-7 };
    const g = { fo: 240, fu: 260, designation: '6061-T6' };
    const rows = aluminiumCheckRows(s, g, { L: 2, Lb: 2 }, [{ n: 0, vStrong: 0, vWeak: 900, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }]);
    const weak = rows.find((r) => r.titleKey === 'check.alu.shearWeak');
    const vRd = (2 * 0.2 * 0.016 * 240) / (Math.sqrt(3) * 1.1) * 1000;
    expect(vRd).toBeCloseTo(806.18, 1);
    expect(weak?.capacity).toBeCloseTo(vRd, 2);
    expect(weak?.status).toBe('fail');
    expect(rows.find((r) => r.titleKey === 'check.alu.shear')).toBeUndefined();
    const strong = aluminiumCheckRows(s, g, { L: 2, Lb: 2 }, [{ n: 0, vStrong: 900, vWeak: 0, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }]);
    expect(strong.find((r) => r.titleKey === 'check.alu.shear')?.capacity).toBeCloseTo((0.015 * (0.3 - 0.032) * 240) / (Math.sqrt(3) * 1.1) * 1000, 2);
    expect(strong.find((r) => r.titleKey === 'check.alu.shearWeak')).toBeUndefined();
  });

  it('weak-axis shear of a rectangular tube uses the walls along its width', () => {
    const s = { kind: 'RHS' as const, b: 0.1, h: 0.15, t: 0.01, a: 0.0046, iy: 1.3e-5, iz: 6.6e-6, j: 1.3e-5 };
    expect(sectionClass(s, 240, 'A').compression).toBeLessThan(4);
    const rows = aluminiumCheckRows(s, { fo: 240, fu: 260, designation: '6061-T6' }, { L: 2, Lb: 2 }, [{ n: 0, vStrong: 0, vWeak: 100, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }]);
    expect(rows.find((r) => r.titleKey === 'check.alu.shearWeak')?.capacity).toBeCloseTo((2 * 0.01 * 0.08 * 240) / (Math.sqrt(3) * 1.1) * 1000, 2);
  });

  it('a tube checks the resultant of its two shears: two components at 0.8·VRd fail together', () => {
    const s = { kind: 'CHS' as const, b: 0.1, h: 0.1, t: 0.008, a: Math.PI * (0.05 ** 2 - 0.042 ** 2), iy: 2.0e-6, iz: 2.0e-6, j: 4.0e-6 };
    const vRd = ((2 * s.a) / Math.PI * 240) / (Math.sqrt(3) * 1.1) * 1000;
    const rows = aluminiumCheckRows(s, { fo: 240, fu: 260, designation: '6061-T6' }, { L: 2, Lb: 2 }, [{ n: 0, vStrong: 0.8 * vRd, vWeak: 0.8 * vRd, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }]);
    const shear = rows.find((r) => r.titleKey === 'check.alu.shear')!;
    expect(shear.demand).toBeCloseTo(Math.hypot(0.8, 0.8) * vRd, 2);
    expect(shear.status).toBe('fail');
    expect(rows.find((r) => r.titleKey === 'check.alu.shearWeak')).toBeUndefined();
  });

  it('a solid rectangle checks the resultant of its two shears: two components at 0.8·VRd fail together', () => {
    const s = { kind: 'rect' as const, b: 0.05, h: 0.1, a: 0.005, iy: 4.17e-6, iz: 1.04e-6, j: 1.2e-6 };
    const vRd = ((2 * s.a) / 3 * 240) / (Math.sqrt(3) * 1.1) * 1000;
    const rows = aluminiumCheckRows(s, { fo: 240, fu: 260, designation: '6061-T6' }, { L: 2, Lb: 2 }, [{ n: 0, vStrong: 0.8 * vRd, vWeak: 0.8 * vRd, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }]);
    const shear = rows.find((r) => r.titleKey === 'check.alu.shear')!;
    expect(shear.demand).toBeCloseTo(Math.hypot(0.8, 0.8) * vRd, 2);
    expect(shear.status).toBe('fail');
    expect(rows.find((r) => r.titleKey === 'check.alu.shearWeak')).toBeUndefined();
  });

  it('a slender I section is class 4 and is not evaluated, a stocky one is', () => {
    const slender = { kind: 'I' as const, b: 0.2, h: 0.3, tw: 0.002, tf: 0.004, a: 0.002, iy: 1e-5, iz: 1e-6, j: 1e-9 };
    expect(sectionClass(slender, 240, 'A').compression).toBe(4);
    expect(aluminiumCheckRows(slender, { fo: 240, fu: 260, designation: '6061-T6' }, { L: 3, Lb: 3 }, [])[0]!.status).toBe('unsupported');
    const stocky = { ...slender, tw: 0.015, tf: 0.016 };
    expect(sectionClass(stocky, 240, 'A').compression).toBeLessThan(4);
  });
});

describe('composite', () => {
  const rhs = { kind: 'RHS' as const, b: 0.2, h: 0.2, t: 0.008, a: 0.2 ** 2 - 0.184 ** 2, iy: (0.2 ** 4 - 0.184 ** 4) / 12, iz: (0.2 ** 4 - 0.184 ** 4) / 12, fy: 355 };

  it('a filled tube: Pno, EIeff with C3 ≤ 0,9, and the column curve', () => {
    const st = compositeColumnStrength(rhs, { kind: 'filled', fc: 30 }, { y: 4, z: 4 });
    expect(st.compact).toBe(true);
    expect(st.pno).toBeCloseTo(355 * rhs.a * 1000 + 0.85 * 30 * 0.184 ** 2 * 1000, 3);
    const ei = 200000 * rhs.iy + 0.9 * ecOf(30) * 0.184 ** 4 / 12;
    expect(st.eiEff).toBeCloseTo(ei, 6);
    expect(st.pn).toBeCloseTo(columnCurve(st.pno, (Math.PI ** 2 * ei) / 16 * 1000), 6);
    expect(ecOf(30)).toBeCloseTo(26318, -1);
  });

  it('a column row by row: compression at 0,75·Pn, interaction by I5', () => {
    const rows = compositeCheckRows(rhs, { kind: 'filled', fc: 30 }, { L: 4 }, [{ n: -1000, v: 20, mStrong: 40, mWeak: 0, comboName: 'U', x: 0 }]);
    const c = rows.find((r) => r.titleKey === 'check.composite.compression')!;
    expect(c.ratio).toBeLessThan(1);
    expect(rows.find((r) => r.titleKey === 'check.composite.interaction')!.formula).toMatch(/8\/9/);
    expect(rows.filter((r) => !r.clause || !r.formula)).toEqual([]);
  });

  const ipe = { kind: 'I' as const, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, fy: 235 };

  it('a composite beam with the PNA in the slab, by hand', () => {
    const r = compositeBeamMoment(ipe, { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 }, Infinity);
    expect(r.pnaInSlab).toBe(true);
    const C = 0.00538 * 235 * 1000, a = C / (0.85 * 25 * 1000 * 1.5);
    expect(r.mn).toBeCloseTo(C * (0.3 + 0.12 - a / 2 - 0.15), 6);
  });

  it('with no slab force left, the steel alone: Mn = Fy·Z', () => {
    const r = compositeBeamMoment(ipe, { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 }, 0);
    const z = 0.15 * 0.0107 * (0.3 - 0.0107) + (0.0071 * (0.3 - 2 * 0.0107) ** 2) / 4;
    // The section's own area, not the catalogue's (with root fillets).
    const zFromParts = z, a = 2 * 0.15 * 0.0107 + 0.0071 * (0.3 - 2 * 0.0107);
    const r2 = compositeBeamMoment({ ...ipe, a }, { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 }, 0);
    expect(r2.mn).toBeCloseTo(235 * 1000 * zFromParts, 3);
    expect(r.pnaInSlab).toBe(false);
  });

  it('partial composite: studs limit the slab force and the moment falls between the two', () => {
    const full = compositeBeamMoment(ipe, { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 }, Infinity).mn;
    const part = compositeBeamMoment(ipe, { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 }, 600).mn;
    const none = compositeBeamMoment(ipe, { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 }, 0).mn;
    expect(part).toBeLessThan(full);
    expect(part).toBeGreaterThan(none);
  });

  /** Forces of the slab, of the steel compressed above the axis and of the rest of the section, each with its height over the underside. */
  const blocks = (s: typeof ipe, tc: number, bEff: number, slab: number) => {
    const fy = s.fy * 1e3, P = (s.a * fy - slab) / 2, flange = s.b * s.tf * fy;
    const y = P <= flange ? P / (s.b * fy) : s.tf + (P - flange) / (s.tw * fy);
    const zc = s.h - (P <= 0 ? 0 : P <= flange ? y / 2 : (flange * s.tf / 2 + (P - flange) * (s.tf + y) / 2) / P), T = s.a * fy - P;
    return [[slab, s.h + tc - slab / (0.85 * 25e3 * bEff) / 2], [P, zc], [-T, (s.a * fy * s.h / 2 - P * zc) / T]] as const;
  };
  it('over the whole catalogue and every degree of interaction the forces balance, and Mn is their couple about any point', () => {
    const spec = { kind: 'beam' as const, fc: 25, bEff: 12, tc: 0.12 };
    let seen = 0;
    for (const p of ALL_PROFILES) {
      if (!p.tw || !p.tf || !['I', 'H'].includes(familyToShape(p.family))) continue;
      const s = { ...ipe, b: p.b / 1e3, h: p.h / 1e3, tw: p.tw / 1e3, tf: p.tf / 1e3, a: p.a / 1e4 }, full = s.a * s.fy * 1e3;
      for (const eta of [0.25, 0.4, 0.55, 0.7, 0.85, 0.99]) {
        const b = blocks(s, spec.tc, spec.bEff, eta * full), { mn } = compositeBeamMoment(s, spec, eta * full);
        expect(Math.abs(b.reduce((sum, [f]) => sum + f, 0)) / full, `${p.name} at ${eta}`).toBeLessThan(1e-12);
        for (const about of [0, s.h / 2, s.h + spec.tc]) expect(b.reduce((sum, [f, z]) => sum + f * (z - about), 0) / mn, `${p.name} at ${eta}`).toBeCloseTo(1, 10);
      }
      const a = full / (0.85 * 25e3 * spec.bEff);
      if (a <= spec.tc) expect(compositeBeamMoment(s, spec, Infinity).mn / (full * (s.h / 2 + spec.tc - a / 2))).toBeCloseTo(1, 12);
      seen++;
    }
    expect(seen).toBeGreaterThan(500);
  });

  it('the moment does not jump where the axis leaves the slab, root fillets included', () => {
    const spec = { kind: 'beam' as const, fc: 25, bEff: 1.5, tc: 0.12 }, T = ipe.a * 235e3;
    expect(compositeBeamMoment(ipe, spec, T - 0.01).mn).toBeCloseTo(compositeBeamMoment(ipe, spec, T).mn, 2);
  });

  it('a precast form under the slab gives height, and what this code does not rule on it is said', () => {
    const spec = { kind: 'beam' as const, fc: 25, bEff: 1.5, tc: 0.08 }, form = { ...spec, precast: { h: 0.06 } };
    const plain = compositeBeamMoment(ipe, spec, Infinity), over = compositeBeamMoment(ipe, form, Infinity);
    expect(over.pnaInSlab).toBe(true);
    expect(over.mn - plain.mn).toBeCloseTo(ipe.a * ipe.fy * 1000 * 0.06, 6);
    const held = (s: typeof spec) => compositeCheckRows(ipe, s, { L: 6 }, [{ n: 0, mStrong: 50, mWeak: 0, v: 10, x: 3, comboName: 'C' }]).filter((r) => r.status === 'notVerified').map((r) => r.titleKey);
    expect(held(form)).toEqual(['check.composite.precastFlange', 'check.composite.precastStud']);
    expect(held(spec)).toEqual([]);
  });

  it('a deck raises the slab by its ribs and takes Rg·Rp off the studs (I3.2c, I8.2a)', () => {
    const deck = { hF: 0.075, ribs: 'perpendicular' as const, perRib: 2 }, spec = { kind: 'beam' as const, fc: 25, bEff: 1.5, tc: 0.12 };
    expect(compositeBeamMoment(ipe, { ...spec, deck }, Infinity).mn - compositeBeamMoment(ipe, spec, Infinity).mn).toBeCloseTo(0.00538 * 235 * 1000 * 0.075, 6);
    const sum = (d?: typeof deck) => compositeCheckRows(ipe, { ...spec, studs: { count: 10, d: 0.019, fu: 415 }, ...(d ? { deck: d } : {}) }, { L: 6 }, []).find((r) => r.titleKey === 'check.composite.degree')!.inputs[0]!.value as number;
    const A = Math.PI * 0.019 ** 2 / 4 * 1000;
    expect(sum(deck)).toBeCloseTo(10 * 0.85 * 0.6 * A * 415, 2);
    expect(sum()).toBeCloseTo(10 * Math.min(0.75 * A * 415, 0.5 * A * Math.sqrt(25 * ecOf(25))), 2);
  });

  it('takes φv = 1,00 for a declared rolled I within h/tw ≤ 2,24·√(E/Fy) only, 0,90 otherwise (AISC 360-10 G2.1(a))', () => {
    const shear = (shape: typeof ipe & { rolled?: boolean }) => compositeCheckRows(shape, { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 }, { L: 6 },
      [{ n: 0, v: 50, mStrong: 10, mWeak: 0, comboName: 'U', x: 0 }]).find((r) => r.titleKey === 'check.composite.shear')!;
    const aw = 0.3 * 0.0071;
    expect(shear({ ...ipe, rolled: true }).capacity).toBeCloseTo(1.0 * 0.6 * 235 * aw * 1000, 6);
    expect(shear(ipe).capacity).toBeCloseTo(0.9 * 0.6 * 235 * aw * 1000, 6);
  });

  it('reads a filled tube\'s shear on the webs\' flat depth, h − 3t (G4)', () => {
    const v = compositeCheckRows(rhs, { kind: 'filled', fc: 30 }, { L: 4 }, [{ n: -100, v: 20, mStrong: 0, mWeak: 0, comboName: 'U', x: 0 }])
      .find((r) => r.titleKey === 'check.composite.shear')!;
    expect(v.capacity).toBeCloseTo(0.9 * 0.6 * rhs.fy * 2 * (rhs.h - 3 * rhs.t!) * rhs.t! * 1000, 2);
  });
});
