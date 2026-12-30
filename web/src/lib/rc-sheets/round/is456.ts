import { EPS_C0, is456Mat, lapOf, minEccentricity, steelStress, type Is456Mat } from '../is456/basis';
import { shearState, stirrupFy, vrOf } from '../is456/beam-shear';
import { PERIPHERY_SPACING, effectiveLengthRatio, tieDiaFor, tieMaxOf } from '../is456/column-design';
import { topStrain } from '../is456/section';
import { materialSteps } from '../is456/steps';
import { storeySways } from '../column-sway';
import { CRITERION } from '../criteria';
import { check, ratioOf, type ColumnAdopted, type Step } from '../types';
import { coreDiameter, discArea, discShear, spiralRatio, type RingBar } from './geometry';
import { axialsOf, planeOf, type RoundPlane } from './plane';
import { lawCapacity, type PlaneTuple, type RoundCapacity, type RoundLaw } from './section';
import { rectangleStep } from './silent';
import type { RoundCase, RoundCode } from './spec';

const SWAY_INDEX = 0.04, RHO_MIN = 0.008, RHO_MAX = 0.06, RHO_PROPOSE = 0.04, MIN_DIA = 12, KN = 1000;
/** 39.4. */
const HELIX_STRENGTH = 1.05;

export interface Additional { ratio: number; slender: boolean; mi: number; ma: number; total: number }

/** 25.1.2 and 39.7 as the rectangular columns read them, on the diameter. */
export function additionalMoment(p: RoundPlane, D: number, lex: number, sway: boolean): Additional {
  const ratio = lex / D, slender = ratio >= 12 - 1e-9, ma = slender ? (Math.max(0, p.pu) * D) / 2000 * ratio * ratio : 0;
  const mi = Math.max(0.4 * p.m1 + 0.6 * p.m2, 0.4 * p.m2);
  return { ratio, slender, mi, ma, total: !slender ? p.m2 : sway ? p.m2 + ma : Math.max(mi + ma, p.m2) };
}

/** 39.1 on the disc; in a helix that meets 39.4.1, 1.05 times a tied column's strength in compression. */
export function is456Capacity(t: Is456Mat, D: number, bars: readonly RingBar[], helix: boolean): RoundCapacity {
  const as = bars.reduce((s, b) => s + b.area, 0);
  const law: RoundLaw = { top: topStrain, steel: (eps) => steelStress(t, eps), concrete: { peak: t.fcd, ec2: EPS_C0, n: 2 } };
  const tied = lawCapacity(D, bars, law, { max: (t.fcd * (discArea(D) - as) + steelStress(t, 0.002) * as) * KN, min: -t.fyd * as * KN });
  if (!helix) return tied;
  return { max: HELIX_STRENGTH * tied.max, min: tied.min, momentAt: (n) => (n > 0 ? HELIX_STRENGTH * tied.momentAt(n / HELIX_STRENGTH) : tied.momentAt(n)) };
}

/** Round columns by IS 456:2000. */
export const is456Round: RoundCode = ({ d, c, fmt }) => {
  const D = d.b, Ag = discArea(D), t = is456Mat(c.mat), sways = storeySways(d, SWAY_INDEX);
  const k = effectiveLengthRatio(d.psiTop, d.psiBot, sways), lex = k * d.lu, emin = minEccentricity(d.lu, D);
  const cases = d.cases.map((cs): RoundCase => {
    const plane = planeOf(cs), s = additionalMoment(plane, D, lex, sways), raise = (q: PlaneTuple): PlaneTuple => ({ pu: q.pu, m: Math.max(q.m, Math.max(0, q.pu) * emin) });
    const tuples = s.slender
      ? [...axialsOf(plane).map((pu) => ({ pu, m: s.total })), ...plane.inner.map((q) => ({ pu: q.pu, m: Math.max(q.m, s.total) }))]
      : [...plane.ends, ...plane.inner];
    const steps: Step[] = [
      { label: 'rcSheets.s.slenderness', formula: `ℓef/ℓ = ${fmt(k, 2)} (${sways ? 'Fig. 27' : 'Fig. 26'}); ℓe/D`, value: `${fmt(s.ratio, 1)} < 12?`, ok: !s.slender },
      ...(s.slender ? [{ label: 'rcSheets.is456.s.additional', formula: sways ? 'Ma = Pu·D/2000·(ℓe/D)²; M = M2 + Ma' : 'Ma = Pu·D/2000·(ℓe/D)²; M = max(0.4·M1 + 0.6·M2 ≥ 0.4·M2 + Ma; M2)', value: `Ma = ${fmt(s.ma)} · M = ${fmt(s.total)} kN·m` }] : []),
      { label: 'rcSheets.is456.s.noReduction', formula: 'k = (Puz − Pu)/(Puz − Pb) ≤ 1 (39.7.1.1)', value: '' },
    ];
    return { c: cs, plane, tuples: tuples.map(raise), steps };
  });

  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= 32), least = RHO_MIN * Ag * 1e4, cap = RHO_MAX * Ag * 1e4, lMax = 60 * D;
  const lap = (_: ColumnAdopted, dia: number, tension: boolean) => lapOf(t, dia, tension, { cover: c.cover });
  return {
    headers: ['Pu', 'Mu', 'Vu'],
    data: [
      ...materialSteps(t, fmt),
      { label: 'rcSheets.s.height', formula: 'L · ℓ', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
      { label: 'rcSheets.s.psi', formula: 'β = ΣKc/(ΣKc + ΣKb)', value: `${fmt(d.psiTop)} · ${fmt(d.psiBot)} (ψ)` },
      !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
        : !sways ? { label: 'rcSheets.s.storeyBraced', formula: 'Q = ΣPu·Δu/(Hu·hs) ≤ 0.04 (E-2)', value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
        : { label: 'rcSheets.is456.s.storeySway', formula: 'Q > 0.04 (E-2); ℓef/ℓ ≥ 1.2 (Fig. 27); M = M2 + Ma (39.7.1)', value: `Q = ${fmt(d.sway.Q, 3)}` },
    ],
    cases: () => cases,
    steel: {
      least, cap, most: RHO_PROPOSE * Ag * 1e4, text: '0.8 % ≤ ρ ≤ 6 %; ρ ≤ 4 % (26.5.3.1(a))',
      lines: (area) => [
        check('rcSheets.v.rhoMin', area >= least - 1e-6, { clause: '26.5.3.1(a)', demand: `${fmt(least)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(least, area) }),
        check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: '26.5.3.1(a)', demand: `${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: '≤ 6 %' }),
      ],
    },
    bars: {
      dias: pool.length ? pool : c.diameters, ties: 6, spiral: 6, clause: '26.5.3.1(c), 26.5.3.1(e)',
      clear: (dia) => Math.max(dia / 1000, c.aggregate !== undefined ? (c.aggregate + 5) / 1000 : 0.025), clearClause: '26.3.2', clearText: 'max(Ø; dagg + 5 mm)',
      pitch: { most: PERIPHERY_SPACING, clause: '26.5.3.1(g)' },
    },
    clause: { flexure: '39.1, 39.5', layout: '26.5.3.1', shear: '40.2.2, 40.4', step: CRITERION },
    method: [
      { label: 'rcSheets.is456.s.method', formula: 'εcu = 3.5 ‰ − 0.75·εmin (39.1); C = ∫σc dA (Fig. 21); σs by Fig. 23', value: '' },
      { label: 'rcSheets.is456.s.emin', formula: 'emin = ℓ/500 + D/30 ≥ 20 mm (25.4)', value: `${fmt(emin * 1000, 0)} mm` },
    ],
    capacity: (bars, a) => is456Capacity(t, D, bars, !!a.spiral),
    shear: (a, x) => {
      const s = discShear(D, a, c.cover), nu = x.plane.puMin ?? x.plane.pu;
      return vrOf(t, shearState(t, s.bw, s.h, s.d, 0, nu, (100 * s.as) / (s.bw * s.d)), { dia: a.tieDia, legs: s.legs, spacing: a.tieSpacing });
    },
    shearText: 'Vu,r = τc·δ·b·d + 0.87·fy·Asv·d/sv ≤ τc,max·b·d', shearSection: rectangleStep(D, c.cover, fmt),
    ties: {
      least: tieDiaFor, leastClause: '26.5.3.2(c)(2)', leastText: 'Øt ≥ max(Øl/4; 6 mm)',
      most: (dia) => tieMaxOf(dia, D), mostClause: '26.5.3.2(c)(1)', mostText: 's ≤ min(D; 16·Øl; 300 mm)',
    },
    spiral: {
      least: tieDiaFor, clause: '26.5.3.2(d)', rangeText: 'max(25 mm; 3·Øh) ≤ p ≤ min(75 mm; Dc/6)', credit: '1.05·Pu, 1.05·Mu (39.4)',
      range: (_, tie) => [Math.max(0.025, (3 * tie) / 1000), Math.min(0.075, coreDiameter(D, c.cover) / 6)],
      ratio: (a) => ({ least: (0.36 * (Ag / discArea(coreDiameter(D, c.cover)) - 1) * t.fck) / stirrupFy(t), own: spiralRatio(D, a, c.cover), clause: '39.4.1', formula: 'ρs ≥ 0.36·(Ag/Ac − 1)·fck/fy' }),
    },
    tensionAt: 'edge',
    splice: (a, tension, below) => lap(a, Math.min(a.corner, below ?? a.corner), tension), lap,
    spliceClause: () => '26.2.5.1', spliceText: (tension) => (tension ? 'max(Ld; 30·Ø) (26.2.5.1(c))' : 'max(Ld,c; 24·Ø) (26.2.5.1(d))'),
    before: (a) => [
      check('rcSheets.is456.v.unsupported', d.lu <= lMax + 1e-6, { clause: '25.3.1', demand: `ℓ = ${fmt(d.lu)} m`, capacity: `≤ 60·D = ${fmt(lMax)} m`, ratio: d.lu / lMax }),
      check('rcSheets.is456.v.barDia', a.corner >= MIN_DIA, { clause: '26.5.3.1(d)', demand: `Ø${a.corner}`, capacity: `≥ Ø${MIN_DIA}` }),
    ],
  };
};
