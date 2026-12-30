import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import type { ColumnDemand } from '../../column-row';
import type { PunchingDemand } from '../../punching-row';
import type { SlabDemand } from '../../slab-row';
import type { WallDemand } from '../../wall-row';
import { barArea, groupsArea } from '../../bars';
import { rulesFor } from '../../codes';
import { concreteClasses, concreteModulus } from '../../concrete-classes';
import { makeFmt } from '../../format';
import { designFlexure, stripCapacity } from '../../nbr6118/section';
import { SHEET_CODES, sheetCodeOfOption } from '../../types';
import { sideBarsPlaced } from '../../side-bars';
import { TCVN5574_LINE } from '../line';
import { accidentalEccentricity, alpha2, l0anOf, lanOf, lapOf, mcrcOf, muMin, tcvnMat } from '../basis';
import { MECHANICS } from '../../codes/members/mechanics';
import { creepOf, limitRatio, tcvn5574Deflection } from '../deflection';
import { leastSteel } from '../beam-flexure';
import { axisOf, lengthFactor, tieDiaFor } from '../column-design';
import { columnContour, punchingRatio } from '../punching-geometry';
import { capacityOf, inclinedCapacity, phiNOf, shearState } from '../shear';
import { crackingTorque, faceTorque, momentLeft, NEGLECTED, sideSteel, stripTorque, torsionCheck } from '../torsion';
import { horizontalFor, panelShear } from '../wall';
import { tcvn5574Rules } from '..';

const f = makeFmt('.');
const B25 = tcvnMat({ fc: 25, fy: 400 });
const failing = (r: { verifications: Array<{ ok: boolean; label: string }> }) => r.verifications.filter((v) => !v.ok).map((v) => v.label);

describe('materials (6.1, 6.2)', () => {
  it('B25 and CB400-V as the tables of the code print them, γb1 = 0.9 on Rb and Rbt', () => {
    expect([B25.rb / 0.9, B25.rbt / 0.9, B25.rbSer, B25.rbtSer, B25.eb]).toEqual([expect.closeTo(14.5, 9), expect.closeTo(1.05, 9), 18.5, 1.55, 30000]);
    expect([B25.rs, B25.rsc, B25.rsw]).toEqual([350, 350, 280]);
    expect(tcvnMat({ fc: 25, fy: 400 }, true).rb).toBeCloseTo(14.5 * 0.9 * 0.85, 9);
    expect(tcvnMat({ fc: 25, fy: 500 }).rsc).toBe(400);
    expect(tcvnMat({ fc: 25, fy: 600 }).rs).toBe(520);
  });

  it('ξR of the design tables: 0.583, 0.533 and 0.493 for CB300-V, CB400-V and CB500-V', () => {
    for (const [fy, xi, alpha] of [[300, 0.583, 0.413], [400, 0.533, 0.391], [500, 0.493, 0.372]] as const) {
      const t = tcvnMat({ fc: 25, fy });
      expect(Math.abs(t.xiR - xi)).toBeLessThan(6e-4);
      expect(Math.abs(t.xiR * (1 - t.xiR / 2) - alpha)).toBeLessThan(6e-4);
    }
  });

  it('strengths never fall as the class rises', () => {
    fc.assert(fc.property(fc.double({ min: 8, max: 100, noNaN: true }), fc.double({ min: 0, max: 20, noNaN: true }), (b, more) => {
      const lo = tcvnMat({ fc: b, fy: 400 }), hi = tcvnMat({ fc: Math.min(100, b + more), fy: 400 });
      for (const k of ['rb', 'rbt', 'rbSer', 'rbtSer', 'eb'] as const) expect(hi[k]).toBeGreaterThanOrEqual(lo[k] - 1e-9);
    }), { numRuns: 200, seed: 3 });
  });
});

describe('bending (8.1.2)', () => {
  it('a singly reinforced section is As = ξ·Rb·b·h0/Rs with ξ = 1 − √(1 − 2·αm)', () => {
    fc.assert(fc.property(fc.constantFrom(15, 20, 25, 30, 40, 60), fc.constantFrom(300, 400, 500), fc.double({ min: 0.05, max: 0.95, noNaN: true }), fc.double({ min: 0.15, max: 0.6, noNaN: true }), fc.double({ min: 0.25, max: 1.2, noNaN: true }), (cls, fy, share, b, h) => {
      const t = tcvnMat({ fc: cls, fy }), d = h - 0.04, alphaR = t.xiR * (1 - t.xiR / 2);
      const m = share * alphaR * t.rb * 1000 * b * d * d, alpha = m / (t.rb * 1000 * b * d * d);
      const as = (1 - Math.sqrt(1 - 2 * alpha)) * t.rb * b * d / t.rs;
      expect(designFlexure({ b, h }, t, m, 0, d, 0.04).as / (as * 1e4)).toBeCloseTo(1, 3);
      expect(stripCapacity({ b, h, layers: [{ depth: d, area: as }] }, t) / m).toBeCloseTo(1, 3);
    }), { numRuns: 200, seed: 5 });
  });

  it('least steel: 0.1 % of b·h0, and Mcrc or 15 % more where Mult stays under Mcrc = 1.3·W·Rbt,ser', () => {
    const least = leastSteel(B25, 0.25, 0.5, 0.46);
    expect(least.ratio).toBeCloseTo(0.001 * 0.25 * 0.46 * 1e4, 9);
    const crack = mcrcOf(B25, 0.25 * 0.25 / 6);
    expect(crack).toBeCloseTo(1.3 * 0.25 * 0.25 / 6 * 1550, 9);
    expect(stripCapacity({ b: 0.25, h: 0.5, layers: [{ depth: 0.46, area: least.crack * 1e-4 }] }, B25)).toBeCloseTo(crack, 1);
    expect(least.at(100)).toBeCloseTo(Math.max(least.ratio, least.crack), 9);
    expect(least.at(1.2)).toBeCloseTo(Math.max(least.ratio, Math.min(1.38, least.crack)), 9);
  });
});

describe('shear on inclined sections (8.1.3)', () => {
  it('is the least of Qb(C) + Qsw(C) over every C from h0 to 3·h0', () => {
    fc.assert(fc.property(fc.double({ min: 0.15, max: 0.6, noNaN: true }), fc.double({ min: 0.2, max: 1.2, noNaN: true }), fc.double({ min: 0, max: 800, noNaN: true }), fc.double({ min: 0.1, max: 1, noNaN: true }), (b, d, qsw, phi) => {
      let least = Infinity;
      for (let i = 0; i <= 4000; i++) {
        const c = d * (1 + i / 2000), base = B25.rbt * 1000 * b * d * phi;
        least = Math.min(least, Math.min(2.5 * base, Math.max(0.5 * base, 1.5 * base * d / c)) + 0.75 * qsw * Math.min(c, 2 * d));
      }
      const got = inclinedCapacity(B25.rbt, b, d, qsw, phi);
      expect(got).toBeLessThanOrEqual(least + 1e-6);
      expect(got).toBeGreaterThanOrEqual(least * (1 - 1e-4) - 1e-6);
    }), { numRuns: 120, seed: 7 });
  });

  it('more stirrups never give less, nor does tension give more', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 600, noNaN: true }), fc.double({ min: 0, max: 200, noNaN: true }), fc.double({ min: -1.5, max: 0, noNaN: true }), (q, more, sigma) => {
      expect(capacityOf(B25, 0.3, 0.55, q + more)).toBeGreaterThanOrEqual(capacityOf(B25, 0.3, 0.55, q) - 1e-9);
      expect(capacityOf(B25, 0.3, 0.55, q, phiNOf(B25, sigma))).toBeLessThanOrEqual(capacityOf(B25, 0.3, 0.55, q) + 1e-9);
    }), { numRuns: 200, seed: 9 });
  });

  it('the stirrups it asks for carry the shear, and none are asked under 0.5·Rbt·b·h0', () => {
    const alone = 0.5 * 0.9 * 1.05 * 1000 * 0.25 * 0.46;
    expect(shearState(B25, 0.25, 0.5, 0.46, alone * 0.99, 0)).toMatchObject({ swReq: 0, swMin: 0 });
    for (const vd of [60, 120, 200, 300]) {
      const s = shearState(B25, 0.25, 0.5, 0.46, vd, 0);
      expect(capacityOf(B25, 0.25, 0.46, s.swReq * 1e-4 * 280 * 1000)).toBeGreaterThanOrEqual(vd - 1e-6);
      expect(s.swReq).toBeGreaterThanOrEqual(s.swMin);
      expect(s.sMax).toBeCloseTo(Math.min(0.23, 0.3, 0.945 * 1000 * 0.25 * 0.46 ** 2 / vd), 9);
    }
  });
});

describe('torsion (8.1.4)', () => {
  it('the strip is 0.1·Rb·b²·h, and one face is Msw + Ms at C = 2·Z2 + Z1 or less', () => {
    expect(stripTorque(B25, 0.3, 0.6)).toBeCloseTo(0.1 * 13.05 * 1000 * 0.09 * 0.6, 9);
    const q = 100, as = 6e-4, z1 = 0.3, z2 = 0.6, ns = 350e3 * as;
    expect(q * z1 / ns).toBeLessThan(0.5);
    expect(faceTorque(B25, q, as, z1, z2)).toBeCloseTo(z2 * (q * z1 * z1 / (2 * z2 + z1) + 0.5 * 2 * q * z1), 9);
  });

  it('a side counts its own bars and those at its two corners, once each', () => {
    const faces = { top: [{ count: 2, dia: 12 }], bottom: [{ count: 2, dia: 20 }, { count: 2, dia: 16 }] };
    expect(sideSteel({}, faces)).toBeCloseTo((barArea(12) + barArea(20)) * 1e-4, 12);
    expect(sideSteel({ torsionLong: { count: 4, dia: 10, perSide: 2 } }, faces)).toBeCloseTo((2 * barArea(10) + barArea(12) + barArea(20)) * 1e-4, 12);
  });

  it('leaves a face the moment that closes (T/T0)² + (M/M0)² = 1', () => {
    const st = { dia: 10, legs: 2, spacing: 0.1 }, as = 9.4, q1 = barArea(10) * 1e-4 / 0.1 * B25.rsw * 1000, t0 = faceTorque(B25, q1, as * 1e-4, 0.3, 0.5);
    for (const share of [0, 0.3, 0.6, 0.9]) expect((share ** 2) + momentLeft(B25, 0.3, 0.5, as, share * t0, st) ** 2).toBeCloseTo(1, 9);
    expect(momentLeft(B25, 0.3, 0.5, as, 1.2 * t0, st)).toBe(0);
  });

  it('every ratio grows with the torque and with the shear', () => {
    const base = { b: 0.3, h: 0.5, d: 0.45, phiN: 1, mPos: 0.4, mNeg: 0, faces: { bottom: 6e-4, top: 3e-4, side: 4e-4 }, stirrups: { dia: 10, legs: 2, spacing: 0.1 } };
    let last = 0;
    for (const k of [0, 0.5, 1, 1.5, 2]) {
      const r = torsionCheck(B25, { ...base, td: 8 * k, vd: 50 * k });
      expect(r.ratio).toBeGreaterThanOrEqual(last);
      last = r.ratio;
    }
  });
});

describe('punching (8.1.6)', () => {
  it('an interior column: u = 2·(a + b + 2·h0) and Wb = (a + h0)·((a + h0)/3 + b + h0)', () => {
    fc.assert(fc.property(fc.double({ min: 0.2, max: 1, noNaN: true }), fc.double({ min: 0.2, max: 1, noNaN: true }), fc.double({ min: 0.08, max: 0.4, noNaN: true }), (a, b, h0) => {
      const c = columnContour(a, b, h0, false, false), x = a + h0, y = b + h0;
      expect(c.u).toBeCloseTo(2 * (x + y), 9);
      expect(c.wx).toBeCloseTo(x * (x / 3 + y), 9);
      expect(c.wy).toBeCloseTo(y * (y / 3 + x), 9);
      expect(Math.hypot(c.ex, c.ey)).toBeLessThan(1e-12);
    }), { numRuns: 100, seed: 11 });
  });

  it('an open contour is shorter and off the column, and the moments count up to half the force', () => {
    const inside = columnContour(0.4, 0.4, 0.18, false, false), edge = columnContour(0.4, 0.4, 0.18, true, false), corner = columnContour(0.4, 0.4, 0.18, true, true);
    expect(edge.u).toBeCloseTo(2 * (0.4 + 0.09) + 0.58, 9);
    expect(corner.u).toBeCloseTo(2 * (0.4 + 0.09), 9);
    expect(edge.ex).toBeGreaterThan(0);
    const of = (c: typeof inside, m: number) => punchingRatio(c, B25.rbt, 0.18, 200, 0, m);
    expect(of(inside, 0).ratio).toBeCloseTo(200 / (945 * inside.u * 0.18), 9);
    expect(of(inside, 500).ratio).toBeCloseTo(1.5 * of(inside, 500).force, 9);
    expect(of(edge, 0).ratio).toBeGreaterThan(of(inside, 0).ratio);
    expect(of(corner, 0).ratio).toBeGreaterThan(of(edge, 0).ratio);
  });
});

describe('anchorage and laps (10.3.5, 10.3.6)', () => {
  it('L0,an = Rs·Ø/(4·Rbond) with Rbond = 2.5·Rbt, a tenth less past Ø32', () => {
    expect(l0anOf(B25, 20)).toBeCloseTo(0.005 * 350 / (2.5 * 0.945), 9);
    expect(l0anOf(B25, 36) / 0.036).toBeCloseTo(l0anOf(B25, 20) / 0.02 / 0.9, 9);
    expect(lanOf(B25, 20)).toBeCloseTo(l0anOf(B25, 20), 9);
    expect(lanOf(B25, 20, false)).toBeCloseTo(0.75 * l0anOf(B25, 20), 9);
    expect([alpha2(0.5, true), alpha2(1, true), alpha2(0.5, false), alpha2(1, false)]).toEqual([1.2, 2, 0.9, expect.closeTo(1.2, 12)]);
    expect(lapOf(B25, 20, true, 0.5)).toBeCloseTo(1.2 * l0anOf(B25, 20), 9);
  });
});

describe('columns (8.1.2.4, 10.3.3, 10.3.4)', () => {
  const d: ColumnDemand = { key: 'column:1:0', name: 'C1', b: 0.3, h: 0.4, length: 3.6, lu: 3.1, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu: 1200, mxTop: 60, mxBot: -40, myTop: 20, myBot: -15, vx: 30, vy: 15 }] };

  it('Ncr and η by hand on a symmetric layout', () => {
    const t = tcvnMat({ fc: 25, fy: 400 }, true), area = barArea(20) * 1e-4;
    const bars = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: 0.11 * i!, y: 0.16 * j!, area }));
    const r = axisOf(d, t, d.cases[0]!, bars, 'x', 0.8);
    const l0 = 0.8 * 3.6, e0 = 60 / 1200, de = Math.max(0.15, e0 / 0.4);
    const D = (0.15 * 30000 * (0.3 * 0.4 ** 3 / 12) / (2 * (0.3 + de)) + 0.7 * 2e5 * 4 * area * 0.16 ** 2) * 1000, ncr = Math.PI ** 2 * D / l0 ** 2;
    expect(r.ncr).toBeCloseTo(ncr, 6);
    expect(r.total).toBeCloseTo(60 / (1 - 1200 / ncr), 6);
    expect(accidentalEccentricity(0.4, 3.6)).toBeCloseTo(0.4 / 30, 12);
    expect([lengthFactor({ psiTop: 1, psiBot: 1 }, false), lengthFactor({ psiTop: 99, psiBot: 1 }, false), lengthFactor({ psiTop: 99, psiBot: 99 }, false), lengthFactor({ psiTop: 1, psiBot: 1 }, true)]).toEqual([0.8, 0.9, 1, 1.2]);
    expect([muMin(10), muMin(17), muMin(52), muMin(87), muMin(200)]).toEqual([0.001, 0.001, expect.closeTo(0.00175, 12), 0.0025, 0.0025]);
    expect([tieDiaFor(16), tieDiaFor(25), tieDiaFor(32), tieDiaFor(40)]).toEqual([6, 8, 8, 10]);
  });

  it('proposes a cage that verifies, and one past its critical force does not', () => {
    const ctx = { mat: { fc: 25, fy: 400 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] };
    expect(failing(tcvn5574Rules.columnRow(d, ctx, undefined, f))).toEqual([]);
    const slim = tcvn5574Rules.columnRow({ ...d, b: 0.25, h: 0.25, length: 8, lu: 8 }, ctx, { corner: 12, nx: 0, dx: 12, ny: 0, dy: 12, tieDia: 6, tieSpacing: 0.15 }, f);
    expect(failing(slim)).toContain('rcSheets.tcvn5574.v.ncr');
    expect(slim.status).toBe('fail');
  });
});

describe('walls (8.1.7, 10.3.3)', () => {
  it('the horizontal bars it asks give the panel its shear', () => {
    fc.assert(fc.property(fc.double({ min: 1, max: 700, noNaN: true }), fc.double({ min: 2e-4, max: 4e-3, noNaN: true }), fc.double({ min: -50, max: 1500, noNaN: true }), (v, asv, n) => {
      const ash = horizontalFor(B25, v, asv, n);
      if (!Number.isFinite(ash)) return expect(asv * 350e3 + n).toBeLessThanOrEqual(1e-9);
      expect(panelShear(B25, 0.2, ash * (1 + 1e-9), asv, n)).toBeGreaterThanOrEqual(Math.min(v, 0.3 * B25.rb * 200) * (1 - 1e-6));
    }), { numRuns: 200, seed: 13 });
  });

  it('a proposal that verifies, its end bars 50 mm or more clear of each other', () => {
    const w: WallDemand = { key: 'wall:1', name: 'W1', length: 3, height: 3.3, thickness: 0.2, baseElements: 4, combos: [{ combo: 'U', pu: 1200, mu: 1500, vu: 350, muV: 5, muH: 3 }] };
    const r = tcvn5574Rules.wallRow(w, { mat: { fc: 25, fy: 400 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20] }, undefined, f);
    expect(failing(r)).toEqual([]);
    if (r.adopted.boundary) expect(r.adopted.boundary.pitch! - r.adopted.boundary.diameter / 1000).toBeGreaterThanOrEqual(0.05 - 1e-9);
    const heavy = tcvn5574Rules.wallRow({ ...w, combos: [{ ...w.combos[0]!, vu: 0.31 * 0.3 * 14500 * 0.6 }] }, { mat: { fc: 25, fy: 400 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20] }, undefined, f);
    expect(failing(heavy)).toEqual([]);
    const crushed = tcvn5574Rules.wallRow({ ...w, combos: [{ ...w.combos[0]!, vu: 0.31 * 11092.5 * 0.6 }] }, { mat: { fc: 25, fy: 400 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20] }, undefined, f);
    expect(failing(crushed)).toContain('rcSheets.v.wallShear');
  });
});

describe('beam, slab and punching rows', () => {
  const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
  const L = 6, ctx = { mat: { fc: 25, fy: 400 }, cover: 0.025, stirrupDia: 8, diameters: [12, 16, 20, 25], torsion: 'equilibrium' as const };
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 120 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 80 * Math.abs(1 - 2 * x / L) }; });
  const beam: BeamDemand = {
    key: 'beam:1:0', name: 'D1', length: L, b: 0.25, h: 0.5, start: env(0, 0, 0), span: env(3, 120, 0), end: env(L, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 80 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: 0, mSpan: 120, mEnd: 0, mPos: 120, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 80, nV: 0, t: 0 }],
    env: stations, line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'D' },
  };

  it('a beam verifies as proposed, and its line covers the envelope', () => {
    const r = tcvn5574Rules.beamRow(beam, ctx, undefined, f);
    expect(failing(r)).toEqual([]);
    expect(r.flexure.find((x) => x.section === 'span' && x.sign === 'pos')!.phiMn).toBeGreaterThanOrEqual(120);
    expect(tcvn5574Rules.beamLine([r], ctx, undefined, f).utilization).toBeLessThanOrEqual(1 + 1e-6);
  });

  it('torsion past a quarter of the cracking moment is designed; on too thin a web it fails', () => {
    const twisted = (t: number) => tcvn5574Rules.beamRow({ ...beam, tu: { value: t }, combos: beam.combos.map((k) => ({ ...k, t })) }, ctx, undefined, f);
    expect(failing(twisted(10))).toEqual([]);
    expect(twisted(10).verifications.some((v) => v.label === 'rcSheets.tcvn5574.v.torsionShear')).toBe(true);
    expect(failing(twisted(45))).toContain('rcSheets.tcvn5574.v.torsionShear');
  });

  it('the bars at the corners belong to the faces, and those between them stand on the sides', () => {
    const wide = { ...ctx, diameters: [10, ...ctx.diameters] }, column = { kind: 'column' as const, half: 0.2 }, post = { b: 0.4, h: 0.4 };
    const twisted = (t: number, h = 0.5) => tcvn5574Rules.beamRow({ ...beam, h, ends: { start: column, end: column }, posts: { start: post, end: post }, supportHalf: { start: 0.2, end: 0.2 }, tu: { value: t }, combos: beam.combos.map((k) => ({ ...k, t })), env: stations.map((e) => ({ ...e, t })) } as BeamDemand, wide, undefined, f);
    for (const r of [twisted(10), twisted(18), twisted(18, 0.9)]) {
      expect(failing(r)).toEqual([]);
      const a = r.adopted, side = sideSteel(a, a), got = torsionCheck(B25, {
        b: r.b, h: r.h, d: r.flexure[0]!.d, td: r.demand.tu.value, vd: 0, phiN: 1, mPos: 0, mNeg: 0, stirrups: a.stirrups,
        faces: { bottom: groupsArea(a.bottom) * 1e-4, top: groupsArea(a.top) * 1e-4, side },
      });
      expect(got.shear).toBeLessThan(1);
      expect(r.req.twist).toMatchObject({ none: NEGLECTED * crackingTorque(B25, r.b, r.h), full: r.demand.tu.value, beside: true });
      const line = tcvn5574Rules.beamLine([r], wide, undefined, f), { perSide } = sideBarsPlaced(a);
      expect(line.utilization, failing(line).join()).toBeLessThanOrEqual(1 + 1e-6);
      expect((line.sides ?? []).reduce((n, s) => n + s.count, 0)).toBe(2 * perSide);
      expect((line.sides ?? []).every((s) => s.torsion)).toBe(true);
    }
    expect(sideBarsPlaced(twisted(18, 0.9).adopted).perSide).toBeGreaterThanOrEqual(2);
  });

  it('a cut of the line leaves the torque its share of the moment', () => {
    const q = { demand: { b: 0.25, h: 0.5 }, tension: [{ count: 3, dia: 20 }], compression: [{ count: 2, dia: 12 }], sd: 8, sagging: true }, st = { dia: 8, legs: 2, spacing: 0.1 };
    const [alone, both] = TCVN5574_LINE.moments(ctx, [q, { ...q, torque: { td: 12, stirrups: st } }]);
    expect(both! / alone!).toBeCloseTo(momentLeft(B25, 0.25, 0.5, groupsArea(q.tension), 12, st), 12);
    expect(both!).toBeLessThan(alone! * 0.95);
  });

  it('a slab checks both shears of one element together', () => {
    const face = (value: number) => ({ value, source: { combo: 'U' } });
    const slab = (qBoth: { x: number; y: number }): SlabDemand => ({ key: 'slab:1', name: 'S1', lx: 4, ly: 5, h: 0.12, m: { bottomX: face(10), bottomY: face(6), topX: face(0), topY: face(0) }, q: { x: face(35), y: face(30) }, combos: [{ combo: 'U', bottomX: 10, bottomY: 6, topX: 0, topY: 0, qx: 35, qy: 30, qBoth }] });
    const row = (q: { x: number; y: number }) => tcvn5574Rules.slabRow(slab(q), { mat: { fc: 25, fy: 400 }, cover: 0.02, diameters: [8, 10] }, undefined, f);
    expect(failing(row({ x: 20, y: 15 }))).toEqual([]);
    expect(failing(row({ x: 35, y: 30 }))).toEqual(['rcSheets.tcvn5574.v.slabShearBoth']);
    expect(row({ x: 20, y: 15 }).faces.bottomX.sMax).toBeCloseTo(0.2, 9);
  });

  it('an interior column with no moment is F/(Rbt·u·h0)', () => {
    const at = (i: number, j: number) => ({ x: 3 * i, y: 3 * j, z: 3 }), shell = (id: number, i: number, j: number) => ({ elementId: id, nodeIds: [i + 3 * j + 1, i + 3 * j + 2, i + 3 * j + 5, i + 3 * j + 4], points: [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] });
    const demand: PunchingDemand = {
      key: 'punch:5', name: 'N5', thickness: 0.2, adjoining: [shell(1, 0, 0), shell(2, 1, 0), shell(3, 1, 1), shell(4, 0, 1)],
      joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102, forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 700, axialAbove: 400, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
    };
    const r = tcvn5574Rules.punchingRow(demand, { fc: 25, fy: 400, cover: 0.025, topBarDia: 10 }, f), h0 = 0.165;
    expect(r.utilization).toBeCloseTo(300 / (945 * 4 * (0.4 + h0) * h0), 9);
    expect(r.status).toBe('ok');
    const moved = tcvn5574Rules.punchingRow({ ...demand, joint: { ...demand.joint, forces: [{ ...demand.joint.forces[0]!, unbalancedMomentX: 40 }] } }, { fc: 25, fy: 400, cover: 0.025, topBarDia: 10 }, f), a = 0.4 + h0;
    expect(moved.utilization).toBeCloseTo(r.utilization + 20 / (945 * h0 * a * a * 4 / 3), 9);
  });
});

describe('deflection (8.2.3)', () => {
  const code = tcvn5574Deflection(MECHANICS), L = 6;
  const state = (w: number) => ({ m: w * L * L / 8, k: 5 * w * L ** 4 / 384 });
  const none = { k: 0, m: 0 };
  const at = (dead: number, live: number, As = 6e-4) => code.check({ member: 'beam', L, ends: 'simple', fc: 25, fy: 400, settings: { sustained: 0.3 }, section: { b: 0.25, h: 0.5, d: 0.46, dPrime: 0.04, As, AsPrime: 0, AsReq: As },
    service: { dead: state(dead), live: state(live), roof: none, names: { dead: 'D', live: 'L', roof: '' } } } as never, f);

  it('up to Mcrc: 0.85·Eb at once and Eb/(1 + φb,cr) in time, on the transformed section', () => {
    const n = (e: number) => 2e5 / e, EI = (e: number) => { const a = (n(e) - 1) * 6e-4, A = 0.125 + a, y = (0.125 * 0.25 + a * 0.46) / A; return e * 1000 * (0.25 * 0.125 / 12 + 0.125 * (y - 0.25) ** 2 + a * (0.46 - y) ** 2); };
    const plain = (e: number) => e * 1000 * 0.25 * 0.125 / 12;
    const got = at(3, 0).line.ratio! * L / 200, by = (stiff: (e: number) => number) => state(3).k / stiff(30000 / 3.5);
    expect(got).toBeGreaterThanOrEqual(by(EI) * 0.999);
    expect(got).toBeLessThanOrEqual(by(plain) * 1.001);
  });

  it('grows with the load and falls with the steel, past cracking too', () => {
    let last = 0;
    for (const w of [2, 5, 8, 12, 16, 20, 25]) {
      const r = at(w, w / 2).line.ratio!;
      expect(r).toBeGreaterThan(last);
      expect(at(w, w / 2, 12e-4).line.ratio!).toBeLessThanOrEqual(r + 1e-9);
      last = r;
    }
  });

  it('φb,cr and the limits as the tables give them', () => {
    expect([creepOf(15), creepOf(25), creepOf(40), creepOf(90)]).toEqual([3.4, 2.5, 1.9, 1.4]);
    expect([limitRatio(3), limitRatio(6), limitRatio(15), limitRatio(24), limitRatio(40)]).toEqual([150, 200, 225, 250, 300]);
  });
});

it('TCVN 5574:2018 is Vietnam\'s, with its classes and moduli', () => {
  expect(rulesFor('tcvn5574-2018').beamLine).toBe(tcvn5574Rules.beamLine);
  expect(SHEET_CODES['tcvn5574-2018']).toMatchObject({ country: 'VN', maturity: 'provisional' });
  expect(sheetCodeOfOption('tcvn5574-2018')).toBe('tcvn5574-2018');
  expect(concreteClasses('tcvn5574-2018').map((k) => k.name)).toEqual(['B15', 'B20', 'B25', 'B30', 'B35', 'B40', 'B45', 'B50', 'B55', 'B60']);
  expect(concreteModulus('tcvn5574-2018', 25)).toBe(30000);
});
