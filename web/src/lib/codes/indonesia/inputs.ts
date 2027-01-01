import type { LoadPlanInput } from '../../engine/loads/load-plan';
import type { Enclosure, Exposure } from '../cirsoc102/wind';
import { WIND_DEFAULTS_716, type WindFields716 } from '../asce7-16/wind';
import { SITE_CLASSES_716, type SiteClass716 } from '../asce7-16/spectrum';
import type { SeismicFields716 } from '../asce7-16/seismic';

export const ID_ADAPTER = {
  basis: 'sni1726-basis',
  loads: 'sni1727-loads',
  wind: 'sni1727-wind',
  seismic: 'sni1726-seismic',
} as const;

/** SNI 1726:2019 Tabel 3. */
export type RiskCategory = 'I' | 'II' | 'III' | 'IV';
export const RISK_CATEGORIES: readonly RiskCategory[] = ['I', 'II', 'III', 'IV'];
export interface IdBasisInput { riskCategory?: RiskCategory }
export const BASIS_DEFAULTS = { riskCategory: 'II' as RiskCategory };

export const ID_EXPOSURES: readonly Exposure[] = ['B', 'C', 'D'];
export const ID_ENCLOSURES: readonly Enclosure[] = ['enclosed', 'partiallyEnclosed'];
export interface IdWindInput extends WindFields716 {
  /** m/s, of the building's Risk Category: SNI 1727:2020 prints no map. */
  V?: number;
}
export const WIND_DEFAULTS = WIND_DEFAULTS_716;

export const ID_SITE_CLASSES = SITE_CLASSES_716;
export interface IdSeismicInput extends SeismicFields716 {
  /** Whether the shear wave velocity of a site of class SB was measured (6.1.3). */
  rockMeasured?: boolean;
}
/** 5.1: class SE with the soil unknown. TL of Gambar 20 goes from 6 to 20 s; 20 s gives the largest force. */
export const SEISMIC_DEFAULTS = { siteClass: 'E' as SiteClass716, systemKey: 'concreteSMF', periodKey: 'concreteMRF', tl: 20 };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

/** The Risk Category stated in the combinations pane; one the code does not have reads as II here, and the plans refuse it. */
export function riskOf(input?: Pick<LoadPlanInput, 'codeInputs'>): RiskCategory {
  const c = input ? codeInput<IdBasisInput>(input, ID_ADAPTER.basis).riskCategory : undefined;
  return c !== undefined && RISK_CATEGORIES.includes(c) ? c : BASIS_DEFAULTS.riskCategory;
}
