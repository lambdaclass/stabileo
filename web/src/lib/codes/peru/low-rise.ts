import { slopeBeyond, type LowRiseBuilding, type LowRiseWindResult, type RoofPlace } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { C_LEEWARD, C_WINDWARD, GUST_TYPE2, MIN_SPEED_KMH, designSpeed, pressure } from './e020-wind';
import { PE_ADAPTER, WIND_DEFAULTS, type PeWindInput } from './inputs';
import { E020 } from './refs';

/** Table 4: the two windward values of a slope of up to 15° and from there to 60°, the leeward one, and surfaces parallel to the wind. */
const WINDWARD_ROOF = { shallow: [-0.7, 0.3], steep: [-0.3, 0.7] } as const;
const LEEWARD_ROOF = -0.6, PARALLEL = -0.7;
const SHALLOW = 15, STEEPEST = 60;
/** Table 5: uniform openings, and main openings on the windward or on another side. */
const INTERNAL = { enclosed: { positive: 0.3, negative: -0.3 }, partiallyEnclosed: { positive: 0.8, negative: -0.6 } } as const;

export function peLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[PE_ADAPTER.wind] ?? {}) as PeWindInput;
  if (wi.speedKmh === undefined) return { blocked: [msg('loads.pe.wind.blocked.speed', { min: MIN_SPEED_KMH })] };
  if (!(wi.speedKmh > 0)) return { blocked: [msg('loads.pe.wind.blocked.positive')] };
  if (slopeBeyond(b.slopeDeg, STEEPEST)) return { blocked: [msg('ai.site.windSlope', { slope: round(b.slopeDeg, 1), limit: STEEPEST })] };
  const v = Math.max(wi.speedKmh, MIN_SPEED_KMH);
  const factor = (wi.type ?? WIND_DEFAULTS.type) === 2 ? GUST_TYPE2 : 1;
  const q = (z: number) => factor * pressure(1, designSpeed(v, Math.max(z, 0)));
  const top = q(b.ridgeM), inside = INTERNAL[b.enclosure];
  const values = slopeBeyond(b.slopeDeg, SHALLOW) ? WINDWARD_ROOF.steep : WINDWARD_ROOF.shallow;
  const make = (nameKey: string, windwardRoof: number, ci: number) => ({
    nameKey, nameParams: { cpi: `${ci > 0 ? '+' : '−'}${Math.abs(ci)}` },
    windward: (z: number) => C_WINDWARD * q(z) - ci * top, leeward: () => (C_LEEWARD - ci) * top, side: () => (PARALLEL - ci) * top,
    roof: (p: RoofPlace) => top * ((p.slope === 'windward' ? windwardRoof : p.slope === 'leeward' ? LEEWARD_ROOF : PARALLEL) - ci),
  });
  return {
    cases: [make('autoLoad.windRoofUplift', values[0], inside.positive), make('autoLoad.windRoofDown', values[1], inside.negative)],
    cuts: {}, q: top, heightM: b.ridgeM,
    derivation: [
      msg(wi.speedKmh < MIN_SPEED_KMH ? 'loads.pe.wind.derivation.raised' : 'loads.pe.wind.derivation.speed', { v: round(wi.speedKmh, 1), min: MIN_SPEED_KMH }),
      msg('ai.site.windTop', { q: round(top, 3), h: round(b.ridgeM, 2) }),
      ...(factor > 1 ? [msg('loads.pe.wind.derivation.type2', { f: GUST_TYPE2 })] : []),
    ],
    assumptions: wi.type === undefined ? [msg('loads.pe.wind.assumption.type')] : [], notCovered: [],
    refs: [E020('12.3', 'velocidad de diseño'), E020('12.4', 'carga exterior de viento'), E020('Tabla 4', 'factores de forma'), E020('Tabla 5', 'carga interior de viento')],
  };
}
