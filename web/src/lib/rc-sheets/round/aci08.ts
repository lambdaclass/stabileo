import { ES, EPS_CU, aci08Mat, balancedAxis, compressionLapOf, fytOf, ldOf, materialLimit, nominalOf, phiOf, tensionLapOf, type Aci08Mat, type Aci08Set } from '../aci318-08/basis';
import { avMinOf, phiVnOf, shearState, vcOf } from '../aci318-08/beam-shear';
import { leastEccentricity, tieMaxOf } from '../aci318-08/column-design';
import { materialSteps } from '../aci318-08/steps';
import { barArea } from '../bars';
import { confinedTies } from '../column-row';
import { aciDeltaS, storeySways, swayFactor, swayMagnified } from '../column-sway';
import { CRITERION } from '../criteria';
import { COLUMN_BAR_RANGE, check, listIn, ratioOf, type ColumnAdopted, type Step } from '../types';
import { leastNominal } from './aci-seismic';
import { confineRing21, e060RoundSeismic } from './e060-seismic';
import { coreDiameter, discArea, discInertia, spiralRatio, type RingBar } from './geometry';
import { axialsOf, planeOf, secondOrderShare, type RoundPlane } from './plane';
import { capacityFrom, neutralAxis, roundState, type PlaneTuple, type RoundCapacity, type RoundLaw } from './section';
import { clearTurns, type RoundCase, type RoundCode } from './spec';

const RHO_MIN = 0.01, SWAY_LIMIT = 22, KN = 1000;

interface Slender { klr: number; lim: number; slender: boolean; floor: number; cm: number; pc: number; delta: number; mc: number }

/** 10.10.1 and 10.10.6 with k = 1 and r = 0.25·D; the slender column's moment is never under Pu·e,min. */
export function slenderOf(t: Aci08Mat, D: number, lu: number, p: RoundPlane): Slender {
  const pu = Math.max(0, p.pu), bent = p.m2 > 0.01, klr = lu / (D / 4);
  const lim = bent ? Math.min(t.set.ntc ? Infinity : 40, 34 - (12 * p.m1) / p.m2) : 22;
  const slender = pu > 0 && klr > lim + 1e-9, floor = pu * leastEccentricity(t, D);
  const cm = bent && p.m2 > floor ? Math.max(t.set.cmMin, 0.6 + (0.4 * p.m1) / p.m2) : 1;
  const beta = pu > 0 && p.puD !== undefined ? Math.min(1, Math.max(0, p.puD / pu)) : 1;
  const pc = (Math.PI ** 2 * 0.4 * t.ec * KN * discInertia(D)) / (1 + beta) / (lu * lu);
  const delta = !slender ? 1 : pu < 0.75 * pc ? Math.max(1, cm / (1 - pu / (0.75 * pc))) : Infinity;
  return { klr, lim, slender, floor, cm, pc, delta, mc: slender ? delta * Math.max(p.m2, floor) : p.m2 };
}

const lawOf = (t: Aci08Mat): RoundLaw => ({
  top: () => EPS_CU, steel: (eps) => Math.max(-t.fy, Math.min(t.fy, ES * eps)), concrete: { stress: 0.85 * t.fc, factor: t.beta1 },
});

/** 10.3.6 with φ of 9.3.2, `t` already the section's in its ties or its spiral. */
export function aci08Capacity(t: Aci08Mat, D: number, bars: readonly RingBar[]): RoundCapacity {
  const Ag = discArea(D), as = bars.reduce((s, b) => s + b.area, 0), law = lawOf(t), { set } = t;
  const limits = { max: set.axialCap * set.phiTies * (0.85 * t.fc * (Ag - as) + t.fy * as) * KN, min: -0.9 * t.fy * as * KN };
  return capacityFrom(limits, bars.length, (theta, pu) => {
    const at = (c: number) => roundState(D, bars, law, theta, c);
    const deepest = Math.max(...bars.map((b) => D / 2 - (b.x * Math.cos(theta) + b.y * Math.sin(theta))));
    let known: number | undefined;
    const balanced = () => (known ??= at(balancedAxis(t, deepest)).n);
    const phi = (s: { n: number; epsT: number }) => phiOf(t, s.epsT, s.n, Ag, balanced);
    const pn = nominalOf(t, pu, Ag, balanced);
    const c = neutralAxis(D, pn ?? pu, (x) => { const s = at(x); return pn === null ? phi(s) * s.n : s.n; });
    if (c === null) return null;
    const s = at(c);
    return phi(s) * s.m;
  });
}

/** Round columns by the codes built on ACI 318-08. */
export const aci08Round = (set: Aci08Set): RoundCode => ({ d, c, fmt, stack }) => {
  const D = d.b, Ag = discArea(D), { ref, ntc } = set, t = aci08Mat(c.mat, set);
  const wound: Aci08Mat = { ...t, set: { ...set, phiTies: set.spiral.phi, axialCap: set.spiral.cap } };
  const sways = storeySways(d, set.swayIndex), k = swayFactor(d, 1), klrSway = (k * d.lu) / (D / 4), swayFrom = ntc ? 0 : SWAY_LIMIT;
  const system = set.id === 'e060' ? c.seismic?.e060 : undefined;
  const magnifies = sways && klrSway > swayFrom, deltaS = (combo: string) => (magnifies ? aciDeltaS(d, combo).deltaS : 1);
  const unstable = d.cases.find((cs) => !Number.isFinite(deltaS(cs.combo)));

  const slenderSteps = (s: Slender): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `k = 1; ℓu/(0.25·D)${ntc ? '' : ` (${ref('10.10.1.2')})`} ≤ 34 − 12·M1/M2${ntc ? '' : ' ≤ 40'} (${ref('10.10.1')})`, value: `${fmt(s.klr, 1)} ≤ ${fmt(s.lim, 1)}?`, ok: !s.slender },
    ...(s.slender ? [
      { label: 'rcSheets.aci08.s.euler', formula: `Pc = π²·EI/ℓu²; EI = 0.4·Ec·(π·D⁴/64)/(1 + βdns) (${ref('10.10.6')})`, value: `${fmt(s.pc, 0)} kN · Cm = ${fmt(s.cm, 2)}` },
      { label: 'rcSheets.s.magnifier', formula: `δns = Cm/(1 − Pu/(0.75·Pc)); Mc = δns·max(M2; Pu·${ntc ? 'max(0.05·D; 20 mm)' : '(15 + 0.03·D)'})`, value: `${fmt(s.delta, 3)} → ${fmt(s.mc)} kN·m`, ok: Number.isFinite(s.delta) },
    ] : []),
  ];
  const results = (unstable ? [] : d.cases).map((cs) => {
    const plane = planeOf(swayMagnified(cs, deltaS(cs.combo), { x: magnifies, y: magnifies })), s = slenderOf(t, D, d.lu, plane);
    const tuples: PlaneTuple[] = s.slender
      ? [...axialsOf(plane).map((pu) => ({ pu, m: s.mc })), ...plane.inner.map((q) => ({ pu: q.pu, m: Math.max(q.m, s.mc) }))]
      : [...plane.ends, ...plane.inner];
    const held = ntc ? tuples.map((q) => ({ pu: q.pu, m: Math.max(q.m, Math.max(0, q.pu) * leastEccentricity(t, D)) })) : tuples;
    return { row: { c: cs, plane, tuples: held, steps: slenderSteps(s) } satisfies RoundCase, second: secondOrderShare(cs, plane, s.floor, s.mc) };
  });
  const cases = results.map((x) => x.row), deltaMost = Math.max(1, ...d.cases.map((cs) => deltaS(cs.combo)));
  const second = set.secondOrder.of === 'sway' ? deltaMost : Math.max(1, ...results.map((x) => x.second));
  const klrMost = sways ? klrSway : d.lu / (D / 4);

  const listed = listIn(c.diameters, COLUMN_BAR_RANGE), least = RHO_MIN * Ag * 1e4, cap = set.rhoMax * Ag * 1e4;
  const ld = (a: ColumnAdopted, dia: number) => ldOf(t, dia, false, c.cover * 1000 + a.tieDia >= dia);
  const lap = (a: ColumnAdopted, dia: number, tension: boolean) => (tension ? Math.max(tensionLapOf(ld(a, dia)), compressionLapOf(t, dia)) : compressionLapOf(t, dia));
  const everyBar = !!ntc && (t.fc > 70 || d.cases.some((cs) => cs.pu > 0.3 * Ag * t.fc * KN));
  const ends = (a: ColumnAdopted) => ntc!.ends({ b: D, h: D, clear: d.lu, thinnest: a.corner, fy: t.fy, ground: !!stack.onFooting || !stack.fromBelow });
  const leastHoops = (a: ColumnAdopted) => ratioOf(avMinOf(t, D), (2 * barArea(a.tieDia)) / Math.max(a.tieSpacing, 1e-9));
  const spliceClause = (tension: boolean) => ref(tension ? '12.15, 12.17' : '12.16, 12.17');
  const steelText = `1 % ≤ ρ ≤ ${fmt(set.rhoMax * 100, 0)} % (${ref('10.9.1')})`, clearText = ntc ? 'max(1.5·db; 40 mm; 1.5·dagg)' : 'max(1.5·db; 40 mm; 4/3·dagg)';
  const credit = `φ = ${fmt(set.spiral.phi)} (${ref('9.3.2')})${ntc ? '' : `; φPn,max = ${fmt(set.spiral.cap)}·φ·Po (${ref('10.3.6.1')})`}`;

  return {
    headers: ['Pu', 'Mu', 'Vu'],
    ...(unstable ? { stop: check('rcSheets.v.swayStable', false, { clause: ref('10.10.7.4'), demand: `${unstable.combo} · ΣPu`, capacity: '< 0.75·ΣPc' }) } : {}),
    data: [
      ...materialSteps(t, fmt),
      { label: 'rcSheets.s.height', formula: 'ℓ · ℓu', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
      !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
        : !sways ? { label: 'rcSheets.s.storeyBraced', formula: `Q = ΣPu·Δo/(Vus·ℓc) ≤ ${fmt(set.swayIndex)} (${ref('10.10.5.2')})`, value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
        : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: `Q > ${fmt(set.swayIndex)} (${ref('10.10.5.2')}); P-Delta (${ref('10.10.4')})`, value: `Q = ${fmt(d.sway.Q, 3)}` }
        : { label: 'rcSheets.s.storeySway', formula: `Q = ${fmt(d.sway.Q, 3)} > ${fmt(set.swayIndex)}; k = ${fmt(k, 2)}; k·ℓu/r = ${fmt(klrSway, 1)} > ${swayFrom} → M = Mns + δs·Ms (${ref('10.10.7')})`, value: `δs = ${fmt(deltaMost, 3)}`, ok: true },
      ...(ntc ? [{ label: 'rcSheets.aci08.s.ntcColumnScope', value: '' }] : []),
    ],
    cases: () => cases,
    steel: {
      least, cap, most: Math.min(0.04, stack.fromBelow && set.rhoMax > 0.04 ? set.rhoMax / 2 : set.rhoMax) * Ag * 1e4, text: steelText,
      lines: (area) => [
        check('rcSheets.v.rhoMin', area >= least - 1e-6, { clause: ref('10.9.1'), demand: `${fmt(least)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(least, area) }),
        check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: ref('10.9.1'), demand: `${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: `≤ ${fmt(set.rhoMax * 100, 0)} %` }),
        ...(stack.fromBelow && set.rhoMax > 0.04 ? [check('rcSheets.aci08.v.rhoSplice', 2 * area <= cap + 1e-6, { clause: ref('10.9.1'), demand: `2 × ${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: `≤ ${fmt(set.rhoMax * 100, 0)} %` })] : []),
      ],
    },
    bars: {
      dias: listed.length ? listed : [...c.diameters].sort((p, q) => p - q), ties: set.ringBars, spiral: 6, clause: ref('10.9.2'),
      clear: (dia) => Math.max(1.5 * dia, 40, (ntc ? 1.5 : 4 / 3) * (c.aggregate ?? 0)) / 1000, clearClause: ref('7.6.3'), clearText,
    },
    clause: { flexure: ref('10.2, 10.3.6'), layout: ref('10.9.1'), shear: ref('11.2, 11.4, 11.2.3'), step: CRITERION },
    method: [ntc
      ? { label: 'rcSheets.aci08.s.leastEccentricity', formula: `e ≥ max(0.05·D; 20 mm) (${ref('10.3.6.2')})`, value: `${fmt(ntc.eccentricity(D) * 1000, 0)} mm` }
      : { label: 'rcSheets.aci08.s.axialCap', formula: `φPn,max = ${set.axialCap}·${fmt(set.phiTies)}·(0.85·f'c·(Ag − Ast) + fy·Ast) (${ref('10.3.6.2')})`, value: '' }],
    capacity: (bars, a) => aci08Capacity(a.spiral ? wound : t, D, bars),
    shear: (a, x) => {
      const pu = x.plane.puMin ?? x.plane.pu, s = shearState(t, D, 0.8 * D, x.plane.v, pu, Ag);
      const counts = a.tieSpacing > 0 && a.tieSpacing <= s.sMax + 1e-6 && leastHoops(a) <= 1 + 1e-6;
      return counts ? phiVnOf(t, s, { dia: a.tieDia, legs: 2, spacing: a.tieSpacing }) : set.phiShear * (ntc ? vcOf(t, D, 0.8 * D, pu, Ag, 0) : 0.5 * s.vc);
    },
    shearText: `φ·(Vc + Av·fyt·d/s) ≥ Vu; bw = D, d = 0.8·D (${ref('11.2.3')}); Av = 2·Ab (${ref('11.4.7.3')}); fyt = ${fmt(fytOf(t), 0)} MPa`,
    ties: {
      least: set.tieDia, leastClause: ref('7.10.5.1'), leastText: set.tieText,
      most: (dia, tie) => tieMaxOf(dia, tie, D), mostClause: ref('7.10.5.2'), mostText: 's ≤ min(16·db; 48·dbe; D)',
    },
    spiral: {
      least: () => (ntc ? 9.5 : 10), range: clearTurns(c, 0.025, set.spiral.clear ?? 0.075, set.spiral.aggregate ?? 4 / 3),
      rangeText: `max(25 mm; ${ntc ? '1.5' : '4/3'}·dagg) ≤ p − db ≤ ${fmt((set.spiral.clear ?? 0.075) * 1000, 0)} mm`, clause: ref('7.10.4'), credit,
      ...(set.spiral.turns ? { turns: set.spiral.turns } : {}),
      ratio: (a) => ({
        least: (0.45 * (Ag / discArea(coreDiameter(D, c.cover)) - 1) * t.fc) / Math.min(t.fy, 700), own: spiralRatio(D, a, c.cover),
        clause: ref('10.9.3'), formula: "ρs ≥ 0.45·(Ag/Ach − 1)·f'c/fyt",
      }),
    },
    tensionAt: 'edge', ...(system ? { tensionAlways: true as const } : {}),
    splice: (a, tension, below) => lap(a, Math.max(a.corner, below ?? a.corner), tension), lap,
    spliceTensionLabel: 'rcSheets.v.colSpliceT', spliceClause, spliceText: (tension) => `${tension ? '1.3·ℓd' : '0.071·fy·db'} ≥ 300 mm (${spliceClause(tension)})`,
    before: () => [
      ...materialLimit(t, fmt),
      ...(ntc ? [check('rcSheets.aci08.v.size', D >= ntc.column.sideMin - 1e-9, { clause: '6.4.2.1.1', demand: `${fmt(D * 100, 0)} cm`, capacity: `≥ ${fmt(ntc.column.sideMin * 100, 0)} cm` })] : []),
      ...(second > 1 + 1e-6 && Number.isFinite(set.secondOrder.most) ? [check(set.secondOrder.of === 'sway' ? 'rcSheets.aci08.v.swayLimit' : 'rcSheets.v.secondOrderLimit', second <= set.secondOrder.most + 1e-6, { clause: ref(set.secondOrder.clause), demand: `${set.secondOrder.of === 'sway' ? 'δs' : 'M₂/M₁'} = ${fmt(second, 2)}`, capacity: `≤ ${fmt(set.secondOrder.most, 1)}`, ratio: second / set.secondOrder.most })] : []),
      ...(set.slendernessMax ? [check('rcSheets.aci08.v.slenderness', klrMost <= set.slendernessMax + 1e-9, { clause: set.slendernessClause ?? '10.11.5', demand: `k·ℓu/r = ${fmt(klrMost, 1)}`, capacity: `≤ ${set.slendernessMax}`, ratio: klrMost / set.slendernessMax })] : []),
    ],
    ...(ntc ? {
      hoops: leastHoops,
      after: (a: ColumnAdopted) => {
        const e = ends(a), hx = confinedTies(d, a, c).hx, most = everyBar ? 0.3 : 0.5, own = leastHoops(a);
        return [
          check('rcSheets.aci08.v.leastTies', own <= 1 + 1e-6, { clause: '6.4.3.2.1', demand: "Av/s ≥ max(0.062·√f'c; 0.35)·bw/fyt", capacity: `${fmt((2 * barArea(a.tieDia)) / a.tieSpacing)} cm²/m`, ratio: own }),
          check('rcSheets.aci08.v.endHoops', hx <= most + 1e-6, { clause: '6.4.4.4.2.4, 6.4.4.4.2.6', demand: `Lo = ${fmt(e.lo * 100, 0)} cm; so = ${fmt(Math.min(e.so, a.tieSpacing) * 100, 1)} cm; hx = ${fmt(hx * 100, 0)} cm`, capacity: `hx ≤ ${fmt(most * 100, 0)} cm` }),
        ];
      },
      endHoops: ends,
    } : {}),
    ...(system ? {
      seismic: (a: ColumnAdopted) => e060RoundSeismic({ set, system, d, c, a, fmt }),
      dress: (a: ColumnAdopted) => confineRing21({ set, system, d, c, a, fmt }),
      ...(c.minMn ? { enough: (a: ColumnAdopted) => leastNominal(d, c, a) >= c.minMn! - 1e-6 } : {}),
    } : {}),
  };
};
