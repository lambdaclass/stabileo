import type { Enclosure, Exposure } from '../cirsoc102/wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { directionalCases, referenceHeight } from '../cirsoc102/low-rise';
import type { LowRiseBuilding, LowRiseWindResult } from '../families/low-rise-wind';
import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import type { WindCaseSet } from '../../engine/loads/wind-cases';
import { designPressure as sharedPressure, directionalWindCases, wallCp, windBuilding, withoutPartialWind } from '../families/directional-wind';
import { FT, PSF } from '../asce7/refs';

/** ASCE 7-16 Table 26.11-1, zg in ft as printed. */
export const EXPOSURE_7_16: Readonly<Record<Exposure, { alpha: number; zgFt: number }>> = Object.freeze({
  B: { alpha: 7.0, zgFt: 1200 },
  C: { alpha: 9.5, zgFt: 900 },
  D: { alpha: 11.5, zgFt: 700 },
});
export const Z_MIN_M = 15 * FT;
/** Table 26.6-1, buildings' main wind-force resisting system. */
export const KD = 0.85;
export const G_RIGID = 0.85;
/** Section 27.1.5. */
export const MIN_WALL_KNM2 = 16 * PSF;
export const MIN_ROOF_KNM2 = 8 * PSF;
/** The highest ground elevation taken, m: above any building site. */
export const MAX_ELEVATION_M = 6000;

/** Note 2 of Table 26.10-1: Kz = 2.01 (z/zg)^(2/α), z not below 15 ft. */
export function kz(zM: number, exposure: Exposure): number {
  const { alpha, zgFt } = EXPOSURE_7_16[exposure];
  const zg = zgFt * FT;
  return 2.01 * Math.pow(Math.min(Math.max(zM, Z_MIN_M), zg) / zg, 2 / alpha);
}

export const groundElevationKe = (zeM: number) => Math.exp(-0.000119 * zeM);

/** Eq. 26.10-1 in SI, N/m² with V in m/s: qz = 0.613 Kz Kzt Kd Ke V². */
export function velocityPressure(zM: number, w: { V: number; exposure: Exposure; kzt: number; ke: number }): number {
  return 0.613 * kz(zM, w.exposure) * w.kzt * KD * w.ke * w.V * w.V;
}

export const designPressure = (q: number, qi: number, cp: number, gcpi: number): number => sharedPressure(q, qi, cp, gcpi, G_RIGID);
export { wallCp };

export type WindRefs716 = Record<'speed' | 'kz' | 'exposure' | 'kd' | 'ke' | 'kzt' | 'g' | 'qz' | 'gcpi' | 'cp' | 'p' | 'cases' | 'min', ClauseRef>;

/** The clauses of Chapters 26 and 27, which a code that keeps ASCE's numbering cites as its own. */
export const windRefs716 = (speed: ClauseRef, cite: (c: string, label?: string) => ClauseRef): WindRefs716 => ({
  speed,
  kz: cite('Table 26.10-1', 'velocity pressure exposure coefficients'),
  exposure: cite('Table 26.11-1', 'terrain exposure constants'),
  kd: cite('Table 26.6-1', 'wind directionality factor'),
  ke: cite('Table 26.9-1', 'ground elevation factor'),
  kzt: cite('26.8', 'topographic effects'),
  g: cite('26.11.1', 'gust-effect factor, rigid'),
  qz: cite('26.10-1', 'velocity pressure'),
  gcpi: cite('Table 26.13-1', 'internal pressure coefficient'),
  cp: cite('Figure 27.3-1', 'external pressure coefficients'),
  p: cite('27.3-1', 'design wind pressure, MWFRS'),
  cases: cite('Figure 27.3-8', 'design wind load cases'),
  min: cite('27.1.5', 'minimum design wind loads'),
});

/** The inputs every code of this edition reads beside its speed. */
export interface WindFields716 {
  exposure?: Exposure;
  kzt?: number;
  groundElevationM?: number;
  enclosure?: Enclosure;
  directions?: { x: boolean; y: boolean };
  caseSet?: WindCaseSet;
  roofSlopeDeg?: number;
}
export const WIND_DEFAULTS_716 = { exposure: 'C' as Exposure, kzt: 1, enclosure: 'enclosed' as Enclosure, caseSet: 'all' as WindCaseSet };

export interface WindCode716<I extends WindFields716> {
  /** The prefix of the code's messages, such as `loads.pk`. */
  prefix: string;
  refs: WindRefs716;
  read(codeInputs: Readonly<Record<string, unknown>> | undefined): I;
  refusal(wi: I): EngineMessage | undefined;
  /** V, m/s, with the message that says where it comes from. Read only where nothing refuses the inputs. */
  speed(wi: I): { v: number; from: EngineMessage; assumed?: EngineMessage };
}

/** What keeps the shared inputs from a plan: Kzt under 1, or a ground elevation out of range. */
export function windFieldsRefusal(wi: WindFields716, prefix: string): EngineMessage | undefined {
  if (wi.kzt !== undefined && !(wi.kzt >= 1)) return msg(`${prefix}.wind.blocked.kzt`);
  if (wi.groundElevationM !== undefined && !(wi.groundElevationM >= 0 && wi.groundElevationM <= MAX_ELEVATION_M)) return msg(`${prefix}.wind.blocked.elevation`, { max: MAX_ELEVATION_M });
  return undefined;
}

const site = (wi: WindFields716, V: number) => ({
  V, exposure: wi.exposure ?? WIND_DEFAULTS_716.exposure, kzt: wi.kzt ?? WIND_DEFAULTS_716.kzt,
  ke: wi.groundElevationM !== undefined ? groundElevationKe(wi.groundElevationM) : 1,
});

const qhMessage = (prefix: string, w: ReturnType<typeof site>, h: number, qh: number, gcpi: number) => msg(`${prefix}.wind.derivation.qh`, {
  exposure: w.exposure, h: round(h, 2), kh: round(kz(h, w.exposure), 3), kzt: round(w.kzt, 3), kd: KD, ke: round(w.ke, 3), qh: round(qh, 0), g: G_RIGID, gcpi,
});

export function planWind716<I extends WindFields716>(code: WindCode716<I>, input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const none = { windQh: undefined };
  return withoutPartialWind(sink, none, (work) => planUnchecked(code, input, allLevels, work) ?? none);
}

function planUnchecked<I extends WindFields716>(code: WindCode716<I>, input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } | undefined {
  if (!input.wind?.enabled) return undefined;
  const { prefix, refs: REF } = code;
  const wi = code.read(input.codeInputs);
  const { derivation, refs, unsupportedKeys, blockedKeys, assumptions } = sink;
  const refusal = code.refusal(wi);
  if (refusal) { blockedKeys.push(refusal); return undefined; }
  const speed = code.speed(wi);
  if (input.wind.structure && input.wind.structure.kind !== 'building') { unsupportedKeys.push(msg(`${prefix}.wind.unsupported.otherStructure`)); return undefined; }
  const b = windBuilding(input, allLevels);
  if (!b) { unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return undefined; }

  const w = site(wi, speed.v);
  const enclosure = wi.enclosure ?? WIND_DEFAULTS_716.enclosure;
  const qh = velocityPressure(b.h, w);
  const gcpi = internalPressureCoefficient(enclosure);
  refs.push(REF.speed, REF.qz, REF.kz, REF.exposure, REF.kd, REF.kzt, REF.ke, REF.g, REF.gcpi, REF.cp, REF.p);
  derivation.push(speed.from, qhMessage(prefix, w, b.h, qh, gcpi));
  if (wi.exposure === undefined) assumptions.push(msg(`${prefix}.wind.assumption.exposure`, { exposure: w.exposure }));
  if (speed.assumed) assumptions.push(speed.assumed);
  const done = directionalWindCases(input, b, {
    qz: (z) => velocityPressure(z, w), breaks: [Z_MIN_M, EXPOSURE_7_16[w.exposure].zgFt * FT], g: G_RIGID, gcpi, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 },
    enclosure, exposure: w.exposure, kzt: w.kzt, speed: speed.v, roofSlopeDeg: wi.roofSlopeDeg ?? input.wind.roofSlopeDeg ?? 0,
    axes: wi.directions ?? { x: true, y: true }, caseSet: wi.caseSet ?? WIND_DEFAULTS_716.caseSet,
  }, {
    walls: `${prefix}.wind.derivation.walls`, minimumGoverns: `${prefix}.wind.minimumGoverns`, cases: `${prefix}.wind.derivation.cases`, cases34: `${prefix}.wind.cases34NeedBothAxes`,
    refs: { min: REF.min, cases: REF.cases },
  }, sink);
  if (!done) { blockedKeys.push(msg('loads.tr.noDirection')); return undefined; }
  unsupportedKeys.push(msg(`${prefix}.wind.note.rigid`));
  return { windQh: derived(qh, [REF.qz], 'N/m²') };
}

export function lowRise716<I extends WindFields716>(code: WindCode716<I>, b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = code.read(codeInputs);
  const refusal = code.refusal(wi);
  if (refusal) return { blocked: [refusal] };
  const speed = code.speed(wi);
  const w = site(wi, speed.v);
  const h = referenceHeight(b);
  const q = (z: number) => velocityPressure(Math.max(z, 0), w) / 1000;
  const { cases, cuts } = directionalCases(b, { h, q, leeward: wallCp(b.alongM / Math.max(b.acrossM, 1e-9)).leeward, pressure: designPressure });
  const { speed: ref, qz, kz: kzRef, kd, g, gcpi, cp, p, min } = code.refs;
  return {
    cases, cuts, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 }, q: q(h), heightM: h,
    derivation: [speed.from, qhMessage(code.prefix, w, h, 1000 * q(h), internalPressureCoefficient(b.enclosure))],
    assumptions: [msg('ai.site.windOneCase')], notCovered: [], refs: [ref, qz, kzRef, kd, g, gcpi, cp, p, min],
  };
}
