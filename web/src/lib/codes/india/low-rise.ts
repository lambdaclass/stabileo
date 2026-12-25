import { slopeBeyond, tableAt, type LowRiseBuilding, type LowRiseCuts, type LowRiseWindResult, type RoofPlace } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { IN_ADAPTER, WIND_DEFAULTS, type IsWindInput } from './inputs';
import { K4, SLENDER, cityOf, cpe, k1, kd, pd, pz, type Face, type WindFactors } from './is-wind';
import { IS_875_3 } from './refs';

type Row = readonly [number, ...number[]];
/** Table 6 by h/w: the windward slope, the leeward one, and along the ridge the first half and the second. */
const DUO: ReadonlyArray<{ hw: number; rows: readonly Row[] }> = [
  { hw: 0.5, rows: [[0, -0.8, -0.4, -0.8, -0.4], [5, -0.9, -0.4, -0.8, -0.4], [10, -1.2, -0.4, -0.8, -0.6], [20, -0.4, -0.4, -0.7, -0.6], [30, 0, -0.4, -0.7, -0.6], [45, 0.3, -0.5, -0.7, -0.6], [60, 0.7, -0.6, -0.7, -0.6]] },
  { hw: 1.5, rows: [[0, -0.8, -0.6, -1.0, -0.6], [5, -0.9, -0.6, -0.9, -0.6], [10, -1.1, -0.6, -0.8, -0.6], [20, -0.7, -0.5, -0.8, -0.6], [30, -0.2, -0.5, -0.8, -0.8], [45, 0.2, -0.5, -0.8, -0.8], [60, 0.6, -0.5, -0.8, -0.8]] },
  { hw: 6, rows: [[0, -0.7, -0.6, -0.9, -0.7], [5, -0.7, -0.6, -0.8, -0.8], [10, -0.7, -0.6, -0.8, -0.8], [20, -0.8, -0.6, -0.8, -0.8], [30, -1.0, -0.5, -0.8, -0.7], [40, -0.2, -0.5, -0.8, -0.7], [50, 0.2, -0.5, -0.8, -0.7], [60, 0.5, -0.5, -0.8, -0.7]] },
];
/** Table 7, h/w below 2: wind on the high eave (its half, the other), on the low eave (its half, the other), and along (first w/2, next). */
const MONO: readonly Row[] = [
  [5, -1.0, -0.5, -1.0, -0.5, -1.0, -0.5], [10, -1.0, -0.5, -1.0, -0.4, -1.0, -0.5], [15, -0.9, -0.5, -1.0, -0.3, -1.0, -0.5],
  [20, -0.8, -0.5, -1.0, -0.2, -0.9, -0.5], [25, -0.7, -0.5, -0.9, -0.1, -0.8, -0.5], [30, -0.5, -0.5, -0.6, 0, -0.8, -0.5],
];
/** Table 5, the walls parallel to the wind: by h/w and l/w, with the wind on the long face or on the short one. */
const SIDE = [
  { hw: 0.5, squat: { long: -0.5, short: -0.5 }, long: { long: -0.6, short: -0.5 } },
  { hw: 1.5, squat: { long: -0.6, short: -0.6 }, long: { long: -0.7, short: -0.5 } },
  { hw: 6, squat: { long: -0.8, short: -0.8 }, long: { long: -0.7, short: -0.5 } },
] as const;
/** 7.3.2: openings of up to 5 % of the walls, and of more than 20 %. */
const INTERNAL = { enclosed: 0.2, partiallyEnclosed: 0.7 } as const;
const DUO_LIMIT = 60, MONO_LIMIT = 30, MONO_MAX_HW = 2;
const LONGEST = 3.999;

function roofOf(h: number, b: LowRiseBuilding): { at: (p: RoofPlace) => number; cuts: LowRiseCuts } {
  const w = Math.min(b.alongM, b.acrossM);
  if (b.roof === 'mono') {
    const v = tableAt(MONO, b.slopeDeg);
    const cut = b.wind === 'across' ? b.alongM / 2 : w / 2;
    const [near, far] = b.wind === 'along' ? [v[4]!, v[5]!] : b.ontoHighWall ? [v[0]!, v[1]!] : [v[2]!, v[3]!];
    return { at: (p) => (p.fromEdge < cut ? near : far), cuts: { fromEdge: [cut] } };
  }
  const v = tableAt((DUO.find((r) => h / Math.max(w, 1e-9) <= r.hw + 1e-9) ?? DUO.at(-1)!).rows, b.slopeDeg);
  if (b.wind === 'across') return { at: (p) => (p.slope === 'leeward' ? v[1]! : v[0]!), cuts: {} };
  return { at: (p) => (p.fromEdge < b.alongM / 2 ? v[2]! : v[3]!), cuts: { fromEdge: [b.alongM / 2] } };
}

export function isLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[IN_ADAPTER.wind] ?? {}) as IsWindInput;
  if (wi.city !== undefined && cityOf(wi.city) === undefined) return { blocked: [msg('loads.is.wind.blocked.city', { city: wi.city })] };
  const vb = cityOf(wi.city) ?? wi.zone;
  if (vb === undefined) return { blocked: [msg('loads.is.wind.blocked.speed')] };
  const limit = b.roof === 'mono' ? MONO_LIMIT : DUO_LIMIT;
  if (slopeBeyond(b.slopeDeg, limit)) return { blocked: [msg('ai.site.windSlope', { slope: round(b.slopeDeg, 1), limit })] };
  const h = b.eaveM, l = Math.max(b.alongM, b.acrossM), w = Math.max(Math.min(b.alongM, b.acrossM), 1e-9);
  if (b.ridgeM / w > SLENDER) return { blocked: [msg('loads.is.wind.blocked.slender', { h: round(b.ridgeM, 2), d: round(w, 2), ratio: round(b.ridgeM / w, 2) })] };
  if (b.roof === 'mono' && h / w >= MONO_MAX_HW) return { blocked: [msg('ai.site.windMonoTall', { ratio: round(h / w, 2), limit: MONO_MAX_HW })] };
  const cls = wi.structureClass ?? WIND_DEFAULTS.structureClass, terrain = wi.terrain ?? WIND_DEFAULTS.terrain, cyclonic = wi.cyclonic ?? WIND_DEFAULTS.cyclonic;
  const f: WindFactors = { vb, k1: k1(cls, vb), terrain, k3: wi.k3 ?? WIND_DEFAULTS.k3, k4: K4[cyclonic], kd: kd(cyclonic), ka: 1, kc: 1 };
  const q = (z: number) => pd(f, Math.max(z, 0));
  const face: Face = b.acrossM >= b.alongM ? 'long' : 'short';
  const wall = cpe(h / w, Math.min(l / w, LONGEST), face)!;
  const row = SIDE.find((r) => h / w <= r.hw + 1e-9) ?? SIDE.at(-1)!;
  const sideCp = (l / w <= 1.5 ? row.squat : row.long)[face];
  const top = q(b.ridgeM), roof = roofOf(h, b), inside = INTERNAL[b.enclosure];
  const make = (nameKey: string, ci: number) => ({
    nameKey, nameParams: { cpi: `${ci > 0 ? '+' : '−'}${Math.abs(ci)}` },
    windward: (z: number) => wall.windward * q(z) - ci * top, leeward: () => (wall.leeward - ci) * top, side: () => (sideCp - ci) * top,
    roof: (p: RoofPlace) => (roof.at(p) - ci) * top,
  });
  return {
    cases: [make('autoLoad.windRoofUplift', inside), make('autoLoad.windRoofDown', -inside)],
    cuts: roof.cuts, q: top, heightM: b.ridgeM,
    derivation: [
      wi.city !== undefined ? msg('loads.is.wind.derivation.city', { city: wi.city, vb }) : msg('loads.is.wind.derivation.zone', { vb }),
      msg('loads.is.wind.derivation.factors', {
        k1: f.k1, cls: msg(`loads.is.wind.class.${cls}`), terrain, k3: f.k3, k4: f.k4, kd: f.kd, ka: f.ka, kc: f.kc,
        pz: round(pz(f, b.ridgeM), 3), pd: round(top, 3), h: round(b.ridgeM, 2),
      }),
    ],
    assumptions: [...(wi.terrain === undefined ? [msg('loads.is.wind.assumption.terrain', { terrain })] : []), msg('loads.is.wind.assumption.ka'), ...(l / w >= 4 ? [msg('ai.site.windOutsideWalls')] : [])],
    notCovered: [],
    refs: [
      IS_875_3('Table 1', 'risk coefficient k1'), IS_875_3('Table 2', 'terrain and height factor k2'), IS_875_3('7.2', 'design wind pressure'), IS_875_3('Table 5', 'Cpe of walls'),
      IS_875_3(b.roof === 'mono' ? 'Table 7' : 'Table 6', 'Cpe of pitched roofs'), IS_875_3('7.3.2', 'internal pressure coefficients'),
    ],
  };
}
