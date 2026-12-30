import { EPS_CU, ES, lapOf, lbOf, minEccentricity, ts500Mat, vcrOf, vmaxOf, type Ts500Mat } from '../ts500/basis';
import { kNonSway, tieDiaFor, tieMaxOf } from '../ts500/column-design';
import { materialSteps } from '../ts500/steps';
import { barArea } from '../bars';
import { storeySways } from '../column-sway';
import { CRITERION } from '../criteria';
import { check, ratioOf, type ColumnAdopted, type Step } from '../types';
import { discArea, discInertia, discShear, type RingBar } from './geometry';
import { axialsOf, planeOf, type RoundPlane } from './plane';
import { lawCapacity, type PlaneTuple, type RoundCapacity, type RoundLaw } from './section';
import { rectangleStep, spiralAsHoops } from './silent';
import type { RoundCase, RoundCode, RoundSpec } from './spec';

/** 7.13 holds 1.5·Q under 0.05. */
const SWAY_INDEX = 0.05 / 1.5, RHO_MIN = 0.01, RHO_MAX = 0.04, RHO_LAPPED = 0.06, MIN_DIA = 14, LEAST_D = 0.3, SWAY_SHARE = 0.45, KN = 1000;

interface Slender { k: number; lambda: number; lim: number; slender: boolean; cm: number; nk: number; beta: number; both: boolean }

/** Eq. 7.15. */
export function kSwayOf(a1: number, a2: number): number {
  const am = (a1 + a2) / 2;
  return am < 2 ? ((20 - am) / 20) * Math.sqrt(1 + am) : 0.9 * Math.sqrt(1 + am);
}

/** 7.6.2.3 to 7.6.2.5 with i = 0.25·D; `free` is ℓn, and Cm is 1 in a storey that sways or under a load along the column. */
export function slenderOf(t: Ts500Mat, D: number, free: number, k: number, p: RoundPlane, sway: boolean): Slender {
  const r = p.m2 > 1e-9 ? p.m1 / p.m2 : 0, i = D / 4, lk = k * free, lambda = lk / i, lim = sway ? 22 : Math.min(40, 34 - 12 * r), nd = Math.max(0, p.pu);
  const rm = p.puD !== undefined && p.pu > 1e-9 ? Math.min(1, Math.max(0, p.puD / p.pu)) : 1, slender = lambda > lim + 1e-9;
  const nk = (Math.PI ** 2 * 0.4 * t.ec * KN * discInertia(D)) / (1 + rm) / Math.max(lk * lk, 1e-9), cm = sway || p.inner.length ? 1 : Math.max(0.4, 0.6 + 0.4 * r);
  return {
    k, lambda, lim, slender, cm, nk, beta: !slender ? 1 : 1.3 * nd >= nk ? Infinity : Math.max(1, cm / (1 - (1.3 * nd) / nk)),
    both: sway && nd > 0 && free / i > 35 / Math.sqrt(nd / (t.fck * discArea(D) * KN)),
  };
}

/** 7.1 on the disc: k1·c deep at 0.85·fcd, εcu = 3 ‰. */
export function ts500Capacity(t: Ts500Mat, D: number, bars: readonly RingBar[]): RoundCapacity {
  const as = bars.reduce((s, b) => s + b.area, 0);
  const law: RoundLaw = { top: () => EPS_CU, steel: (eps) => Math.max(-t.fyd, Math.min(t.fyd, ES * eps)), concrete: { stress: 0.85 * t.fcd, factor: t.k1 } };
  return lawCapacity(D, bars, law, { max: (0.85 * t.fcd * (discArea(D) - as) + t.fyd * as) * KN, min: -t.fyd * as * KN });
}

/** Round columns by TS 500:2000. It gives a spiral no strength past its hoops'. */
export const ts500Round: RoundCode = ({ d, c, fmt, stack }) => {
  const D = d.b, Ag = discArea(D), t = ts500Mat(c.mat), emin = minEccentricity(D);
  const sways = storeySways(d, SWAY_INDEX), moves = sways && !d.sway!.secondOrder;
  const share = (combo: string): number => {
    const s = moves ? d.sway!.byCombo[combo] : undefined;
    return !s ? 0 : s.sumPc > 0 ? s.sumPu / s.sumPc : Infinity;
  };
  const betaS = (combo: string): number => (1.3 * share(combo) < 1 ? 1 / (1 - 1.3 * share(combo)) : Infinity);
  const unstable = d.cases.find((cs) => !Number.isFinite(betaS(cs.combo)));
  const k = moves ? kSwayOf(d.psiTop, d.psiBot) : kNonSway(d.psiTop, d.psiBot);
  const raise = (q: PlaneTuple): PlaneTuple => ({ pu: q.pu, m: Math.max(q.m, Math.max(0, q.pu) * emin) });
  const results = (unstable ? [] : d.cases).map((cs) => {
    const plane = planeOf(cs), s = slenderOf(t, D, d.lu, k, plane, moves), bs = betaS(cs.combo);
    const times = !s.slender ? 1 : s.both ? s.beta * bs : Math.max(s.beta, bs), amplified = (pu: number, m: number): PlaneTuple => ({ pu, m: times * raise({ pu, m }).m });
    const tuples = s.slender
      ? [...axialsOf(plane).map((pu) => amplified(pu, plane.m2)), ...plane.inner.map((q) => amplified(q.pu, Math.max(plane.m2, q.m)))]
      : [...plane.ends, ...plane.inner].map(raise);
    const steps: Step[] = [
      { label: 'rcSheets.s.slenderness', formula: `k = ${fmt(k, 2)} (${moves ? '7.15' : '7.14'}); ℓk/i = ℓk/(0.25·D) (7.6.2.3)`, value: `${fmt(s.lambda, 1)} ≤ ${fmt(s.lim, 1)}?`, ok: !s.slender },
      { label: 'rcSheets.ts500.s.limit', formula: moves ? 'λ ≤ 22 (7.18)' : 'λ ≤ 34 − 12·M1/M2 ≤ 40 (7.17)', value: `M1 = ${fmt(plane.m1)} · M2 = ${fmt(plane.m2)} kN·m` },
      ...(s.slender ? [{ label: 'rcSheets.s.magnifier', formula: `β = Cm/(1 − 1.3·Nd/Nk) ≥ 1 (7.24); Nk = π²·0.4·Ec·Ic/((1 + Rm)·ℓk²)${moves ? `; Md = ${s.both ? 'β·βs·M2' : 'max(β; βs)·M2'} (7.6.2.5)` : ''}`, value: `Cm = ${fmt(s.cm, 2)} · Nk = ${fmt(s.nk, 0)} kN · β = ${fmt(s.beta, 3)}${moves ? ` · βs = ${fmt(bs, 3)}` : ''}` }] : []),
    ];
    return { row: { c: cs, plane, tuples, steps } satisfies RoundCase, slender: s };
  });
  const cases = results.map((x) => x.row), betaMost = Math.max(1, ...d.cases.map((cs) => betaS(cs.combo)));
  const swayest = d.cases.reduce<string | undefined>((w, cs) => (w === undefined || share(cs.combo) > share(w) ? cs.combo : w), undefined), shareMost = swayest === undefined ? 0 : share(swayest);
  const puMax = Math.max(0, ...d.cases.map((cs) => cs.pu)), nLimit = 0.9 * t.fcd * Ag * KN, lambdaMax = Math.max(0, ...results.map((x) => x.slender.lambda));

  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= 32), least = RHO_MIN * Ag * 1e4, cap = RHO_MAX * Ag * 1e4, lapped = RHO_LAPPED * Ag * 1e4;
  const lap = (_: ColumnAdopted, dia: number, tension: boolean) => (tension ? lapOf(t, dia, false, 1) : lbOf(t, dia, false));
  const ties: RoundSpec['ties'] = {
    least: tieDiaFor, leastClause: '7.4.1', leastText: 'Øt ≥ Øl/3',
    most: (dia) => tieMaxOf(dia), mostClause: '7.4.1', mostText: 's ≤ min(12·Øl; 200 mm)',
  };
  return {
    headers: ['Nd', 'Md', 'Vd'],
    ...(unstable ? { stop: check('rcSheets.ts500.v.swayStable', false, { clause: '7.6.2.5', demand: `${unstable.combo} · 1.3·ΣNd`, capacity: '< ΣNk' }) } : {}),
    data: [
      ...materialSteps(t, fmt),
      { label: 'rcSheets.s.height', formula: 'L · ℓn', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
      { label: 'rcSheets.s.psi', formula: 'α1 · α2', value: `${fmt(d.psiTop)} · ${fmt(d.psiBot)}` },
      { label: 'rcSheets.ts500.v.axialLimit', formula: 'Nd ≤ 0.9·fcd·Ac (7.4.1)', value: `${fmt(puMax, 1)} ≤ ${fmt(nLimit, 1)} kN`, ok: puMax <= nLimit + 1e-6 },
      !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
        : !sways ? { label: 'rcSheets.s.storeyBraced', formula: 'φ = 1.5·ΣNd·Δi/(Vfi·ℓi) ≤ 0.05 (7.13)', value: `φ = ${fmt(1.5 * d.sway.Q, 3)}`, ok: true }
        : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: '7.6.1; P-Delta', value: `φ = ${fmt(1.5 * d.sway.Q, 3)}` }
        : { label: 'rcSheets.s.storeySway', formula: `φ = 1.5·ΣNd·Δi/(Vfi·ℓi) = ${fmt(1.5 * d.sway.Q, 3)} > 0.05 (7.13); βs = 1/(1 − 1.3·ΣNd/ΣNk) (7.27)`, value: Number.isFinite(betaMost) ? `βs = ${fmt(betaMost, 3)}` : 'βs = ∞', ok: Number.isFinite(betaMost) },
    ],
    cases: () => cases,
    steel: {
      least, cap, most: stack.fromBelow ? lapped / 2 : cap, text: '0.01 ≤ ρ ≤ 0.04 (7.4.1)',
      lines: (area) => [
        check('rcSheets.v.rhoMin', area >= least - 1e-6, { clause: '7.4.1', demand: `${fmt(least)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(least, area) }),
        check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: '7.4.1', demand: `${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: '≤ 4 %' }),
        ...(stack.fromBelow ? [check('rcSheets.aci08.v.rhoSplice', 2 * area <= lapped + 1e-6, { clause: '7.4.1', demand: `2 × ${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: '≤ 6 %' })] : []),
      ],
    },
    bars: {
      dias: pool.length ? pool : c.diameters, ties: 6, spiral: 6, clause: '7.4.1', tiesClause: CRITERION,
      clear: (dia) => Math.max((1.5 * dia) / 1000, 0.04, ((4 / 3) * (c.aggregate ?? 0)) / 1000), clearClause: '7.4', clearText: 'max(1.5·Ø; 40 mm)',
    },
    clause: { flexure: '7.1', layout: '7.4, 7.4.1', shear: '8.1', step: CRITERION },
    method: [
      { label: 'rcSheets.ts500.s.method', formula: 'εcu = 3 ‰; 0.85·fcd (a = k1·c); σs = Es·εs ≤ fyd (7.1)', value: '' },
      { label: 'rcSheets.ts500.s.emin', formula: 'emin = 15 mm + 0.03·D', value: `${fmt(emin * 1000, 0)} mm` },
    ],
    capacity: (bars) => ts500Capacity(t, D, bars),
    shear: (a, x) => {
      const s = discShear(D, a, c.cover), nd = x.plane.puMin ?? x.plane.pu;
      const vw = a.tieSpacing > 0 ? ((s.legs * barArea(a.tieDia) * 1e-4) / a.tieSpacing) * t.fyd * KN * s.d : 0;
      return Math.min(0.8 * vcrOf(t, s.bw, s.d, nd, Ag) + vw, vmaxOf(t, s.bw, s.d));
    },
    shearText: 'Vr = 0.8·Vcr + Asw·fywd·d/s ≤ 0.22·fcd·bw·d', shearSection: rectangleStep(D, c.cover, fmt),
    ties, spiral: spiralAsHoops(c, ties),
    tensionAt: 'edge',
    splice: (a, tension, below) => lap(a, Math.max(a.corner, below ?? a.corner), tension), lap,
    spliceClause: () => '9.3', spliceText: (tension) => (tension ? 'ℓo = α1·ℓb, α1 = 1.8 (9.3)' : 'ℓo = ℓb (9.3)'),
    before: (a) => [
      check('rcSheets.ts500.v.axialLimit', puMax <= nLimit + 1e-6, { clause: '7.4.1', demand: `${fmt(puMax)} kN`, capacity: `${fmt(nLimit)} kN`, ratio: ratioOf(puMax, nLimit) }),
      check('rcSheets.ts500.v.colSize', D >= LEAST_D - 1e-6, { clause: '7.4.1', demand: `⌀ ${fmt(D * 100, 0)} cm`, capacity: '≥ 30 cm' }),
      check('rcSheets.v.colMinBar', a.corner >= MIN_DIA, { clause: '7.4.1', demand: `Ø${a.corner}`, capacity: `≥ Ø${MIN_DIA}` }),
      ...(moves ? [check('rcSheets.ts500.v.swayStable', shareMost <= SWAY_SHARE + 1e-9, { clause: '7.6.2.5', demand: `${swayest} · ΣNd/ΣNk = ${fmt(shareMost, 3)}`, capacity: `≤ ${SWAY_SHARE}`, ratio: shareMost / SWAY_SHARE })] : []),
      check('rcSheets.v.slenderMax', lambdaMax <= 100 + 1e-9, { clause: '7.6.1', demand: `ℓk/i = ${fmt(lambdaMax, 1)}`, capacity: '≤ 100' }),
    ],
  };
};
