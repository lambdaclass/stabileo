import { slopeBeyond, tableAt, type LowRiseBuilding, type LowRiseCuts, type LowRiseWindCase, type LowRiseWindResult, type RoofPlace } from '../families/low-rise-wind';
import type { EngineMessage } from '../message';
import { msg, round } from '../message';
import { WIND_ADAPTER, type EcWindInput, type UkWindInput } from './inputs';
import { EN1991_1_4, UK_NA_1991_1_4, type EcFamily } from './refs';
import { RHO, TERRAIN, altitudeFactor, basicVelocity, peakPressure, terrainFactor, wallCoefficients, type PeakSite } from './wind';

type Row = readonly [number, ...number[]];
/** Table 7.4a, cpe,10 by slope: F, G, H, I, J, the suctions. */
const DUO_UP: readonly Row[] = [[5, -1.7, -1.2, -0.6, -0.6, -0.6], [15, -0.9, -0.8, -0.3, -0.4, -1.0], [30, -0.5, -0.5, -0.2, -0.4, -0.5], [45, 0, 0, 0, -0.2, -0.3]];
/** Table 7.4a, the other value of each cell. */
const DUO_DOWN: readonly Row[] = [[5, 0, 0, 0, -0.6, 0.2], [15, 0.2, 0.2, 0.2, 0, 0], [30, 0.7, 0.7, 0.4, 0, 0], [45, 0.7, 0.7, 0.6, 0, 0]];
/** Table 7.4b: F, G, H, I. */
const DUO_ALONG: readonly Row[] = [[5, -1.6, -1.3, -0.7, -0.6], [15, -1.3, -1.3, -0.6, -0.5], [30, -1.1, -1.4, -0.8, -0.5], [45, -1.1, -1.4, -0.9, -0.5]];
/** Table 7.3a, wind on the low eave: F, G, H. */
const MONO_UP: readonly Row[] = [[5, -1.7, -1.2, -0.6], [15, -0.9, -0.8, -0.3], [30, -0.5, -0.5, -0.2], [45, 0, 0, 0]];
const MONO_DOWN: readonly Row[] = [[5, 0, 0, 0], [15, 0.2, 0.2, 0.2], [30, 0.7, 0.7, 0.4], [45, 0.7, 0.7, 0.6]];
/** Table 7.3a, wind on the high eave: F, G, H. */
const MONO_HIGH: readonly Row[] = [[5, -2.3, -1.3, -0.8], [15, -2.5, -1.3, -0.9], [30, -1.1, -0.8, -0.8], [45, -0.6, -0.5, -0.7]];
/** Table 7.3b: the larger of Fup and Flow, G, H, I. */
const MONO_ALONG: readonly Row[] = [[5, -2.1, -1.8, -0.6, -0.5], [15, -2.4, -1.9, -0.8, -0.7], [30, -2.1, -1.5, -1.0, -0.8], [45, -1.5, -1.4, -1.0, -0.9]];
/** Table 7.2, sharp eaves: F, G, H, I. */
const FLAT_UP = [-1.8, -1.2, -0.7, -0.2] as const, FLAT_DOWN = [-1.8, -1.2, -0.7, 0.2] as const;
/** Table 7.1: the walls parallel to the wind. */
const SIDE = { A: -1.2, B: -0.8, C: -0.5 } as const;
type LowRiseWindResultOk = Exclude<LowRiseWindResult, { blocked: EngineMessage[] }>;
const FLAT_BELOW = 5;
const STEEPEST = 45;
/** 7.2.9(6): an enclosed building whose openings are not known. */
const CPI = { positive: 0.2, negative: -0.3 } as const;
/** 7.2.9(5) with openings three times the rest: 0,90 of the external value at the opening. */
const DOMINANT = 0.9;

type Reach = 'up' | 'down';

/** Leeward I: 7.4a prints one suction at 5° and a second value, 0, from 15°. */
const leewardDown = (slope: number): number => (slope > FLAT_BELOW + 1e-6 ? 0 : -0.6);

function roofCoefficient(b: LowRiseBuilding, e: number): (p: RoofPlace, windward: Reach, leeward: Reach) => number {
  const flat = b.slopeDeg < FLAT_BELOW - 1e-6;
  const corner = (p: RoofPlace) => p.fromSide < e / 4;
  const strips = (fromEdge: number, v: readonly number[], p: RoofPlace) => (fromEdge < e / 10 ? (corner(p) ? v[0]! : v[1]!) : fromEdge < e / 2 ? v[2]! : v[3]!);
  if (b.wind === 'along') {
    const v = flat ? null : tableAt(b.roof === 'mono' ? MONO_ALONG : DUO_ALONG, b.slopeDeg);
    return (p, windward) => strips(p.fromEdge, v ?? (windward === 'up' ? FLAT_UP : FLAT_DOWN), p);
  }
  const up = tableAt(b.roof === 'mono' ? (b.ontoHighWall ? MONO_HIGH : MONO_UP) : DUO_UP, b.slopeDeg);
  const down = b.roof === 'mono' ? (b.ontoHighWall ? up : tableAt(MONO_DOWN, b.slopeDeg)) : tableAt(DUO_DOWN, b.slopeDeg);
  return (p, windward, leeward) => {
    if (flat || p.slope === 'along') return strips(p.fromEdge, windward === 'up' ? FLAT_UP : FLAT_DOWN, p);
    if (p.slope === 'leeward' && b.roof === 'duo') {
      const ridge = p.behindRidge < e / 10;
      return leeward === 'up' ? up[ridge ? 4 : 3]! : ridge ? down[4]! : leewardDown(b.slopeDeg);
    }
    const v = windward === 'up' ? up : down;
    return p.fromSpanEdge < e / 10 ? (corner(p) ? v[0]! : v[1]!) : v[2]!;
  };
}

/** The cases of a rectangular building with a pitched roof by the zones of Tables 7.1 to 7.4: q outside and qi inside, kPa, at the ridge. */
export function zonePressures(b: LowRiseBuilding, { q, qi, cpi }: { q: number; qi: number; cpi: { positive: number; negative: number } }): Pick<LowRiseWindResultOk, 'cases' | 'cuts'> {
  const h = b.ridgeM, e = Math.min(b.acrossM, 2 * h);
  const wall = wallCoefficients(h / Math.max(b.alongM, 1e-9));
  const cpe = roofCoefficient(b, e);
  const flat = b.slopeDeg < FLAT_BELOW - 1e-6;
  const side = (x: number) => (x < e / 5 ? SIDE.A : x < e ? SIDE.B : SIDE.C);
  const text = (v: number) => `${v > 0 ? '+' : '−'}${round(Math.abs(v), 2)}`;
  const make = (nameKey: string, windward: Reach, leeward: Reach, inside: number): LowRiseWindCase => ({
    nameKey, nameParams: { cpi: text(inside) },
    windward: () => q * wall.D - qi * inside, leeward: () => q * wall.E - qi * inside, side: (x) => q * side(x) - qi * inside,
    roof: (p) => q * cpe(p, windward, leeward) - qi * inside,
  });
  const cases = [
    make('autoLoad.windRoofUplift', 'up', 'up', cpi.positive),
    make('autoLoad.windRoofDown', 'down', 'down', cpi.negative),
    ...(b.wind === 'across' && b.roof === 'duo' && !flat ? [
      make('autoLoad.windRoofWindwardDown', 'down', 'up', cpi.negative),
      make('autoLoad.windRoofLeewardDown', 'up', 'down', cpi.positive),
    ] : []),
  ];
  const cuts: LowRiseCuts = { side: [e / 5, e], fromEdge: [e / 10, e / 2], fromSpanEdge: [e / 10], behindRidge: [e / 10], fromSide: [e / 4] };
  return { cases, cuts };
}

function siteOf(family: EcFamily, codeInputs: Readonly<Record<string, unknown>>): { site: PeakSite; vb0: number; ci: EcWindInput & UkWindInput } | { blocked: EngineMessage[] } {
  const ci = (codeInputs[WIND_ADAPTER[family]] ?? {}) as EcWindInput & UkWindInput;
  const basic = basicVelocity(family, ci);
  if (!basic) return { blocked: [msg(family === 'uk' ? 'loads.ec.blocked.ukWindSpeed' : 'loads.ec.blocked.windSpeed')] };
  if (!ci.terrain || !TERRAIN[ci.terrain]) return { blocked: [msg('loads.ec.blocked.terrain')] };
  return { site: { vb: basic.vb, terrain: ci.terrain, c0: ci.c0 ?? 1, rho: RHO[family] }, vb0: basic.vb0, ci };
}

export { STEEPEST as STEEPEST_ZONED_ROOF, FLAT_BELOW as FLAT_ROOF_BELOW };

export function ecLowRise(family: EcFamily, b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const s = siteOf(family, codeInputs);
  if ('blocked' in s) return s;
  if (slopeBeyond(b.slopeDeg, STEEPEST)) return { blocked: [msg('ai.site.windSlope', { slope: round(b.slopeDeg, 1), limit: STEEPEST })] };
  const { site, vb0, ci } = s;
  const h = b.ridgeM, flat = b.slopeDeg < FLAT_BELOW - 1e-6;
  const q = (ci.cscd ?? 1) * peakPressure(h, site), qi = peakPressure(h, site);
  const { cases, cuts } = zonePressures(b, { q, qi, cpi: b.enclosure === 'enclosed' ? CPI : { positive: DOMINANT * 0.8, negative: DOMINANT * SIDE.B } });
  return {
    cases, cuts, q, heightM: h,
    derivation: [
      ...(family === 'uk' ? [msg('loads.ec.wind.ukBasic', { vmap: round(ci.vbMap!, 2), alt: round(ci.altitude!, 0), calt: round(altitudeFactor(ci.altitude!), 3), vb0: round(vb0, 2) })] : []),
      msg('loads.ec.wind.basic', {
        vb0: round(vb0, 2), cdir: ci.cdir ?? 1, cseason: ci.cseason ?? 1, vb: round(site.vb, 2), cat: site.terrain,
        kr: round(terrainFactor(site.terrain), 4), c0: site.c0, rho: site.rho, h: round(h, 2), qp: round(qi, 3), cscd: ci.cscd ?? 1,
      }),
    ],
    assumptions: [msg('ai.site.windZones'), ...(family === 'uk' ? [msg('loads.ec.wind.ukRecommendedProfile'), msg('ai.site.windUkRoof')] : [])],
    notCovered: [msg('ai.site.windFriction')],
    refs: [
      EN1991_1_4('4.5', 'peak velocity pressure'), EN1991_1_4('Table 7.1', 'cpe walls'),
      flat ? EN1991_1_4('Table 7.2', 'cpe flat roofs') : b.roof === 'mono' ? EN1991_1_4('Tables 7.3a, 7.3b', 'cpe monopitch roofs') : EN1991_1_4('Tables 7.4a, 7.4b', 'cpe duopitch roofs'),
      EN1991_1_4('7.2.9', 'internal pressure'), ...(family === 'uk' ? [UK_NA_1991_1_4('NA.2.4', 'vb,0 = vb,map calt')] : []),
    ],
  };
}
