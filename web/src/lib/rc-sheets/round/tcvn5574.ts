import { swayMagnified, storeySways } from '../column-sway';
import { CRITERION, withCriterion } from '../criteria';
import { strainAt } from '../nbr6118/section';
import { accidentalEccentricity, ES, lapOf, muMin, tcvnMat, type TcvnMat } from '../tcvn5574/basis';
import { lengthFactor, MAX_PITCH, SWAY_Q, SWAY_Q_MAX, tieDiaFor } from '../tcvn5574/column-design';
import { shearState, vrOf } from '../tcvn5574/shear';
import { materialSteps } from '../tcvn5574/steps';
import { check, ratioOf, type ColumnAdopted, type Step } from '../types';
import { discArea, discInertia, discShear, ringArea, ringRadius, type RingBar } from './geometry';
import { axialsOf, planeOf, type RoundPlane } from './plane';
import { lawCapacity, type PlaneTuple, type RoundCapacity, type RoundLaw } from './section';
import { rectangleStep, spiralAsHoops } from './silent';
import type { RoundCase, RoundCode, RoundSpec } from './spec';

const RHO_MAX = 0.05, RHO_DENSE = 0.03, MIN_DIA = 12, LAMBDA_MAX = 120, KN = 1000;
/** φl with the whole load long-term, as the rectangular columns take it. */
const PHI_L = 2;

export interface DiscSecondOrder { e0: number; ncr: number; eta: number; slender: boolean; stable: boolean; total: number }

/** 8.1.2.4 on the disc: h = D, and `area` cm² of bars evenly on a ring of radius `rs`, whose second moment is A·rs²/2 about any axis. */
export function discSecondOrder(t: TcvnMat, D: number, l0: number, ea: number, p: Pick<RoundPlane, 'pu' | 'm2'>, area: number, rs: number): DiscSecondOrder {
  const n = Math.max(0, p.pu), e0 = n > 1e-9 ? Math.max(p.m2 / n, ea) : 0, deltaE = Math.min(1.5, Math.max(0.15, e0 / D));
  const rigidity = ((0.15 * t.eb * discInertia(D)) / (PHI_L * (0.3 + deltaE)) + (0.7 * t.es * area * 1e-4 * rs * rs) / 2) * KN;
  const ncr = (Math.PI ** 2 * rigidity) / l0 ** 2, slender = l0 / (D / 4) > 14 + 1e-9 && n > 1e-9, stable = !slender || n < ncr * (1 - 1e-6);
  const eta = slender ? (stable ? 1 / (1 - n / ncr) : Infinity) : 1;
  return { e0, ncr, eta, slender, stable, total: n > 1e-9 ? n * e0 * eta : p.m2 };
}

/** 8.1.2 on the disc with the two-line diagram of 6.1.4; the bars stop at Rsc in compression. */
export function tcvnCapacity(t: TcvnMat, D: number, bars: readonly RingBar[]): RoundCapacity {
  const as = bars.reduce((s, b) => s + b.area, 0);
  const law: RoundLaw = { top: (c, depth) => strainAt(t, 0, c, depth), steel: (eps) => Math.max(-t.rs, Math.min(t.rsc, ES * eps)), concrete: t.law };
  return lawCapacity(D, bars, law, { max: (t.rb * (discArea(D) - as) + Math.min(t.rsc, ES * t.ec2) * as) * KN, min: -t.rs * as * KN });
}

/** Round columns by TCVN 5574. It gives a spiral no strength past its hoops'. */
export const tcvn5574Round: RoundCode = ({ d, c, fmt }) => {
  const D = d.b, Ag = discArea(D), t = tcvnMat(c.mat, true), length = Math.max(d.length, d.lu);
  const sways = storeySways(d, SWAY_Q) && !d.sway?.secondOrder, unstable = sways && d.sway!.Q > SWAY_Q_MAX + 1e-9;
  const factor = lengthFactor(d, sways), l0 = factor * length, lambda = l0 / (D / 4), ea = accidentalEccentricity(D, length);
  const raise = (q: PlaneTuple): PlaneTuple => ({ pu: q.pu, m: Math.max(q.m, Math.max(0, q.pu) * ea) });
  const planes = (unstable ? [] : d.cases).map((cs) => {
    const moved = sways ? 1 / (1 - Math.min(SWAY_Q_MAX, d.sway!.byCombo[cs.combo]?.Q ?? 0)) : 1;
    return { c: cs, plane: planeOf(moved > 1 + 1e-12 ? swayMagnified(cs, moved, { x: true, y: true }) : cs) };
  });
  const second = (a: ColumnAdopted, area: number, p: RoundPlane) => discSecondOrder(t, D, l0, ea, p, area, ringRadius(D, a, c.cover));
  const cases = (a: ColumnAdopted, area: number) => planes.map(({ c: cs, plane }): RoundCase => {
    const s = second(a, area, plane);
    const tuples = s.slender
      ? [...axialsOf(plane).map((pu) => ({ pu, m: s.total })), ...plane.inner.map((q) => ({ pu: q.pu, m: Math.max(q.m, s.total) }))]
      : [...plane.ends, ...plane.inner];
    const steps: Step[] = [
      { label: 'rcSheets.s.slenderness', formula: `ℓ0 = ${fmt(factor, 1)}·ℓ = ${fmt(l0)} m; ℓ0/(D/4) (8.1.2.4)`, value: `${fmt(lambda, 1)} ${s.slender ? '>' : '≤'} 14` },
      ...(s.slender ? [
        { label: 'rcSheets.tcvn5574.s.ncr', formula: 'π²·(0.15·Eb·I/(φl·(0.3 + δe)) + 0.7·Es·Is)/ℓ0², φl = 2', value: `${fmt(s.ncr, 0)} kN`, ok: s.stable },
        { label: 'rcSheets.tcvn5574.s.eta', formula: 'η = 1/(1 − N/Ncr); M = N·e0·η, e0 = max(M/N; ea)', value: `e0 = ${fmt(s.e0 * 1000, 0)} mm · η = ${s.stable ? fmt(s.eta, 3) : '∞'}`, ok: s.stable },
      ] : []),
    ];
    return { c: cs, plane, tuples: tuples.map(raise), steps };
  });

  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= 40), least = 2 * muMin(lambda) * Ag * 1e4, cap = RHO_MAX * Ag * 1e4, dense = RHO_DENSE * Ag * 1e4;
  const lap = (_: ColumnAdopted, dia: number, tension: boolean) => lapOf(t, dia, tension, 1);
  const ties: RoundSpec['ties'] = {
    least: tieDiaFor, leastClause: '10.3.4', leastText: 'Øw ≥ max(6 mm; 0.25·Ø)',
    most: (dia) => Math.min((15 * dia) / 1000, 0.5), mostClause: '10.3.4', mostText: 's ≤ min(15·Ø; 500 mm)',
  };
  return {
    headers: ['N', 'η·M', 'Q'],
    ...(unstable ? { stop: check('rcSheets.v.swayStable', false, { clause: withCriterion('8.1.2.4'), demand: `Q = ${fmt(d.sway!.Q, 3)}`, capacity: '≤ 1/3' }) } : {}),
    data: [
      ...materialSteps(t, fmt, true),
      { label: 'rcSheets.s.height', formula: 'ℓ', value: `${fmt(length)} m` },
      !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
        : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: 'P-Δ', value: `Q = ${fmt(d.sway.Q, 3)}` }
        : sways ? { label: 'rcSheets.is456.s.storeySway', formula: withCriterion('M = Mns + Ms/(1 − Q), Q > 0.05'), value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
        : { label: 'rcSheets.nbr6118.s.fixedNodes', formula: withCriterion('Q ≤ 0.05'), value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true },
    ],
    cases,
    steel: {
      least, cap, most: Math.max(least, dense), text: '2·(0.1 … 0.25 %)·Ac ≤ As ≤ 5 % (10.3.3)',
      lines: (area) => [
        check('rcSheets.v.rhoMin', area >= least - 1e-6, { clause: '10.3.3', demand: `${fmt(least)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(least, area) }),
        check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: withCriterion(), demand: `${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: `≤ ${fmt(RHO_MAX * 100, 0)} %` }),
      ],
    },
    bars: {
      dias: pool.length ? pool : c.diameters, ties: 6, spiral: 6, clause: withCriterion(),
      clear: (dia) => Math.max(0.05, dia / 1000), clearClause: '10.3.2', clearText: 'max(50 mm; Ø)', pitch: { most: MAX_PITCH, clause: '10.3.3' },
    },
    clause: { flexure: '8.1.2', layout: '10.3.3', shear: '8.1.3', step: CRITERION },
    method: [
      { label: 'rcSheets.nbr6118.s.method', formula: `εb2 = ${fmt(t.ecu * 1000, 1)} ‰; C = ∫σb dA, σb = Rb·εb/1.5 ‰ ≤ Rb (6.1.4); −Rs ≤ σs = Es·εs ≤ Rsc (8.1.2)`, value: '' },
      { label: 'rcSheets.is456.s.emin', formula: 'ea = max(ℓ/600; D/30; 10 mm) (8.1.2.2)', value: `${fmt(ea * 1000, 0)} mm` },
    ],
    capacity: (bars) => tcvnCapacity(t, D, bars),
    shear: (a, x) => {
      const s = discShear(D, a, c.cover);
      return Math.min(...axialsOf(x.plane).map((n) => vrOf(t, s.bw, shearState(t, s.bw, s.h, s.d, x.plane.v, n, ringArea(a) * 1e-4), { dia: a.tieDia, legs: s.legs, spacing: a.tieSpacing })));
    },
    shearText: 'Q ≤ min C (φn·Qb + Qsw) ≤ 0.3·φn·Rb·b·h0', shearSection: rectangleStep(D, c.cover, fmt),
    ties, spiral: spiralAsHoops(c, ties),
    tensionAt: 'edge',
    splice: (a, tension, below) => lap(a, Math.max(a.corner, below ?? a.corner), tension), lap,
    spliceClause: () => '10.3.6', spliceText: (tension) => `Llap = α2·L0,an, α2 = ${tension ? '2.0' : '1.2'} (10.3.6)`,
    before: (a, own) => {
      const falling = own.filter((x) => !second(a, ringArea(a), x.plane).stable).map((x) => x.c.combo);
      return [
        ...(falling.length ? [check('rcSheets.tcvn5574.v.ncr', false, { clause: '8.1.2.4', demand: falling.join(', '), capacity: 'N < Ncr' })] : []),
        check('rcSheets.tcvn5574.v.slenderness', lambda <= LAMBDA_MAX + 1e-9, { clause: '10.2.2', demand: `ℓ0/i = ${fmt(lambda, 1)}`, capacity: `≤ ${LAMBDA_MAX}`, ratio: lambda / LAMBDA_MAX }),
        check('rcSheets.is456.v.barDia', a.corner >= MIN_DIA, { clause: withCriterion(), demand: `Ø${a.corner}`, capacity: `≥ Ø${MIN_DIA}` }),
      ];
    },
    after: (a) => {
      const most = Math.min(a.corner / 100, 0.3);
      return ringArea(a) > dense + 1e-6 ? [check('rcSheets.v.tieSpacing', a.tieSpacing <= most + 1e-9, { clause: '10.3.4', demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `μ > 1.5 %: ≤ ${fmt(most * 100, 0)} cm` })] : [];
    },
  };
};
