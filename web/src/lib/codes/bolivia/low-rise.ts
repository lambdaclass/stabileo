import { directionalCases, referenceHeight } from '../cirsoc102/low-rise';
import type { LowRiseBuilding, LowRiseWindResult } from '../families/low-rise-wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { msg } from '../message';
import { BO_ADAPTER, categoryOf, type BoWindInput } from './inputs';
import { MIN_WALL_KNM2, REF, designPressure, pressureMessage, speedMessage, velocityPressure, wallCp, windInputRefusal, windSite } from './nb-wind';

export function boLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[BO_ADAPTER.wind] ?? {}) as BoWindInput;
  const refusal = windInputRefusal(wi);
  if (refusal) return { blocked: [refusal] };
  const w = windSite(wi, categoryOf({ codeInputs }));
  const h = referenceHeight(b);
  const q = (z: number) => velocityPressure(Math.max(z, 0), w) / 1000;
  const { cases, cuts } = directionalCases(b, { h, q, leeward: wallCp(b.alongM / Math.max(b.acrossM, 1e-9)).leeward, pressure: designPressure });
  return {
    cases, cuts, minimum: { wall: MIN_WALL_KNM2, roof: MIN_WALL_KNM2 }, q: q(h), heightM: h,
    derivation: [speedMessage(wi), pressureMessage(w, h, internalPressureCoefficient(b.enclosure))],
    assumptions: [msg('ai.site.windOneCase')], notCovered: [msg('loads.bo.combo.windReturn')],
    refs: [REF.speed, REF.importance, REF.qz, REF.kz, REF.kd, REF.g, REF.gcpi, REF.cp, REF.min],
  };
}
