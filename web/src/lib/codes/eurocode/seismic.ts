import { fromProject, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { combinationLabel, type CombinationTerm, type LoadCombinationSpec } from '../cirsoc101/combinations';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { EN1990, EN1998_1 } from './refs';
import { SEISMIC_ADAPTER, SEISMIC_DEFAULTS, SNOW_ADAPTER, type EcSeismicInput, type EcSnowInput, type GroundType, type ImportanceClass, type Occupancy, type PeriodSystem } from './inputs';
import { psiFactors, SNOW_ALTITUDE_LIMIT_M } from './basis';
import { categoryOfOccupancy } from './imposed';
import type { ImposedCategory } from './context';

export interface SpectrumParams { S: number; TB: number; TC: number; TD: number }

export const SPECTRUM: Readonly<Record<1 | 2, Readonly<Record<GroundType, SpectrumParams>>>> = {
  1: {
    A: { S: 1.0, TB: 0.15, TC: 0.4, TD: 2.0 }, B: { S: 1.2, TB: 0.15, TC: 0.5, TD: 2.0 }, C: { S: 1.15, TB: 0.2, TC: 0.6, TD: 2.0 },
    D: { S: 1.35, TB: 0.2, TC: 0.8, TD: 2.0 }, E: { S: 1.4, TB: 0.15, TC: 0.5, TD: 2.0 },
  },
  2: {
    A: { S: 1.0, TB: 0.05, TC: 0.25, TD: 1.2 }, B: { S: 1.35, TB: 0.05, TC: 0.25, TD: 1.2 }, C: { S: 1.5, TB: 0.1, TC: 0.25, TD: 1.2 },
    D: { S: 1.8, TB: 0.1, TC: 0.3, TD: 1.2 }, E: { S: 1.6, TB: 0.05, TC: 0.25, TD: 1.2 },
  },
};
export const GAMMA_I: Readonly<Record<ImportanceClass, number>> = { I: 0.8, II: 1.0, III: 1.2, IV: 1.4 };
export const CT: Readonly<Record<PeriodSystem, number>> = { steelMrf: 0.085, concreteMrf: 0.075, other: 0.05 };
export const BETA = 0.2;
export const ACCIDENTAL_E = 0.05;
export const AVG_RATIO: Readonly<Record<1 | 2, number>> = { 1: 0.9, 2: 0.45 };
/** §4.3.3.5.2(1): the vertical component is considered above this avg, in g. */
export const AVG_THRESHOLD = 0.25;
/** §3.2.2.5(6): the behaviour factor of the vertical component, at most 1,5. */
export const Q_VERTICAL = 1.5;
/** §4.3.3.5.2(4) with eqs. 4.20–4.22: the other components at 0,30. */
export const COMPONENT_SHARE = 0.3;
const HORIZONTAL_LEADS = 'EH';
const VERTICAL_LEADS = '0.3EH';

/** avg in g (Table 3.4: avg/ag), and whether the vertical component is on, as typed or by the threshold. */
export function verticalOf(ci: EcSeismicInput): { avg: number; on: boolean; byDefault: boolean } | null {
  if (!(ci.agR! > 0)) return null;
  const type = ci.spectrumType ?? SEISMIC_DEFAULTS.spectrumType;
  const ag = (ci.gammaI ?? GAMMA_I[ci.importance ?? SEISMIC_DEFAULTS.importance]) * ci.agR!;
  const avg = AVG_RATIO[type] * ag;
  return { avg, on: ci.vertical ?? avg > AVG_THRESHOLD, byDefault: ci.vertical === undefined };
}

export interface EcSeismicDetail extends SeismicPlanDetail {
  ec?: { avg: number; kv: number; grouped?: boolean };
}

export function designSpectrum(T: number, ag: number, p: SpectrumParams, q: number): number {
  const { S, TB, TC, TD } = p;
  if (T <= TB) return ag * S * (2 / 3 + (T / TB) * (2.5 / q - 2 / 3));
  if (T <= TC) return ag * S * 2.5 / q;
  if (T <= TD) return Math.max(ag * S * 2.5 / q * TC / T, BETA * ag);
  return Math.max(ag * S * 2.5 / q * TC * TD / (T * T), BETA * ag);
}

export const approximatePeriod = (system: PeriodSystem, H: number) => CT[system] * H ** 0.75;
export const correctionLambda = (T1: number, TC: number, storeys: number) => (T1 <= 2 * TC && storeys > 2 ? 0.85 : 1);

export function storeyForces(Fb: number, levels: ReadonlyArray<{ z: number; w: number }>): number[] {
  const sum = levels.reduce((s, l) => s + l.z * l.w, 0);
  return levels.map((l) => (sum > 0 ? Fb * l.z * l.w / sum : 0));
}

export function phiFactor(cat: ImposedCategory | undefined, top: boolean, occupancy: Occupancy): number {
  if (cat === 'A' || cat === 'B' || cat === 'C') return top ? 1 : occupancy === 'correlated' ? 0.8 : 0.5;
  return 1;
}

export function psiE(occupancyKey: string, top: boolean, occupancy: Occupancy): number {
  const cat = categoryOfOccupancy(occupancyKey);
  if (!cat) return 0;
  return phiFactor(cat, top, occupancy) * psiFactors().eurocode.imposed[cat][2];
}

const NOT_EC = new Set(['loadPlan.assumption.liveParticipation', 'loadPlan.derivation.seismicSnow']);

/** What a country that adopts EN 1998-1 changes in its plan: who is cited and the shares of the live load. */
export interface Ec8Country {
  cite: (clause: string, label?: string) => ClauseRef;
  psi2: ClauseRef;
  psiE: (occupancyKey: string, top: boolean, occupancy: Occupancy) => number;
}
const RECOMMENDED: Ec8Country = { cite: EN1998_1, psi2: EN1990('Table A1.1', 'psi2'), psiE };

export function planEcSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink, { cite, psi2, psiE }: Ec8Country = RECOMMENDED): {
  seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined;
} {
  const none = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return none;
  const { cases, nodal, derivation, refs, assumptions, unsupportedKeys, blockedKeys } = sink;
  for (const list of [assumptions, derivation]) for (let i = list.length - 1; i >= 0; i--) if (NOT_EC.has(list[i]!.key)) list.splice(i, 1);
  for (let i = refs.length - 1; i >= 0; i--) if (refs[i]!.regulation === 'inpres-cirsoc-103-i') refs.splice(i, 1);

  const ci = { ...SEISMIC_DEFAULTS, ...((input.codeInputs?.[SEISMIC_ADAPTER] ?? {}) as EcSeismicInput) };
  if (!(ci.agR! > 0)) { blockedKeys.push(msg('loads.ec.blocked.agR')); return none; }
  if (!ci.groundType || !SPECTRUM[1][ci.groundType]) { blockedKeys.push(msg('loads.ec.blocked.groundType')); return none; }
  if (!(ci.q! >= 1)) { blockedKeys.push(msg('loads.ec.blocked.q')); return none; }
  const dirs = ci.directions;
  if (!dirs.x && !dirs.y) { unsupportedKeys.push(msg('loads.ec.seismic.noDirection')); return none; }

  const snowCi = (input.codeInputs?.[SNOW_ADAPTER.eurocode] ?? {}) as EcSnowInput;
  const psi2S = (snowCi.altitude ?? 0) > SNOW_ALTITUDE_LIMIT_M ? psiFactors().eurocode.snowHigh[2] : psiFactors().eurocode.snowLow[2];
  const balanced = cases.findIndex((c) => c.type === 'S' && c.nameKey === 'loads.ec.snowCase.i');
  const weigh = familySeismicMass(input, levels, sink, psi2S > 0 ? balanced : -1);
  const topIndex = levels.reduce((k, l, i) => (l.elevation > levels[k]!.elevation ? i : k), 0);
  // ψE = φ·ψ2 by the category of each part of a level's live load (§4.2.4, Table 4.2): the floors'
  // at their storey's φ, a roof with an occupancy of its own at its category and the roof's φ = 1.
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  levels.forEach((lv, i) => {
    const e = psiE(input.occupancyKey, i === topIndex, ci.occupancy);
    const roofLive = roofKey ? Math.min(lv.liveRoofKN ?? 0, lv.liveTotalKN) : 0;
    const eRoof = roofKey ? psiE(roofKey, true, ci.occupancy) : e;
    weigh(i, e, eRoof, 0, psi2S);
    derivation.push(roofLive > 0
      ? msg('loads.ec.seismic.levelRoof', { elevation: round(lv.elevation, 2), psiE: round(e, 3), live: round(lv.liveTotalKN - roofLive, 1), psiRoof: round(eRoof, 3), liveRoof: round(roofLive, 1), weight: round(lv.weightKN, 1) })
      : msg('loads.ec.seismic.level', { elevation: round(lv.elevation, 2), psiE: round(e, 3), live: round(lv.liveTotalKN, 1), weight: round(lv.weightKN, 1) }));
  });
  refs.push(cite('3.2.4', 'masses, eq. 3.17'), cite('4.2.4', 'psiE'), cite('Table 4.2', 'phi'), psi2);

  const base = Math.min(...levels.map((l) => l.elevation));
  const elevated = levels.filter((l) => l.elevation > base && l.weightKN > 0);
  const W = elevated.reduce((s, l) => s + l.weightKN, 0);
  if (!(W > 0)) { unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return none; }
  const H = levels[topIndex]!.elevation - base;
  const p = SPECTRUM[ci.spectrumType][ci.groundType];
  const gammaI = ci.gammaI ?? GAMMA_I[ci.importance];
  const ag = gammaI * ci.agR!;
  const typed = ci.t1 !== undefined && ci.t1 > 0;
  if (!typed && H > 40) {
    blockedKeys.push(msg('loads.ec.seismic.periodHeight', { h: H }));
    return none;
  }
  const T1 = typed ? ci.t1! : approximatePeriod(ci.periodSystem, H);
  const limit = Math.min(4 * p.TC, 2);
  if (T1 > limit) { blockedKeys.push(msg('loads.ec.blocked.lateralForceMethod', { t1: round(T1, 3), limit: round(limit, 3) })); return none; }
  assumptions.push(msg('loads.ec.seismic.regularAssumed'));
  const Sd = designSpectrum(T1, ag, p, ci.q!);
  const lambda = correctionLambda(T1, p.TC, elevated.length);
  const Fb = Sd * W * lambda;
  derivation.push(msg('loads.ec.seismic.spectrum', {
    type: ci.spectrumType, ground: ci.groundType, s: p.S, tb: p.TB, tc: p.TC, td: p.TD, agr: round(ci.agR!, 4), gi: gammaI, ag: round(ag, 4), q: ci.q!,
  }));
  derivation.push(typed ? msg('loads.ec.seismic.periodTyped', { t1: round(T1, 3) }) : msg('loads.ec.seismic.period', { t1: round(T1, 3), ct: CT[ci.periodSystem], h: round(H, 2) }));
  derivation.push(msg('loads.ec.seismic.baseShear', { sd: round(Sd, 4), lambda, w: round(W, 1), fb: round(Fb, 1) }));
  derivation.push(msg('loadPlan.derivation.seismic', { weight: round(W, 1), coefficient: round(Fb / W, 4), baseShear: round(Fb, 1) }));
  refs.push(
    cite('3.1.2', 'ground types, Table 3.1'), cite(ci.spectrumType === 1 ? 'Table 3.2' : 'Table 3.3', 'spectrum parameters'),
    cite('3.2.2.5', 'design spectrum'), cite('4.2.5', 'importance factor'), cite('4.3.3.2.2', 'base shear, eq. 4.5'),
    cite('4.3.3.2.3', 'distribution, eq. 4.11'), cite('4.3.2', 'accidental torsion'), cite('4.3.3.3.3', 'torsional moments'),
  );
  // §4.3.3.5.2: the vertical component above avg = 0,25 g, for the elements it lists. The plateau
  // of the vertical design spectrum (§3.2.2.5(5), S = 1, q ≤ 1,5) on the permanent load, as the
  // period of those elements is not known here.
  const avg = AVG_RATIO[ci.spectrumType] * ag;
  const verticalOn = ci.vertical ?? avg > AVG_THRESHOLD;
  const kv = verticalOn ? avg * 2.5 / Q_VERTICAL : 0;
  if (verticalOn) {
    refs.push(cite('4.3.3.5.2', 'vertical component'), cite('Table 3.4', 'vertical spectrum'), cite('3.2.2.5(6)', 'q for the vertical component'));
    derivation.push(msg('loads.ec.seismic.verticalOn', { avg: round(avg, 3), kv: round(kv, 4), q: Q_VERTICAL }));
    unsupportedKeys.push(msg('loads.ec.seismic.verticalWhole'));
  } else if (avg > AVG_THRESHOLD) {
    unsupportedKeys.push(msg('loads.ec.seismic.verticalOff', { avg: round(avg, 3) }));
  } else {
    derivation.push(msg('loads.ec.seismic.verticalBelow', { avg: round(avg, 3) }));
  }

  const forces = storeyForces(Fb, elevated.map((l) => ({ z: l.elevation - base, w: l.weightKN })));
  const extent = (ids: number[], k: 'x' | 'y') => {
    const v = ids.map((id) => input.model.nodes.get(id)?.[k]).filter((c): c is number => c !== undefined);
    return v.length ? Math.max(...v) - Math.min(...v) : 0;
  };
  const both = dirs.x && dirs.y && ci.combine30;
  if (both) refs.push(cite('4.3.3.5.1(3)', 'combination of components, 0.30'));
  const grouped = both && verticalOn;
  for (const main of ['X', 'Y'] as const) {
    if (!(main === 'X' ? dirs.x : dirs.y)) continue;
    for (const s of [1, -1] as const) {
      for (const t of both ? ([1, -1] as const) : ([0] as const)) {
        const index = cases.length;
        const e = s > 0 ? '+' : '−';
        const group = grouped ? { group: HORIZONTAL_LEADS } : {};
        cases.push(t === 0
          ? { existingId: null, type: 'E', nameKey: 'loads.ec.seismicCase', nameParams: { dir: main, e }, ...group }
          : { existingId: null, type: 'E', nameKey: 'loads.ec.seismicCase30', nameParams: { dir: main, e, other: main === 'X' ? 'Y' : 'X', sign: t > 0 ? '+' : '−' }, ...group });
        elevated.forEach((lv, k) => {
          const F = forces[k] ?? 0, Fo = 0.3 * Math.abs(t) * F;
          const Fx = main === 'X' ? F : t * Fo, Fy = main === 'Y' ? F : t * Fo;
          const mt = s * ACCIDENTAL_E * (Math.abs(Fx) * extent(lv.nodeIds, 'y') + Math.abs(Fy) * extent(lv.nodeIds, 'x'));
          for (const n of seismicLevelLoads(input.model.nodes, lv, Fx, Fy, mt)) nodal.push({ nodeId: n.nodeId, caseType: 'E', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0, ...(n.mz ? { mz: n.mz } : {}) });
        });
      }
    }
  }
  if (grouped) {
    for (const t of [1, -1] as const) {
      for (const s of [1, -1] as const) {
        const index = cases.length;
        cases.push({ existingId: null, type: 'E', nameKey: 'loads.ec.seismicCaseVertical', nameParams: { sign: t > 0 ? '+' : '−', e: s > 0 ? '+' : '−' }, group: VERTICAL_LEADS });
        elevated.forEach((lv, k) => {
          const Fx = COMPONENT_SHARE * (forces[k] ?? 0), Fy = t * Fx;
          const mt = s * ACCIDENTAL_E * Fx * (extent(lv.nodeIds, 'y') + extent(lv.nodeIds, 'x'));
          for (const n of seismicLevelLoads(input.model.nodes, lv, Fx, Fy, mt)) nodal.push({ nodeId: n.nodeId, caseType: 'E', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0, ...(n.mz ? { mz: n.mz } : {}) });
        });
      }
    }
  }
  derivation.push(msg(both ? 'loads.ec.seismic.cases30' : 'loads.ec.seismic.cases', { e: ACCIDENTAL_E * 100 }));
  const detail: EcSeismicDetail = { source: 'manual', stories: [], c: Fb / W, t: T1, ...(verticalOn ? { ec: { avg, kv, ...(grouped ? { grouped } : {}) } } : {}) };
  return { seismicWeight: fromProject(W, 'kN'), baseShear: fromProject(Fb, 'kN'), seismicDetail: detail };
}

/**
 * The vertical component in the seismic combinations (§4.3.3.5.2(4), eqs. 4.20–4.22): EEdz on the
 * permanent load as ± kv·G. With a horizontal component leading, D ± 0,30·kv; with the vertical
 * leading, the horizontal case at 0,30 and D ± kv.
 */
export function ecVertical(combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink, cite: Ec8Country['cite'] = EN1998_1): LoadCombinationSpec[] {
  const ec = (detail as EcSeismicDetail | undefined)?.ec;
  if (!ec || !(ec.kv > 0)) return combinations;
  const out = combinations.flatMap((c): LoadCombinationSpec[] => {
    const e = c.terms.find((t) => t.symbol === 'E' && t.factor !== 0);
    if (!e || !c.terms.some((t) => t.symbol === 'D') || c.purpose === 'service') return [c];
    const variants: Array<{ tag: string; eShare: number; dv: number }> = [
      { tag: '+0.3Ez', eShare: 1, dv: COMPONENT_SHARE * ec.kv }, { tag: '-0.3Ez', eShare: 1, dv: -COMPONENT_SHARE * ec.kv },
      { tag: '+Ez', eShare: COMPONENT_SHARE, dv: ec.kv }, { tag: '-Ez', eShare: COMPONENT_SHARE, dv: -ec.kv },
    ];
    return variants.map((v) => {
      const vertical = v.eShare < 1;
      const eTerm = (t: CombinationTerm): CombinationTerm => (ec.grouped
        ? { ...t, group: vertical ? VERTICAL_LEADS : HORIZONTAL_LEADS }
        : { ...t, factor: +(t.factor * v.eShare).toFixed(4) });
      const terms = c.terms.map((t) => (t.symbol === 'D' ? { ...t, factor: +(t.factor + v.dv).toFixed(4) } : t.symbol === 'E' ? eTerm(t) : t));
      return { ...c, id: `${c.id}${v.tag}`, terms, label: combinationLabel(terms) };
    });
  });
  sink.refs.push(cite('4.3.3.5.2(4)', 'eqs. 4.20–4.22'));
  sink.derivation.push(msg('loads.ec.seismic.verticalCombos', { kv: round(ec.kv, 4), share: COMPONENT_SHARE, kv3: round(COMPONENT_SHARE * ec.kv, 4) }));
  return out;
}
