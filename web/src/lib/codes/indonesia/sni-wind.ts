import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import type { LowRiseBuilding } from '../families/low-rise-wind';
import { invalidField } from '../families/code-input-guard';
import { lowRise716, planWind716, windFieldsRefusal, windRefs716, type WindCode716 } from '../asce7-16/wind';
import { ID_ADAPTER, ID_ENCLOSURES, ID_EXPOSURES, codeInput, type IdWindInput } from './inputs';
import { SNI1727 } from './refs';

/** What keeps the wind inputs from a plan: a value outside its options, no speed, Kzt under 1, or a ground elevation out of range. */
export function windInputRefusal(wi: IdWindInput): EngineMessage | undefined {
  const invalid = invalidField(wi, { exposure: [...ID_EXPOSURES], enclosure: [...ID_ENCLOSURES] });
  if (invalid) return invalid;
  if (!(wi.V !== undefined && wi.V > 0)) return msg('loads.id.wind.blocked.speed');
  return windFieldsRefusal(wi, 'loads.id');
}

const ID: WindCode716<IdWindInput> = {
  prefix: 'loads.id', refs: windRefs716(SNI1727('26.5.1', 'basic wind speed'), SNI1727),
  read: (codeInputs) => codeInput<IdWindInput>({ codeInputs }, ID_ADAPTER.wind),
  refusal: windInputRefusal,
  speed: (wi) => ({ v: wi.V!, from: msg('loads.id.wind.derivation.speed', { v: round(wi.V!, 2) }) }),
};

export const planIdWind = (input: LoadPlanInput, levels: LevelMass[], sink: PlanSink) => planWind716(ID, input, levels, sink);
export const idLowRise = (b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>) => lowRise716(ID, b, codeInputs);
