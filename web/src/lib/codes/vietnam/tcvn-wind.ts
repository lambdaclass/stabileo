import { fromCode, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { facadeWindCases, wallCoefficients, windFacades } from '../eurocode/wind';
import { FLAT_ROOF_BELOW, STEEPEST_ZONED_ROOF, zonePressures } from '../eurocode/low-rise';
import { slopeBeyond, type LowRiseBuilding, type LowRiseWindResult } from '../families/low-rise-wind';
import { G_Q, backgroundResponse, resonantResponse } from '../cirsoc102/gust';
import { invalidField } from '../families/code-input-guard';
import { VN_ADAPTER, VN_ENCLOSURES, VN_TERRAINS, WIND_DEFAULTS, WIND_STRUCTURES, codeInput, type VnTerrain, type VnWindInput, type WindStructure } from './inputs';
import { windPlaceOf } from './places';
import { QCVN02, TCVN2737 } from './refs';

/** 10.2.2: from the 20-year pressure to the 10-year one. */
export const RETURN_FACTOR = 0.852;
export const G_RIGID = 0.85;
/** 10.2.7.2: the longest period of a building taken as rigid. */
export const RIGID_PERIOD_S = 1;
/** Tables 8 and 10. */
export const TERRAIN: Readonly<Record<VnTerrain, { zg: number; zmin: number; alpha: number; most: number; cr: number; l: number; eps: number; bBar: number; aBar: number }>> = {
  A: { zg: 213.36, zmin: 2.13, alpha: 11.5, most: 1.99, cr: 0.15, l: 198.12, eps: 1 / 8, bBar: 0.8, aBar: 1 / 9 },
  B: { zg: 274.32, zmin: 4.57, alpha: 9.5, most: 1.97, cr: 0.2, l: 152.4, eps: 1 / 5, bBar: 0.65, aBar: 1 / 6.5 },
  C: { zg: 365.76, zmin: 9.14, alpha: 7, most: 1.98, cr: 0.3, l: 97.54, eps: 1 / 3, bBar: 0.45, aBar: 1 / 4 },
};
/** The damping of 10.2.7.3, and Ct of TCVN 9386-1 4.3.3.2.2(3) for a first estimate of T1. */
export const STRUCTURE: Readonly<Record<WindStructure, { beta: number; ct: number }>> = {
  concreteFrame: { beta: 0.02, ct: 0.075 }, concreteWalls: { beta: 0.02, ct: 0.05 }, steelFrame: { beta: 0.01, ct: 0.085 }, compositeFrame: { beta: 0.015, ct: 0.085 },
};
/** F.12.2: with one wall at least 30 % open. */
const OPEN = { positive: 0.8, negative: -0.5 } as const;
const CLOSED = { positive: 0.2, negative: -0.2 } as const;

/** Eq. (13). */
export function kz(zM: number, terrain: VnTerrain): number {
  const t = TERRAIN[terrain];
  return Math.min(t.most, 2.01 * (Math.min(Math.max(zM, t.zmin), t.zg) / t.zg) ** (2 / t.alpha));
}

export interface GustBuilding { h: number; b: number; d: number; n1: number; beta: number; terrain: VnTerrain; v3s50: number }
/** 10.2.7.3: the gust factor of a flexible building; b across the wind and d along it. */
export function flexibleGust({ h, b, d, n1, beta, terrain, v3s50 }: GustBuilding): number {
  const t = TERRAIN[terrain], zs = Math.max(0.6 * h, t.zmin);
  const intensity = t.cr * (10 / zs) ** (1 / 6);
  const length = t.l * (zs / 10) ** t.eps;
  const background = backgroundResponse(b, h, length);
  const { r, gR } = resonantResponse({ n1, beta, B: b, L: d, h, vBar: t.bBar * (zs / 10) ** t.aBar * v3s50, lz: length })!;
  return (0.925 * (1 + 1.7 * intensity * Math.hypot(G_Q * background, gR * r))) / (1 + 1.7 * G_Q * intensity);
}

export interface VnWindSite { w0: number; w310: number; v3s50?: number; terrain: VnTerrain; structure: WindStructure }
export const basicPressure = (wi: VnWindInput): number | undefined => (wi.windPlace !== undefined ? windPlaceOf(wi.windPlace)?.w0 : wi.w0 !== undefined && wi.w0 > 0 ? wi.w0 : undefined);
export const gustSpeed = (wi: VnWindInput): number | undefined => (wi.windPlace !== undefined ? windPlaceOf(wi.windPlace)?.v3s50 : wi.v3s50 !== undefined && wi.v3s50 > 0 ? wi.v3s50 : undefined);

export function windInputRefusal(wi: VnWindInput): EngineMessage | undefined {
  const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const bad = invalidField(wi, {
    windPlace: (v) => typeof v === 'string' && windPlaceOf(v) !== undefined, vnTerrain: VN_TERRAINS, enclosure: VN_ENCLOSURES, windStructure: WIND_STRUCTURES,
    w0: positive, v3s50: positive, windT1x: positive, windT1y: positive,
  });
  return bad ?? (basicPressure(wi) === undefined ? msg('loads.vn.wind.blocked.pressure') : undefined);
}

export function windSite(wi: VnWindInput): VnWindSite {
  const w0 = basicPressure(wi)!, v3s50 = gustSpeed(wi);
  return { w0, w310: RETURN_FACTOR * w0, ...(v3s50 !== undefined ? { v3s50 } : {}), terrain: wi.vnTerrain ?? WIND_DEFAULTS.vnTerrain, structure: wi.windStructure ?? WIND_DEFAULTS.windStructure };
}

type Gust = { g: number; period?: number } | { refusal: EngineMessage };
/** Gf of a direction: 0.85 up to a period of 1 s, stated or estimated from the height, and 10.2.7.3 beyond it. */
export function gustOf(site: VnWindSite, dir: string, size: { h: number; b: number; d: number }, period: number | undefined): Gust {
  const s = STRUCTURE[site.structure];
  if (period === undefined) {
    const estimate = s.ct * size.h ** 0.75;
    return estimate <= RIGID_PERIOD_S ? { g: G_RIGID } : { refusal: msg('loads.vn.wind.blocked.period', { dir, h: round(size.h, 1), t: round(estimate, 2) }) };
  }
  if (period <= RIGID_PERIOD_S) return { g: G_RIGID, period };
  if (site.v3s50 === undefined) return { refusal: msg('loads.vn.wind.blocked.gustSpeed') };
  return { g: flexibleGust({ ...size, n1: 1 / period, beta: s.beta, terrain: site.terrain, v3s50: site.v3s50 }), period };
}

const REF = {
  zones: QCVN02('Bảng 5.1', 'phân vùng gió theo địa danh hành chính'), formula: TCVN2737('10.2.2', 'giá trị tiêu chuẩn của tải trọng gió'),
  height: TCVN2737('10.2.4', 'độ cao tương đương'), k: TCVN2737('10.2.5', 'hệ số k(ze)'), gust: TCVN2737('10.2.7', 'hệ số hiệu ứng giật'),
  walls: TCVN2737('Bảng F.4', 'hệ số khí động, tường đứng'), flat: TCVN2737('Bảng F.2', 'hệ số khí động, mái bằng'),
  mono: TCVN2737('Bảng F.3a và F.3b', 'hệ số khí động, mái dốc một phía'), duo: TCVN2737('Bảng F.5a và F.5b', 'hệ số khí động, mái dốc hai phía'),
  inside: TCVN2737('F.12', 'áp lực trong'),
};

function siteMessage(wi: VnWindInput, site: VnWindSite, h: number): EngineMessage[] {
  const place = windPlaceOf(wi.windPlace);
  return [
    place ? msg('loads.vn.wind.derivation.place', { place: place.place, province: place.province, zone: place.zone, w0: site.w0, v: place.v3s50 })
      : msg('loads.vn.wind.derivation.pressure', { w0: site.w0 }),
    msg('loads.vn.wind.derivation.site', { w: round(site.w310, 3), terrain: site.terrain, h: round(h, 2), k: round(kz(h, site.terrain), 3) }),
  ];
}
const gustMessage = (dir: string, g: number, period: number | undefined): EngineMessage =>
  period === undefined ? msg('loads.vn.wind.derivation.gustAssumed', { dir, g }) : msg('loads.vn.wind.derivation.gust', { dir, g: round(g, 3), t: round(period, 2) });

export function planVnWind(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const wi = codeInput<VnWindInput>(input, VN_ADAPTER.wind);
  const none = { windQh: undefined };
  const refusal = windInputRefusal(wi);
  if (refusal) { sink.blockedKeys.push(refusal); return none; }
  const facades = windFacades(input, levels, wi.directions);
  if (!facades) { sink.unsupportedKeys.push(msg('loads.ec.wind.nothing')); return none; }
  const { h, bx, by, dirs } = facades, site = windSite(wi);
  const gusts = {
    x: gustOf(site, 'X', { h, b: by, d: bx }, wi.windT1x),
    y: gustOf(site, 'Y', { h, b: bx, d: by }, wi.windT1y),
  };
  const refused = (['x', 'y'] as const).flatMap((k) => { const g = gusts[k]; return dirs[k] && 'refusal' in g ? [g.refusal] : []; });
  if (refused.length) { sink.blockedKeys.push(...new Map(refused.map((m) => [JSON.stringify(m), m])).values()); return none; }
  const { terrain, w310 } = site;
  sink.refs.push(...(wi.windPlace ? [REF.zones] : []), REF.formula, REF.height, REF.k, REF.gust, REF.walls);
  sink.derivation.push(...siteMessage(wi, site, h));
  facadeWindCases(input, facades, (axis, d, b) => {
    const hd = h / d, c = wallCoefficients(hd), gust = gusts[axis] as Extract<Gust, { g: number }>;
    sink.derivation.push(gustMessage(axis.toUpperCase(), gust.g, gust.period),
      msg('loads.vn.wind.derivation.walls', { dir: axis.toUpperCase(), hd: round(hd, 3), d: round(d, 2), b: round(b, 2), front: round(c.D, 3), back: round(c.E, 3) }));
    return { windward: (z) => w310 * kz(z, terrain) * c.D * gust.g, leeward: w310 * kz(h, terrain) * c.E * gust.g };
  }, sink);
  sink.unsupportedKeys.push(msg('loads.vn.wind.notCovered'));
  return { windQh: fromCode(w310 * kz(h, terrain) * 1000, [REF.k], 'N/m²') };
}

export function vnLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = codeInput<VnWindInput>({ codeInputs }, VN_ADAPTER.wind);
  const refusal = windInputRefusal(wi);
  if (refusal) return { blocked: [refusal] };
  if (slopeBeyond(b.slopeDeg, STEEPEST_ZONED_ROOF)) return { blocked: [msg('ai.site.windSlope', { slope: round(b.slopeDeg, 1), limit: STEEPEST_ZONED_ROOF })] };
  const site = windSite(wi), h = b.ridgeM;
  const periods = [wi.windT1x, wi.windT1y].filter((t): t is number => t !== undefined);
  const gust = gustOf(site, '', { h, b: b.acrossM, d: b.alongM }, periods.length ? Math.max(...periods) : undefined);
  if ('refusal' in gust) return { blocked: [gust.refusal] };
  const q = site.w310 * kz(h, site.terrain) * gust.g;
  return {
    ...zonePressures(b, { q, qi: q, cpi: b.enclosure === 'enclosed' ? CLOSED : OPEN }), q, heightM: h,
    derivation: [...siteMessage(wi, site, h), gustMessage('', gust.g, gust.period)],
    assumptions: [msg('ai.site.windZones')], notCovered: [msg('ai.site.windFriction')],
    refs: [...(wi.windPlace ? [REF.zones] : []), REF.formula, REF.k, REF.gust, REF.walls, b.slopeDeg < FLAT_ROOF_BELOW - 1e-6 ? REF.flat : REF[b.roof], REF.inside],
  };
}
