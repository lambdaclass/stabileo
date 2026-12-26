import type { Exposure } from '../cirsoc102/wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { derived, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { designPressure as sharedPressure, directionalWindCases, wallCp, windBuilding, withoutPartialWind } from '../families/directional-wind';
import { invalidField } from '../families/code-input-guard';
import { BD_ADAPTER, CATEGORIES, ENCLOSURES, EXPOSURES, WIND_DEFAULTS, categoryOf, codeInput, type BdBasisInput, type BdExposure, type BdWindInput, type OccupancyCategory } from './inputs';
import { place } from './places';
import { BNBC } from './refs';

/** Table 6.2.10. */
export const EXPOSURE: Readonly<Record<BdExposure, { alpha: number; zg: number }>> = Object.freeze({
  A: { alpha: 7.0, zg: 365.76 },
  B: { alpha: 9.5, zg: 274.32 },
  C: { alpha: 11.5, zg: 213.36 },
});
export const Z_MIN_M = 4.57;
/** Table 6.2.12, buildings' main wind-force resisting system. */
export const KD = 0.85;
/** Sec 2.4.8.1, rigid structures. */
export const G_RIGID = 0.85;
/** Sec 2.4.1, minimum design wind loading. */
export const MIN_KNM2 = 0.5;
/** Table 6.2.9; category I takes the 0.87 of regions up to 44 m/s, which the 0.77 of cyclone-prone regions above it never exceeds. */
export const IMPORTANCE: Readonly<Record<OccupancyCategory, number>> = { I: 0.87, II: 1, III: 1.15, IV: 1.15 };
/** The equivalent exposure of CIRSOC 102 / ASCE 7 the shared case generator is told; it reads only the geometry. */
const AS_EXPOSURE: Readonly<Record<BdExposure, Exposure>> = { A: 'B', B: 'C', C: 'D' };

export const REF = {
  speed: BNBC('Table 6.2.8', 'basic wind speeds for selected locations'),
  importance: BNBC('Table 6.2.9', 'importance factor (wind loads)'),
  exposure: BNBC('Table 6.2.10', 'terrain exposure constants'),
  kz: BNBC('Table 6.2.11', 'velocity pressure exposure coefficients'),
  kd: BNBC('Table 6.2.12', 'wind directionality factor'),
  kzt: BNBC('2.4.7.2', 'topographic factor'),
  g: BNBC('2.4.8.1', 'gust effect factor, rigid structures'),
  qz: BNBC('2.4.9.5', 'velocity pressure, Eq. 6.2.17'),
  gcpi: BNBC('Figure 6.2.5', 'internal pressure coefficient'),
  cp: BNBC('Figure 6.2.6', 'external pressure coefficients'),
  p: BNBC('2.4.11.2', 'main wind-force resisting systems, Eq. 6.2.19'),
  min: BNBC('2.4.1', 'minimum design wind loading'),
  cases: BNBC('Figure 6.2.9', 'design wind load cases'),
};

/** Table 6.2.11, note 2, Case 2: Kz = 2.01 (z/zg)^(2/α), z not below 4.57 m. */
export function kz(zM: number, exposure: BdExposure): number {
  const { alpha, zg } = EXPOSURE[exposure];
  return 2.01 * Math.pow(Math.min(Math.max(zM, Z_MIN_M), zg) / zg, 2 / alpha);
}

/** Eq. 6.2.17, N/m² with V in m/s: qz = 0.613 Kz Kzt Kd V² I. */
export function velocityPressure(zM: number, w: { V: number; exposure: BdExposure; kzt: number; importance: number }): number {
  return 0.613 * kz(zM, w.exposure) * w.kzt * KD * w.V * w.V * w.importance;
}

/** Eq. 6.2.19 with q already holding Kd and I. */
export const designPressure = (q: number, qi: number, cp: number, gcpi: number): number => sharedPressure(q, qi, cp, gcpi, G_RIGID);
export { wallCp };

/** V from the location, or the one typed; undefined where neither gives a positive speed. */
export function basicSpeed(wi: BdWindInput): { v: number; from: 'location' | 'typed' } | undefined {
  const p = place(wi.location);
  if (p?.v !== undefined) return { v: p.v, from: 'location' };
  return wi.V !== undefined && wi.V > 0 ? { v: wi.V, from: 'typed' } : undefined;
}

export function planBdWind(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const none = { windQh: undefined };
  return withoutPartialWind(sink, none, (work) => planUnchecked(input, allLevels, work) ?? none);
}

/** What keeps the wind inputs from a plan: a value outside its options, a place Table 6.2.8 lacks, no speed, or Kzt under 1. */
export function windInputRefusal(wi: BdWindInput, basis: BdBasisInput): EngineMessage | undefined {
  const invalid = invalidField(wi, { exposure: [...EXPOSURES], enclosure: [...ENCLOSURES] }) ?? invalidField(basis, { category: [...CATEGORIES] });
  if (invalid) return invalid;
  if (wi.location !== undefined && place(wi.location)?.v === undefined) return msg('loads.bd.wind.blocked.location', { location: String(wi.location) });
  if (!basicSpeed(wi)) return msg('loads.bd.wind.blocked.speed');
  if (wi.kzt !== undefined && !(wi.kzt >= 1)) return msg('loads.bd.wind.blocked.kzt');
  return undefined;
}

function planUnchecked(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } | undefined {
  if (!input.wind?.enabled) return undefined;
  const wi = codeInput<BdWindInput>(input, BD_ADAPTER.wind);
  const { derivation, refs, unsupportedKeys, blockedKeys, assumptions } = sink;
  const refusal = windInputRefusal(wi, codeInput<BdBasisInput>(input, BD_ADAPTER.basis));
  if (refusal) { blockedKeys.push(refusal); return undefined; }
  const speed = basicSpeed(wi)!;
  if (input.wind.structure && input.wind.structure.kind !== 'building') { unsupportedKeys.push(msg('loads.bd.wind.unsupported.otherStructure')); return undefined; }
  const b = windBuilding(input, allLevels);
  if (!b) { unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return undefined; }

  const category = categoryOf(input);
  const exposure = wi.exposure ?? WIND_DEFAULTS.exposure;
  const kzt = wi.kzt ?? WIND_DEFAULTS.kzt;
  const enclosure = wi.enclosure ?? WIND_DEFAULTS.enclosure;
  const importance = IMPORTANCE[category];
  const w = { V: speed.v, exposure, kzt, importance };
  const qh = velocityPressure(b.h, w);
  const gcpi = internalPressureCoefficient(enclosure);
  refs.push(REF.speed, REF.importance, REF.qz, REF.kz, REF.exposure, REF.kd, REF.kzt, REF.g, REF.gcpi, REF.cp, REF.p);
  derivation.push(msg(speed.from === 'location' ? 'loads.bd.wind.derivation.location' : 'loads.bd.wind.derivation.typed', { location: wi.location ?? '', v: round(speed.v, 1) }));
  derivation.push(msg('loads.bd.wind.derivation.qh', {
    category, i: importance, exposure, h: round(b.h, 2), kh: round(kz(b.h, exposure), 3), kzt: round(kzt, 3), kd: KD, qh: round(qh, 0), g: G_RIGID, gcpi,
  }));
  if (wi.exposure === undefined) assumptions.push(msg('loads.bd.wind.assumption.exposure', { exposure }));
  if (category === 'I') unsupportedKeys.push(msg('loads.bd.wind.note.categoryI'));
  const done = directionalWindCases(input, b, {
    qz: (z) => velocityPressure(z, w), breaks: [Z_MIN_M, EXPOSURE[exposure].zg], g: G_RIGID, gcpi, minimum: { wall: MIN_KNM2, roof: MIN_KNM2 },
    enclosure, exposure: AS_EXPOSURE[exposure], kzt, speed: speed.v, roofSlopeDeg: wi.roofSlopeDeg ?? input.wind.roofSlopeDeg ?? 0,
    axes: wi.directions ?? { x: true, y: true }, caseSet: wi.caseSet ?? WIND_DEFAULTS.caseSet,
  }, {
    walls: 'loads.bd.wind.derivation.walls', minimumGoverns: 'loads.bd.wind.minimumGoverns', cases: 'loads.bd.wind.derivation.cases', cases34: 'loads.bd.wind.cases34NeedBothAxes',
    refs: { min: REF.min, cases: REF.cases },
  }, sink);
  if (!done) { blockedKeys.push(msg('loads.tr.noDirection')); return undefined; }
  unsupportedKeys.push(msg('loads.bd.wind.note.rigid'));
  return { windQh: derived(qh, [REF.qz], 'N/m²') };
}
