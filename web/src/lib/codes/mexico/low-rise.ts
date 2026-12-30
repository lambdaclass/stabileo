import { lerp, type LowRiseBuilding, type LowRiseWindResult, type RoofPlace } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { MX_ADAPTER, WIND_DEFAULTS, groupOf, type NtcWindInput } from './inputs';
import { RETURN_PERIOD, coloniaVr } from './ntc-colonias';
import { CP_LEEWARD, CP_WINDWARD, TOPOGRAPHY, basePressure } from './ntc-wind';
import { countryLowRise } from './country-wind';
import { NTC_VIENTO } from './refs';

/** Tabla 5.2.1.1.1, closed buildings: walls and roofs parallel to the wind, and the leeward slope. */
const PARALLEL = -0.8, LEEWARD_ROOF = -0.7;
/** §4.2.1 with openings of up to 30 %, and Tabla 5.3.1.1 above it: the worst inward and outward. */
const INTERNAL = { enclosed: { positive: 0.25, negative: -0.25 }, partiallyEnclosed: { positive: 0.75, negative: -0.6 } } as const;

/** −1,0 up to 20°; 0,05 θ − 2,0 between −1,0 and 0,5 up to 50°; 0,8 on a surface close to vertical. */
export function windwardRoofCp(slopeDeg: number): number {
  if (slopeDeg <= 20) return -1;
  if (slopeDeg <= 50) return Math.min(0.5, Math.max(-1, 0.05 * slopeDeg - 2));
  return lerp(Math.min(slopeDeg, 90), 50, 90, 0.5, CP_WINDWARD);
}

export function ntcLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[MX_ADAPTER.wind] ?? {}) as NtcWindInput;
  if (wi.place === 'country') return countryLowRise(b, wi);
  const group = groupOf({ codeInputs });
  const vr = (wi.colonia ? coloniaVr(wi.colonia, group) : undefined) ?? wi.vr;
  if (!(vr! > 0)) return { blocked: [msg('loads.ntc.wind.blocked.vr')] };
  const roughness = wi.roughness ?? WIND_DEFAULTS.roughness, topography = wi.topography ?? WIND_DEFAULTS.topography;
  const q = (z: number) => basePressure(vr!, roughness, topography, Math.max(z, 0));
  const top = q(b.ridgeM), inside = INTERNAL[b.enclosure];
  const windwardRoof = windwardRoofCp(b.slopeDeg);
  const make = (nameKey: string, ci: number) => ({
    nameKey, nameParams: { cpi: `${ci > 0 ? '+' : '−'}${Math.abs(ci)}` },
    windward: (z: number) => CP_WINDWARD * q(z) - ci * top, leeward: () => (CP_LEEWARD - ci) * top, side: () => (PARALLEL - ci) * top,
    roof: (p: RoofPlace) => top * ((p.slope === 'windward' ? windwardRoof : p.slope === 'leeward' ? LEEWARD_ROOF : PARALLEL) - ci),
  });
  return {
    cases: [make('autoLoad.windRoofUplift', inside.positive), make('autoLoad.windRoofDown', inside.negative)],
    cuts: {}, q: top, heightM: b.ridgeM,
    derivation: [
      msg('loads.ntc.wind.derivation.speed', { vr: round(vr!, 1), period: RETURN_PERIOD[group], roughness, topography, ft: TOPOGRAPHY[topography] }),
      msg('loads.ntc.wind.derivation.top', { h: round(b.ridgeM, 2), q: round(top, 3) }),
    ],
    assumptions: [...(wi.roughness ? [] : [msg('loads.ntc.wind.assumption.roughness', { roughness })]), ...(wi.topography ? [] : [msg('loads.ntc.wind.assumption.topography')])],
    notCovered: [],
    refs: [NTC_VIENTO('3.1', 'velocidad de diseño'), NTC_VIENTO('5.1', 'presión de diseño'), NTC_VIENTO('Tabla 5.2.1.1.1', 'coeficientes de presión'), NTC_VIENTO('Tabla 5.3.1.1', 'presión interior')],
  };
}
