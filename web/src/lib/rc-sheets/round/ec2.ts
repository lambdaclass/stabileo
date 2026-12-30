import { ec2CreepCoefficient } from '../../engine/design/eurocode/ec2-params';
import { UNBRACED_Q, effectiveLength, tieDiaMin, unbraced } from '../ec2/column-row';
import { lapLength, matOf, minClear, shearCapacity, strainAt, type Ec2Set, type Mat } from '../ec2/basis';
import { ruleTexts, tieLimits } from '../ec2/rules';
import { barArea } from '../bars';
import { CRITERION } from '../criteria';
import type { ConcreteLaw } from '../parabola-rect';
import { check, ratioOf, type ColumnAdopted, type Step } from '../types';
import { discArea, discShear, ringRadius, type RingBar } from './geometry';
import { axialsOf, planeOf } from './plane';
import { lawCapacity, type PlaneTuple, type RoundCapacity, type RoundLaw } from './section';
import { rectangleStep, spiralAsHoops } from './silent';
import type { RoundCase, RoundCode, RoundSpec } from './spec';

const KN = 1000;

/** 3.1.7(1): the parabola–rectangle, which needs none of the block's reduction where the zone narrows towards the edge (3.1.7(3)). */
export const concreteLaw = (m: Mat): ConcreteLaw => ({ peak: m.fcd, ec2: m.ec2, n: m.fck <= 50 ? 2 : 1.4 + 23.4 * ((90 - m.fck) / 100) ** 4 });

export function ec2Capacity(m: Mat, D: number, bars: readonly RingBar[]): RoundCapacity {
  const as = bars.reduce((s, b) => s + b.area, 0);
  const law: RoundLaw = { top: (c, depth) => strainAt(0, c, depth, m), steel: (eps) => Math.max(-m.fyd, Math.min(m.fyd, m.es * eps)), concrete: concreteLaw(m) };
  return lawCapacity(D, bars, law, { max: (m.fcd * (discArea(D) - as) + Math.min(m.fyd, m.es * m.ec2) * as) * KN, min: -m.fyd * as * KN });
}

export interface Reading { M01: number; M02: number; rm: number; lambda: number; lambdaLim: number; slender: boolean; ei: number; e0: number; e2: number; M2: number; MEd: number }

/** What 5.8 needs of a round member: i = D/4 and d = D/2 + is (5.35), `is` the radius of gyration of the ring of bars. */
export interface Member { set: Ec2Set; m: Mat; D: number; d: number; l0: number; phiEf: number; braced: boolean; as: number }

/** 5.8.3.1, 5.8.8 and 6.1(4) for one plane; `m1` and `m2` its first-order end moments, m2 the larger and m1 signed. As in the rectangular columns, the ends share the axial force and the imperfection bends both the same way. */
export function reading(x: Member, N: number, m1: number, m2: number): Reading {
  const { set: { p }, m, D } = x, Ac = discArea(D), comp = N > 0, ei = comp ? x.l0 / 400 : 0, e0 = Math.max(p.minEccLength ? x.l0 / p.minEccLength : D / 30, 0.02);
  const M02 = m2 + N * ei, M01 = m1 + N * ei, rm = x.braced && M02 > 1e-12 ? M01 / M02 : 1, n = N / (Ac * m.fcd * KN), lambda = x.l0 / (D / 4);
  const A = 1 / (1 + 0.2 * x.phiEf), C = x.braced ? 1.7 - rm : 0.7;
  const lambdaLim = n > 0 ? (p.lambdaLimPlain ?? p.lambdaLimCoeff * A * 1.1 * C) / Math.sqrt(n) : Infinity, slender = comp && lambda > lambdaLim;
  let e2 = 0;
  if (slender) {
    const nu = 1 + (x.as * m.fyd) / (Ac * m.fcd), kr = Math.min(1, Math.max(0, (nu - n) / (nu - 0.4)));
    const kphi = Math.max(1, 1 + (0.35 + m.fck / 200 - lambda / 150) * x.phiEf);
    e2 = (kr * kphi * (m.eyd / (0.45 * x.d)) * x.l0 * x.l0) / 10;
  }
  const M2 = N * e2, floor = comp ? N * e0 : 0;
  const MEd = !slender ? Math.max(M02, floor) : !x.braced ? Math.max(M02 + M2, floor) : Math.max(M02, Math.max(0.6 * M02 + 0.4 * M01, 0.4 * M02) + M2, M01 + M2 / 2, floor);
  return { M01, M02, rm, lambda, lambdaLim, slender, ei, e0, e2, M2, MEd };
}

/** Round columns by EN 1992-1-1 and the codes that keep its method: a spiral counts as hoops (9.5.3(1)). */
export const ec2Round = (set: Ec2Set): RoundCode => ({ d, c, fmt }) => {
  const D = d.b, Ac = discArea(D), { p } = set, m = matOf(c.mat.fc, c.mat.fy, p), texts = ruleTexts(set), braced = !unbraced(d);
  const { l0, k1, k2 } = effectiveLength(d.lu, d.psiTop, d.psiBot, braced), phiEf = ec2CreepCoefficient(c.mat.fc, (D / 2) * 1000);
  const planes = d.cases.map((cs) => ({ cs, plane: planeOf(cs) }));
  const read = (a: ColumnAdopted, area: number): RoundCase[] => {
    const member: Member = { set, m, D, d: D / 2 + ringRadius(D, a, c.cover) / Math.SQRT2, l0, phiEf, braced, as: area * 1e-4 };
    return planes.map(({ cs, plane }) => {
      const all = [...axialsOf(plane).map((N) => ({ N, r: reading(member, N, plane.m1, plane.m2) })), ...plane.inner.map((q) => ({ N: q.pu, r: reading(member, q.pu, q.m, q.m) }))];
      const { r } = all[0]!;
      const steps: Step[] = [
        { label: 'rcSheets.s.slenderness', formula: `λ = l0/i = 4·l0/D; ${texts.lambdaLim} (5.8.3.1)`, value: `${fmt(r.lambda, 1)} ≤ ${fmt(Number.isFinite(r.lambdaLim) ? r.lambdaLim : 0, 1)}?`, ok: !r.slender },
        { label: 'rcSheets.ec2.s.firstOrder', formula: `M01, M02 + NEd·ei, ei = l0/400 (5.2(7)); ${texts.e0.replace('h/30', 'D/30')} (6.1(4))`, value: `${fmt(r.M01)} · ${fmt(r.M02)} kN·m; ei = ${fmt(r.ei * 1000, 1)} mm` },
        ...(r.slender
          ? [{ label: 'rcSheets.s.magnifier', formula: `M2 = NEd·(1/r)·l0²/10, 1/r = Kr·Kφ·εyd/(0.45·d), d = D/2 + is (5.35)${braced ? '; MEd = max(M02; M0e + M2; M01 + M2/2)' : '; MEd = M02 + M2'} (5.8.8)`, value: `M2 = ${fmt(r.M2)} → MEd = ${fmt(r.MEd)} kN·m` }]
          : [{ label: 'rcSheets.ec2.s.med', formula: 'MEd = max(M02; NEd·e0)', value: `${fmt(r.MEd)} kN·m` }]),
      ];
      return { c: cs, plane, tuples: all.map(({ N, r: x }): PlaneTuple => ({ pu: N, m: x.MEd })), steps };
    });
  };
  const nMax = Math.max(0, ...d.cases.map((cs) => cs.pu)), cap = p.colMaxRatio * Ac * 1e4;
  const least = Math.max((p.colMinN * nMax) / (Math.min(m.fyd, p.colMinFydMax ?? Infinity) * KN), p.colMinAbs * Ac) * 1e4;
  const pool = c.diameters.filter((x) => x >= set.colBarMin && x <= 32), limits = (dia: number) => tieLimits(set, dia, D, D);
  const lap = (_: ColumnAdopted, dia: number) => lapLength(m, dia, true), hoopClause = limits(16).reduction < 1 ? '9.5.3(3), 9.5.3(4)' : '9.5.3(3)';
  const ties: RoundSpec['ties'] = {
    least: tieDiaMin, leastClause: '9.5.3(1)', leastText: 'Øt ≥ max(6 mm; Ø/4)',
    most: (dia) => { const t = limits(dia); return t.reduction * t.scl; }, mostClause: hoopClause, mostText: texts.tieSpacing.replace('min(b, h)', 'D').replace('Ømin', 'Ø'),
  };
  const s = d.sway;
  return {
    headers: ['NEd', 'MEd', 'VEd'],
    data: [
      { label: 'rcSheets.s.materials', formula: 'fck · fyk → fcd · fyd', value: `${fmt(m.fck, 0)} · ${fmt(m.fyk, 0)} → ${fmt(m.fcd)} · ${fmt(m.fyd)} MPa` },
      { label: 'rcSheets.s.height', formula: 'L · l', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
      { label: 'rcSheets.ec2.s.l0', formula: `k = Ψ/2 ≥ 0.1: k1 = ${fmt(k1, 2)}, k2 = ${fmt(k2, 2)}; ${braced ? 'l0 = 0.5·l·√((1 + k1/(0.45 + k1))(1 + k2/(0.45 + k2))) (5.15)' : 'l0 = l·max(√(1 + 10·k1·k2/(k1 + k2)); (1 + k1/(1 + k1))(1 + k2/(1 + k2))) (5.16)'}`, value: `${fmt(l0)} m` },
      { label: 'rcSheets.ec2.s.creep', formula: 'φ(∞,t0), RH 50 %, t0 = 28 d, h0 = D/2 (Annex B); φef = φ(∞,t0)·M0Eqp/M0Ed, M0Eqp/M0Ed = 1 (5.8.4(2))', value: fmt(phiEf, 2) },
      !s ? { label: 'rcSheets.s.nonSway', value: '' }
        : s.Q <= UNBRACED_Q + 1e-12 ? { label: 'rcSheets.s.storeyBraced', formula: 'Q = ΣNEd·Δ/(VEd·h) ≤ 1/11 → ΔM < 10 % (5.8.2(6))', value: `Q = ${fmt(s.Q, 3)}`, ok: true }
        : s.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: 'Q > 1/11 (5.8.2(6)); P-Delta (5.8.6)', value: `Q = ${fmt(s.Q, 3)}` }
        : { label: 'rcSheets.ec2.s.unbraced', formula: 'Q > 1/11 (5.8.2(6)): l0 by Eq. 5.16, C = 0.7, MEd = M02 + M2 (5.8.3.1, 5.8.8.2)', value: `Q = ${fmt(s.Q, 3)}` },
    ],
    cases: read,
    steel: {
      least, cap, most: cap, text: `${texts.colMin} (9.5.2(2)) ≤ As ≤ ${fmt(p.colMaxRatio)}·Ac (9.5.2(3))`,
      lines: (area) => [
        check('rcSheets.v.rhoMin', area >= least - 1e-6, { clause: '9.5.2(2)', demand: `${fmt(least)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(least, area) }),
        check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: '9.5.2(3)', demand: `${fmt((area / (Ac * 1e4)) * 100)} %`, capacity: `≤ ${fmt(p.colMaxRatio * 100, 0)} %` }),
      ],
    },
    bars: {
      dias: pool.length ? pool : [16], ties: 4, spiral: 4, clause: '9.5.2(4)',
      clear: (dia) => minClear(dia, c.aggregate), clearClause: '8.2(2)', clearText: `max(Ø; dg + 5 mm; 20 mm), dg = ${fmt(c.aggregate ?? 20, 0)} mm`,
      ...(set.colBarGapMax ? { pitch: { most: set.colBarGapMax, clause: '9.5.2(1)' } } : {}),
    },
    clause: { flexure: '6.1, 5.8.8', layout: '8.2(2), 9.5.2(3)', shear: '6.2.2(1), 6.2.3(3)', step: CRITERION },
    method: [{ label: 'rcSheets.round.s.method', formula: `σc = fcd·[1 − (1 − εc/εc2)ⁿ], εc2 = ${fmt(m.ec2 * 1000, 2)} ‰, εcu2 = ${fmt(m.ecu3 * 1000, 2)} ‰ (3.1.7(1), 6.1)`, value: '' }],
    capacity: (bars) => ec2Capacity(m, D, bars),
    shear: (a, x) => {
      const q = discShear(D, a, c.cover), asw = a.tieSpacing > 0 ? (q.legs * barArea(a.tieDia) * 1e-4) / a.tieSpacing : 0;
      return shearCapacity(q.bw, q.d, q.as, asw, m, p, (x.plane.puMin ?? x.plane.pu) / (Ac * KN)).vrd;
    },
    shearText: 'VRd = max(VRd,c(σcp); min(VRd,s; VRd,max)) (6.2.2, 6.2.3)', shearSection: rectangleStep(D, c.cover, fmt),
    ties, spiral: spiralAsHoops(c, ties),
    tensionAt: 'bars', splice: (a, _, below) => lap(a, Math.max(a.corner, below ?? a.corner)), lap,
    spliceClause: () => '8.7.3, 9.5.3(4)', spliceText: () => 'l0 = α6·lb,rqd ≥ max(0.3·α6·lb,rqd; 15·Ø; 200 mm), α6 = 1.5 (8.7.3)',
    before: (a) => [check('rcSheets.ec2.v.colBarMin', a.corner >= set.colBarMin, { clause: '9.5.2(1)', demand: `Ø${a.corner}`, capacity: `≥ Ø${set.colBarMin}` })],
    eurocodeBends: true,
  };
};
