import { PROFILE_FAMILIES, type ProfileFamily, type SteelProfile } from '../../data/steel-profiles';
import type { MemberRole } from '../../engine/generators/member-roles';
import { RULES, applies, codeParam, param, paramText, type KnowledgeCode, type Rule } from './rules';

/** A predimensioned value and the rules it came from; `outside` lists the rules whose range it is past. */
export interface Sized<T> { value: T; rules: string[]; outside: string[] }

const use = (rule: Rule, at: Record<string, number>, into: { rules: string[]; outside: string[] }) => {
  (applies(rule, at) ? into.rules : into.outside).push(rule.id);
};

const ceilTo = (v: number, step: number) => Math.ceil(v / step - 1e-9) * step;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** The lightest profile of `family` that meets every requirement, or the largest when none does. */
export function lightestProfile(family: ProfileFamily, ok: (p: SteelProfile) => boolean): SteelProfile {
  const list = [...PROFILE_FAMILIES[family]].sort((a, b) => a.weight - b.weight);
  return list.find(ok) ?? list.at(-1)!;
}

/** The codes and material a predimension is made for: load factors from the load code, fy from the steel the project uses. */
export interface DesignBasis { loadCode: KnowledgeCode; steelCode: KnowledgeCode; steelFyMPa?: number }

export const DEFAULT_BASIS: DesignBasis = { loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018' };

const uls = (b: DesignBasis) => ({ dead: codeParam(b.loadCode, 'ulsDead'), live: codeParam(b.loadCode, 'ulsLive') });

/** A tube whose walls do not buckle locally before yielding in compression: flat width over thickness up to 1.40√(E/fy) (AISC 360 Table B4.1a, case 6). */
export function nonSlenderWalls(p: SteelProfile, fyMPa: number): boolean {
  if (!p.t) return true;
  const ch = RULES.trussChordArea;
  return (Math.max(p.h, p.b) - 3 * p.t) / p.t <= param(ch, 'wallSlendernessFactor') * Math.sqrt(param(ch, 'eMPa') / fyMPa) + 1e-9;
}

export interface RoofCase {
  spanM: number;
  /** Distance between frames or trusses: the width each one carries, m. */
  bayM: number;
  heightM: number;
  deadKnM2: number;
  liveKnM2: number;
}

/** Depth of a parallel-chord truss and its panel count, by span. */
export function trussDepth(spanM: number, maxDepthM?: number): Sized<{ depthM: number; panels: number }> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.trussFlatDepth, { spanM }, out);
  use(RULES.trussPanel, { spanM }, out);
  const r = RULES.trussFlatDepth;
  let depthM = Math.max(param(r, 'minDepthM'), round3(ceilTo(spanM / param(r, 'depthDivisor'), param(r, 'depthStepM'))));
  if (maxDepthM !== undefined && depthM > maxDepthM) { depthM = maxDepthM; use(RULES.trussTransportDepth, { spanM }, out); }
  const panels = Math.max(param(RULES.trussPanel, 'minPanels'), 2 * Math.round(spanM / depthM / 2));
  return { value: { depthM, panels }, ...out };
}

/** First profiles per role for a steel roof, from its span, spacing and loads, each with its rules. */
export function roofProfiles(c: RoofCase, opts: { truss: 'flat' | 'pitched' | 'rolled'; depthM?: number; basis?: DesignBasis }): Sized<Partial<Record<MemberRole, string>>> {
  const out = { rules: [] as string[], outside: [] as string[] };
  const basis = opts.basis ?? DEFAULT_BASIS;
  const ULS = uls(basis);
  const w = (ULS.dead * c.deadKnM2 + ULS.live * c.liveKnM2) * c.bayM;
  const M = (w * c.spanM * c.spanM) / 8;
  const profiles: Partial<Record<MemberRole, string>> = {};
  if (opts.truss === 'rolled') {
    use(RULES.portalRafterDepth, { spanM: c.spanM }, out);
    use(RULES.portalColumnInertia, { spanM: c.spanM }, out);
    const hMin = (c.spanM / param(RULES.portalRafterDepth, 'depthDivisor')) * 1000;
    const rafter = lightestProfile(paramText(RULES.portalRafterDepth, 'family') as ProfileFamily, (p) => p.h >= hMin);
    profiles.rafter = rafter.name;
    profiles.column = lightestProfile(paramText(RULES.portalColumnInertia, 'family') as ProfileFamily, (p) => p.iy >= param(RULES.portalColumnInertia, 'inertiaRatio') * rafter.iy).name;
  } else {
    use(RULES.trussChordArea, { spanM: c.spanM }, out);
    const ch = RULES.trussChordArea;
    const depth = opts.depthM ?? (opts.truss === 'flat' ? trussDepth(c.spanM).value.depthM : c.spanM / param(RULES.trussPitchedRise, 'riseDivisor'));
    const N = M / Math.max(param(ch, 'minLeverM'), depth);
    const fy = basis.steelFyMPa ?? param(ch, 'fyMPa');
    const areaCm2 = (N / (codeParam(basis.steelCode, 'phiTension') * fy * 1000)) * 1e4;
    const family = paramText(ch, 'chordFamily') as ProfileFamily;
    profiles.chord = lightestProfile(family, (p) => p.a >= areaCm2 && p.h >= param(ch, 'chordMinHmm') && nonSlenderWalls(p, fy)).name;
    const web = lightestProfile(family, (p) => p.a >= areaCm2 * param(ch, 'webAreaRatio') && p.h >= param(ch, 'webMinHmm') && nonSlenderWalls(p, fy)).name;
    profiles.diagonal = web;
    profiles.post = web;
  }
  use(RULES.purlinSpan, { bayM: c.bayM }, out);
  const pu = RULES.purlinSpan;
  const purlinM = (((ULS.dead * c.deadKnM2 + ULS.live * c.liveKnM2) * param(pu, 'tributaryM')) * c.bayM * c.bayM) / 8;
  const wxCm3 = (purlinM / (codeParam(basis.steelCode, 'phiFlexure') * (basis.steelFyMPa ?? param(pu, 'fyMPa')) * 1000)) * 1e6;
  profiles.purlin = lightestProfile(paramText(pu, 'family') as ProfileFamily, (p) => (p.iy / (p.h / 20)) >= wxCm3).name;
  return { value: profiles, ...out };
}

/** Frame spacing for a shed when none is given: about span/4, between 5 and 8 m. */
export function frameSpacing(spanM: number): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.frameSpacing, { spanM }, out);
  const r = RULES.frameSpacing;
  return { value: Math.min(param(r, 'maxM'), Math.max(param(r, 'minM'), Math.round(spanM / param(r, 'spanDivisor')))), ...out };
}

export interface RcSpan { spanM: number; continuous: boolean; seismic?: boolean }

/** A reinforced-concrete beam's section from its longest span. */
export function rcBeam(s: RcSpan): Sized<{ b: number; h: number }> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcBeamDepth, { spanM: s.spanM }, out);
  const d = RULES.rcBeamDepth, w = RULES.rcBeamWidth;
  const economic = s.spanM / param(d, s.continuous ? 'continuousDivisor' : 'simpleDivisor');
  const minimum = s.spanM / param(d, s.continuous ? 'continuousMinDivisor' : 'simpleMinDivisor');
  const h = Math.max(param(d, 'minDepthM'), round3(ceilTo(Math.max(economic, minimum), param(d, 'stepM'))));
  use(RULES.rcBeamWidth, { depthM: h }, out);
  use(RULES.rcBeamMinimum, { spanM: s.spanM }, out);
  const sw = RULES.rcBeamSeismic;
  if (s.seismic) use(sw, { spanM: s.spanM }, out);
  const seismicWidth = s.seismic ? Math.max(param(sw, 'minWidthM'), s.spanM / param(sw, 'maxSpanOverWidth'), Math.sqrt((s.spanM * h) / param(sw, 'maxSpanDepthOverWidthSquared'))) : 0;
  const b = Math.max(param(w, 'minWidthM'), round3(ceilTo(Math.max(seismicWidth, h / param(w, 'depthOverWidth')), param(w, 'stepM'))));
  return { value: { b, h }, ...out };
}

/** A solid slab's thickness from its panel; under masonry partitions a one-way slab is held to the stricter ratios. */
export function rcSlab(shortM: number, longM: number, continuous = true, partitions = false): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcSlabThickness, { spanM: shortM }, out);
  const r = RULES.rcSlabThickness, under = RULES.rcSlabPartitions;
  const oneWay = longM / shortM > param(r, 'oneWayAspect');
  if (oneWay && partitions) use(under, { spanM: shortM }, out);
  const divisor = partitions ? param(under, continuous ? 'continuousDivisor' : 'simpleDivisor') : param(r, continuous ? 'oneWayContinuousDivisor' : 'oneWaySimpleDivisor');
  const t = oneWay ? Math.max(param(r, 'oneWayMinM'), shortM / divisor) : Math.max(param(r, 'twoWayMinM'), shortM / param(r, 'twoWayDivisor'));
  return { value: round3(ceilTo(t, param(r, 'stepM'))), ...out };
}

export type ColumnPosition = 'interior' | 'edge' | 'corner';

export interface ColumnOptions { corner?: boolean; fcMPa?: number; fyMPa?: number; clearHeightM?: number; position?: ColumnPosition; seismic?: boolean }

/** A square column's side from the floors and the area it carries, and from its clear height when given, so its slenderness needs no check. */
export function rcColumn(tributaryM2: number, storeys: number, opts: ColumnOptions = {}): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcColumnArea, { storeys }, out);
  const a = RULES.rcColumnArea, sim = RULES.rcColumnSimplified;
  const N = param(a, 'floorLoadKnM2') * tributaryM2 * storeys * (opts.corner ? param(a, 'cornerFactor') : 1);
  const ag = (param(a, 'loadFactor') * (N / 1000)) / (param(a, 'steelRatio') * (opts.fyMPa ?? param(a, 'fyMPa')) + param(a, 'concreteFactor') * (opts.fcMPa ?? param(a, 'fcMPa')));
  let side = Math.max(param(a, 'minSideM'), Math.sqrt(ag));
  if (opts.clearHeightM !== undefined) {
    use(sim, { storeys }, out);
    const pos = opts.position ?? (opts.corner ? 'corner' : 'interior');
    side = Math.max(side, param(sim, opts.seismic ? 'seismicMinSideM' : 'minSideM'), opts.clearHeightM / param(sim, `${pos}Divisor`));
  }
  return { value: round3(ceilTo(side, param(a, 'stepM'))), ...out };
}
