import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import type { LowRiseBuilding } from '../families/low-rise-wind';
import { invalidField } from '../families/code-input-guard';
import { MPH } from '../asce7/refs';
import { lowRise716, planWind716, windFieldsRefusal, windRefs716, type WindCode716 } from '../asce7-16/wind';
import { PK_ADAPTER, PK_ENCLOSURES, PK_EXPOSURES, WIND_DEFAULTS, WIND_REGIONS, codeInput, type PkWindInput, type WindRegion } from './inputs';
import { A716, BCP } from './refs';

export { designPressure, groundElevationKe, kz, velocityPressure, wallCp } from '../asce7-16/wind';

/** Section 1609.3. */
export const REGION_SPEED_MPH: Readonly<Record<Exclude<WindRegion, 'site'>, number>> = { interior: 100, coast: 120 };

/** V of the region, m/s, or the site value typed; undefined where a site value is asked for and none given. */
export function basicSpeed(wi: PkWindInput): { v: number; region: WindRegion } | undefined {
  const region = wi.speedRegion ?? WIND_DEFAULTS.region;
  if (region === 'site') return wi.V !== undefined && wi.V > 0 ? { v: wi.V, region } : undefined;
  return { v: REGION_SPEED_MPH[region] * MPH, region };
}

/** What keeps the wind inputs from a plan: a value outside its options, no speed, Kzt under 1, or a ground elevation out of range. */
export function windInputRefusal(wi: PkWindInput): EngineMessage | undefined {
  const invalid = invalidField(wi, { speedRegion: [...WIND_REGIONS], exposure: [...PK_EXPOSURES], enclosure: [...PK_ENCLOSURES] });
  if (invalid) return invalid;
  if (!basicSpeed(wi)) return msg('loads.pk.wind.blocked.speed');
  return windFieldsRefusal(wi, 'loads.pk');
}

const PK: WindCode716<PkWindInput> = {
  prefix: 'loads.pk', refs: windRefs716(BCP('1609.3', 'basic design wind speed'), A716),
  read: (codeInputs) => codeInput<PkWindInput>({ codeInputs }, PK_ADAPTER.wind),
  refusal: windInputRefusal,
  speed: (wi) => {
    const { v, region } = basicSpeed(wi)!;
    return {
      v, from: msg(`loads.pk.wind.derivation.${region}`, { v: round(v, 2), mph: round(v / MPH, 1) }),
      ...(wi.speedRegion === undefined ? { assumed: msg('loads.pk.wind.assumption.region') } : {}),
    };
  },
};

export const planPkWind = (input: LoadPlanInput, levels: LevelMass[], sink: PlanSink) => planWind716(PK, input, levels, sink);
export const pkLowRise = (b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>) => lowRise716(PK, b, codeInputs);
