import { ES, lapOf, minEccentricity, nbrMat, toConfirm as U, type NbrMat } from '../nbr6118/basis';
import { shearState, vrOf } from '../nbr6118/beam-shear';
import { barPitchMax, tieDiaFor, tieMaxOf } from '../nbr6118/column-design';
import { strainAt } from '../nbr6118/section';
import { materialSteps } from '../nbr6118/steps';
import { storeySways, swayMagnified } from '../column-sway';
import { CRITERION } from '../criteria';
import { check, ratioOf, type ColumnAdopted, type Step } from '../types';
import { discArea, discShear, type RingBar } from './geometry';
import { axialsOf, planeOf, type RoundPlane } from './plane';
import { lawCapacity, type PlaneTuple, type RoundCapacity, type RoundLaw } from './section';
import { rectangleStep, spiralAsHoops } from './silent';
import type { RoundCase, RoundCode, RoundSpec } from './spec';

const GAMMA_Z_FIXED = 1.1, GAMMA_Z_MAX = 1.3, RHO_MIN = 0.004, RHO_MAX = 0.08, RHO_PROPOSE = 0.04, MIN_DIA = 10, KN = 1000;

export interface SecondOrder { le: number; lambda: number; lambda1: number; alphaB: number; slender: boolean; m1min: number; curvature: number; total: number }

/** 15.8.2 and 15.8.3.3.2 with i = D/4 and ν on the disc. */
export function secondOrderOf(t: NbrMat, D: number, lu: number, length: number, p: RoundPlane): SecondOrder {
  const le = Math.min(lu + D, Math.max(length, lu)), lambda = le / (D / 4), nd = Math.max(0, p.pu), m1min = nd * minEccentricity(D);
  const alphaB = p.m2 < m1min - 1e-9 ? 1 : Math.max(0.4, 0.6 + 0.4 * (p.m2 > 1e-9 ? p.m1 / p.m2 : 0)), mA = Math.max(p.m2, m1min);
  const lambda1 = Math.min(90, Math.max(35, (25 + (12.5 * (nd > 1e-9 ? mA / nd : 0)) / D) / alphaB)), slender = lambda > lambda1 + 1e-9;
  const curvature = Math.min(0.005 / (D * (nd / (discArea(D) * t.fcd * KN) + 0.5)), 0.005 / D);
  return { le, lambda, lambda1, alphaB, slender, m1min, curvature, total: slender ? Math.max(alphaB * mA + ((nd * le * le) / 10) * curvature, mA) : mA };
}

/** 17.2.2 on the disc with the parabola–rectangle of 8.2.10.1. */
export function nbrCapacity(t: NbrMat, D: number, bars: readonly RingBar[]): RoundCapacity {
  const as = bars.reduce((s, b) => s + b.area, 0);
  const law: RoundLaw = { top: (c, depth) => strainAt(t, 0, c, depth), steel: (eps) => Math.max(-t.fyd, Math.min(t.fyd, ES * eps)), concrete: t.law };
  return lawCapacity(D, bars, law, { max: (t.law.peak * (discArea(D) - as) + Math.min(t.fyd, ES * t.ec2) * as) * KN, min: -t.fyd * as * KN });
}

/** Round columns by NBR 6118. It gives a spiral no strength past its hoops'. */
export const nbr6118Round: RoundCode = ({ d, c, fmt, stack }) => {
  const D = d.b, Ag = discArea(D), t = nbrMat(c.mat), e = minEccentricity(D), sways = storeySways(d, 1 - 1 / GAMMA_Z_FIXED);
  const gammaZ = (combo: string) => {
    const s = d.sway?.byCombo[combo];
    return !sways || !s || d.sway!.secondOrder ? 1 : s.Q < 1 ? 1 / (1 - s.Q) : Infinity;
  };
  const flexible = d.cases.find((cs) => gammaZ(cs.combo) > GAMMA_Z_MAX + 1e-9);
  const raise = (q: PlaneTuple): PlaneTuple => ({ pu: q.pu, m: Math.max(q.m, Math.max(0, q.pu) * e) });
  const results = (flexible ? [] : d.cases).map((cs) => {
    const gz = gammaZ(cs.combo), plane = planeOf(gz > 1 + 1e-12 ? swayMagnified(cs, 0.95 * gz, { x: true, y: true }) : cs), s = secondOrderOf(t, D, d.lu, d.length, plane);
    const tuples = s.slender
      ? [...axialsOf(plane).map((pu) => ({ pu, m: s.total })), ...plane.inner.map((q) => ({ pu: q.pu, m: Math.max(q.m, s.total) }))]
      : [...plane.ends, ...plane.inner];
    const steps: Step[] = [
      { label: 'rcSheets.s.slenderness', formula: 'ℓe = min(ℓ0 + D; ℓ) (15.6); λ = ℓe/(D/4) (15.8.2)', value: `${fmt(s.lambda, 1)} ≤ λ1 = ${fmt(s.lambda1, 1)}?`, ok: !s.slender },
      ...(s.slender ? [{ label: 'rcSheets.s.magnifier', formula: 'Md,tot = αb·M1d,A + NSd·ℓe²/10·(1/r) ≥ M1d,A; 1/r = 0.005/(D·(ν + 0.5)) ≤ 0.005/D (15.8.3.3.2)', value: `αb = ${fmt(s.alphaB, 2)} → ${fmt(s.total)} kN·m` }] : []),
    ];
    return { row: { c: cs, plane, tuples: tuples.map(raise), steps } satisfies RoundCase, second: s };
  });
  const cases = results.map((x) => x.row), gammaZMost = Math.max(1, ...d.cases.map((cs) => gammaZ(cs.combo))), lambdaMax = Math.max(0, ...results.map((x) => x.second.lambda));
  const puMax = Math.max(0, ...d.cases.map((cs) => cs.pu)), thickest = (D * 1000) / 8, lapped = stack.fromBelow ? 2 : 1;
  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= Math.min(32, thickest)), least = Math.max(RHO_MIN * Ag, (0.15 * puMax) / (t.fyd * KN)) * 1e4, cap = RHO_MAX * Ag * 1e4;
  const lap = (_: ColumnAdopted, dia: number, tension: boolean) => (tension ? lapOf(t, dia, true, true, 1) : lapOf(t, dia, false));
  const ties: RoundSpec['ties'] = {
    least: tieDiaFor, leastClause: '18.4.3', leastText: 'Øt ≥ max(5 mm; Øℓ/4)',
    most: (dia) => tieMaxOf(dia, D, c.mat.fy), mostClause: '18.4.3', mostText: `s ≤ min(200 mm; D; ${c.mat.fy <= 300 ? 24 : 12}·Øℓ)`,
  };
  return {
    headers: ['NSd', 'MSd', 'VSd'],
    ...(flexible ? { stop: check(U('rcSheets.v.swayStable'), false, { clause: '15.7.2', demand: `${flexible.combo} · γz = ${fmt(gammaZ(flexible.combo), 3)}`, capacity: `≤ ${fmt(GAMMA_Z_MAX, 1)}` }) } : {}),
    data: [
      ...materialSteps(t, fmt),
      { label: 'rcSheets.s.height', formula: 'ℓ · ℓ0', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
      !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
        : !sways ? { label: 'rcSheets.nbr6118.s.fixedNodes', formula: 'γz = 1/(1 − Q) ≤ 1.1 (15.5.3)', value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
        : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: 'γz > 1.1; P-Δ', value: `Q = ${fmt(d.sway.Q, 3)}` }
        : { label: 'rcSheets.nbr6118.s.movingNodes', formula: 'γz > 1.1: M = Mns + 0.95·γz·Ms (15.7.2)', value: `γz = ${fmt(gammaZMost, 3)}`, ok: true },
    ],
    cases: () => cases,
    steel: {
      least, cap, most: Math.max(least, RHO_PROPOSE * Ag * 1e4), text: 'max(0.15·NSd/fyd; 0.4 %·Ac) ≤ As ≤ 8 %·Ac; 4 % (17.3.5.3)',
      lines: (area) => [
        check('rcSheets.v.rhoMin', area >= least - 1e-6, { clause: '17.3.5.3.1', demand: `${fmt(least)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(least, area) }),
        check('rcSheets.v.rhoMax', lapped * area <= cap + 1e-6, { clause: '17.3.5.3.2', demand: `${lapped > 1 ? '2 × ' : ''}${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: '≤ 8 %' }),
      ],
    },
    bars: {
      dias: pool.length ? pool : c.diameters.filter((x) => x >= MIN_DIA && x <= 32), ties: 6, spiral: 6, clause: '18.4.2.2',
      clear: (dia) => Math.max(0.02, dia / 1000, (1.2 * (c.aggregate ?? 0)) / 1000), clearClause: '18.4.2.2', clearText: 'max(20 mm; Ø; 1.2·dmáx)',
      pitch: { most: barPitchMax(D), clause: '18.4.2.2' },
    },
    clause: { flexure: '17.2.5', layout: '17.3.5.3', shear: '17.4.2.2', step: CRITERION },
    method: [
      { label: 'rcSheets.nbr6118.s.method', formula: `εcu = ${fmt(t.ecu * 1000, 1)} ‰, εc2 = ${fmt(t.ec2 * 1000, 2)} ‰; C = ∫σc dA, σc = 0.85·ηc·fcd·[1 − (1 − εc/εc2)ⁿ] (8.2.10.1); σsd = Es·εs ≤ fyd (17.2.2)`, value: '' },
      { label: U('rcSheets.s.emin'), formula: 'M1d,mín = NSd·(0.015 + 0.03·D) (11.3.3.4.3)', value: `${fmt(e * 1000, 0)} mm` },
    ],
    capacity: (bars) => nbrCapacity(t, D, bars),
    shear: (a, x) => {
      const s = discShear(D, a, c.cover);
      return vrOf(t, shearState(t, s.bw, s.d, 0, x.plane.puMin ?? x.plane.pu), { dia: a.tieDia, legs: s.legs, spacing: a.tieSpacing });
    },
    shearText: 'VRd3 = Vc0 + (Asw/s)·0.9·d·fywd ≤ VRd2', shearSection: rectangleStep(D, c.cover, fmt),
    ties, spiral: spiralAsHoops(c, ties),
    tensionAt: 'edge',
    splice: (a, tension, below) => lap(a, Math.max(a.corner, below ?? a.corner), tension), lap,
    spliceClause: () => '9.5.2', spliceText: (tension) => (tension ? 'ℓ0t = α0t·ℓb,nec, α0t = 2.0 (9.5.2.2)' : 'ℓ0c = ℓb,nec ≥ max(0.6·ℓb; 15·Ø; 200 mm) (9.5.2.3)'),
    before: (a) => [
      check('rcSheets.nbr6118.v.colSize', D >= 0.19 - 1e-9 && Ag >= 0.036 - 1e-9, { clause: '13.2.3', demand: `⌀ ${fmt(D * 100, 0)} cm · ${fmt(Ag * 1e4, 0)} cm²`, capacity: '≥ 19 cm · ≥ 360 cm²' }),
      check(U('rcSheets.v.barDia'), a.corner >= MIN_DIA && a.corner <= thickest + 1e-9, { clause: '18.4.2.1', demand: `Ø${a.corner}`, capacity: `Ø${MIN_DIA} ≤ Ø ≤ D/8 = ${fmt(thickest, 1)} mm` }),
      check('rcSheets.nbr6118.v.slender90', lambdaMax <= 90 + 1e-9, { clause: '15.8.3', demand: `λ = ${fmt(lambdaMax, 1)}`, capacity: '≤ 90' }),
    ],
  };
};
