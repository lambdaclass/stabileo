import { directionalCases, referenceHeight } from '../cirsoc102/low-rise';
import type { LowRiseBuilding, LowRiseWindResult } from '../families/low-rise-wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { msg } from '../message';
import { categoryOf, windInputOf } from './inputs';
import { MIN_ROOF_KNM2, MIN_WALL_KNM2, REF, basicSpeed, designPressure, pressureMessage, speedMessage, velocityPressure, wallCp, windInputRefusal, windSite } from './nch432-wind';

export function clLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = windInputOf({ codeInputs });
  const refusal = windInputRefusal(wi);
  if (refusal) return { blocked: [refusal] };
  const speed = basicSpeed(wi)!;
  const w = windSite(wi, categoryOf({ codeInputs }), speed);
  const h = referenceHeight(b);
  const q = (z: number) => velocityPressure(Math.max(z, 0), w) / 1000;
  const { cases, cuts } = directionalCases(b, { h, q, leeward: wallCp(b.alongM / Math.max(b.acrossM, 1e-9)).leeward, pressure: designPressure });
  return {
    cases, cuts, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 }, q: q(h), heightM: h,
    derivation: [speedMessage(speed), pressureMessage(w, h, internalPressureCoefficient(b.enclosure))],
    assumptions: [msg('ai.site.windOneCase')], notCovered: [],
    refs: [REF.speed, REF.importance, REF.qz, REF.kz, REF.kd, REF.g, REF.gcpi, REF.cp, REF.p, REF.min],
  };
}
