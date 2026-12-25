import type { LowRiseBuilding, LowRiseWindResult, RoofPlace } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { windInputOf } from './inputs';
import { TS498 } from './refs';
import { velocityPressure } from './ts498-wind';

/** Çizelge 6: walls facing the wind and away from it; a slope facing the wind, 1,2 sin α − 0,4. */
const WINDWARD = 0.8, LEEWARD = -0.4;
export const windwardSlope = (slopeDeg: number): number => 1.2 * Math.sin((slopeDeg * Math.PI) / 180) - 0.4;

export function ts498LowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const exposed = windInputOf(codeInputs).exposedSlope;
  const q = (z: number) => velocityPressure(Math.max(z, 0), exposed);
  const top = q(b.ridgeM);
  const cp = (p: RoofPlace) => (p.slope === 'windward' ? windwardSlope(b.slopeDeg) : LEEWARD);
  return {
    cases: [{
      nameKey: 'loads.tr.wind.case', windward: (z) => WINDWARD * q(z), leeward: (z) => LEEWARD * q(z), side: () => LEEWARD * top, roof: (p) => top * cp(p),
    }],
    cuts: {}, q: top, heightM: b.ridgeM,
    derivation: [msg('ai.site.windTurkey', { q: round(top, 2), h: round(b.ridgeM, 2), windward: round(windwardSlope(b.slopeDeg), 2), leeward: LEEWARD })],
    assumptions: [msg('ai.site.windParallelByAnalogy', { c: LEEWARD })], notCovered: [msg('ai.site.windNoInternal')],
    refs: [TS498('11.2', 'rüzgar yükü hesap değeri'), TS498('Çizelge 5', 'yüksekliğe bağlı rüzgar hızı ve emme'), TS498('Çizelge 6', 'emme katsayıları')],
  };
}
