import type { LoadPlanInput } from '../../engine/loads/load-plan';
import type { Enclosure, Exposure } from '../cirsoc102/wind';
import { WIND_DEFAULTS_716, type WindFields716 } from '../asce7-16/wind';
import { SITE_CLASSES_716, type SiteClass716 } from '../asce7-16/spectrum';
import type { SeismicFields716 } from '../asce7-16/seismic';

export const PK_ADAPTER = {
  basis: 'bcp2021-basis',
  loads: 'bcp2021-loads',
  wind: 'bcp2021-wind',
  seismic: 'bcp2021-seismic',
} as const;

/** ASCE 7-16 Table 1.5-1, as BCP 2021 Table 1604.5 classifies buildings. */
export type RiskCategory = 'I' | 'II' | 'III' | 'IV';
export const RISK_CATEGORIES: readonly RiskCategory[] = ['I', 'II', 'III', 'IV'];
export interface PkBasisInput { riskCategory?: RiskCategory }
export const BASIS_DEFAULTS = { riskCategory: 'II' as RiskCategory };

/** Section 1609.3: 100 mph inland, 120 mph along the coast; mountains and gorges take a site value. */
export type WindRegion = 'interior' | 'coast' | 'site';
export const WIND_REGIONS: readonly WindRegion[] = ['interior', 'coast', 'site'];
export const PK_EXPOSURES: readonly Exposure[] = ['B', 'C', 'D'];
export const PK_ENCLOSURES: readonly Enclosure[] = ['enclosed', 'partiallyEnclosed'];
export interface PkWindInput extends WindFields716 {
  speedRegion?: WindRegion;
  /** m/s, read only for a site value. */
  V?: number;
}
export const WIND_DEFAULTS = { region: 'interior' as WindRegion, ...WIND_DEFAULTS_716 };

export type PkSiteClass = SiteClass716;
export const PK_SITE_CLASSES = SITE_CLASSES_716;
/** SS and S1 of Figures 1613.2.1(1) and (2); BCP 2021 prints no map of TL. */
export type PkSeismicInput = SeismicFields716;
export const SEISMIC_DEFAULTS = { siteClass: 'D' as PkSiteClass, systemKey: 'concreteSMF', periodKey: 'concreteMRF', tl: 8 };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

/** The Risk Category stated in the combinations pane; one the code does not have reads as II here, and the plans refuse it. */
export function riskOf(input?: Pick<LoadPlanInput, 'codeInputs'>): RiskCategory {
  const c = input ? codeInput<PkBasisInput>(input, PK_ADAPTER.basis).riskCategory : undefined;
  return c !== undefined && RISK_CATEGORIES.includes(c) ? c : BASIS_DEFAULTS.riskCategory;
}
