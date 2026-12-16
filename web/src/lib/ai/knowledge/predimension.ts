import { PROFILE_FAMILIES, type ProfileFamily, type SteelProfile } from '../../data/steel-profiles';
import type { MemberRole } from '../../engine/generators/member-roles';
import { RULES, applies, type Rule } from './rules';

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

const FY_MPA = 250;
const E_MPA = 200_000;
const ULS = { dead: 1.2, live: 1.6 };

/** A tube whose walls do not buckle locally before yielding in compression: flat width over thickness up to 1.40√(E/fy) (AISC 360 Table B4.1a, case 6). */
export function nonSlenderWalls(p: SteelProfile, fyMPa = FY_MPA): boolean {
  if (!p.t) return true;
  return (Math.max(p.h, p.b) - 3 * p.t) / p.t <= 1.4 * Math.sqrt(E_MPA / fyMPa) + 1e-9;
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
  let depthM = Math.max(0.5, round3(ceilTo(spanM / 15, 0.05)));
  if (maxDepthM !== undefined && depthM > maxDepthM) { depthM = maxDepthM; use(RULES.trussTransportDepth, { spanM }, out); }
  const panels = Math.max(4, 2 * Math.round(spanM / depthM / 2));
  return { value: { depthM, panels }, ...out };
}

/** First profiles per role for a steel roof, from its span, spacing and loads, each with its rules. */
export function roofProfiles(c: RoofCase, opts: { truss: 'flat' | 'pitched' | 'rolled'; depthM?: number }): Sized<Partial<Record<MemberRole, string>>> {
  const out = { rules: [] as string[], outside: [] as string[] };
  const w = (ULS.dead * c.deadKnM2 + ULS.live * c.liveKnM2) * c.bayM;
  const M = (w * c.spanM * c.spanM) / 8;
  const profiles: Partial<Record<MemberRole, string>> = {};
  if (opts.truss === 'rolled') {
    use(RULES.portalRafterDepth, { spanM: c.spanM }, out);
    use(RULES.portalColumnInertia, { spanM: c.spanM }, out);
    const hMin = (c.spanM / 55) * 1000;
    const rafter = lightestProfile('IPE', (p) => p.h >= hMin);
    profiles.rafter = rafter.name;
    profiles.column = lightestProfile('IPE', (p) => p.iy >= 1.5 * rafter.iy).name;
  } else {
    use(RULES.trussChordArea, { spanM: c.spanM }, out);
    const depth = opts.depthM ?? (opts.truss === 'flat' ? trussDepth(c.spanM).value.depthM : c.spanM / 10);
    const N = M / Math.max(0.3, depth);
    const areaCm2 = (N / (0.9 * FY_MPA * 1000)) * 1e4;
    profiles.chord = lightestProfile('CFSHS', (p) => p.a >= areaCm2 && p.h >= 60 && nonSlenderWalls(p)).name;
    const web = lightestProfile('CFSHS', (p) => p.a >= areaCm2 * 0.35 && p.h >= 40 && nonSlenderWalls(p)).name;
    profiles.diagonal = web;
    profiles.post = web;
  }
  use(RULES.purlinSpan, { bayM: c.bayM }, out);
  const purlinM = (((ULS.dead * c.deadKnM2 + ULS.live * c.liveKnM2) * 1.5) * c.bayM * c.bayM) / 8;
  const wxCm3 = (purlinM / (0.9 * FY_MPA * 1000)) * 1e6;
  profiles.purlin = lightestProfile('UPN', (p) => (p.iy / (p.h / 20)) >= wxCm3).name;
  return { value: profiles, ...out };
}

/** Frame spacing for a shed when none is given: about span/4, between 5 and 8 m. */
export function frameSpacing(spanM: number): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.frameSpacing, { spanM }, out);
  return { value: Math.min(8, Math.max(5, Math.round(spanM / 4))), ...out };
}

export interface RcSpan { spanM: number; continuous: boolean; seismic?: boolean }

/** A reinforced-concrete beam's section from its longest span. */
export function rcBeam(s: RcSpan): Sized<{ b: number; h: number }> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcBeamDepth, { spanM: s.spanM }, out);
  const economic = s.spanM / (s.continuous ? 12 : 10);
  const minimum = s.spanM / (s.continuous ? 21 : 16);
  const h = Math.max(0.3, round3(ceilTo(Math.max(economic, minimum), 0.05)));
  use(RULES.rcBeamWidth, { depthM: h }, out);
  use(RULES.rcBeamMinimum, { spanM: s.spanM }, out);
  if (s.seismic) use(RULES.rcBeamSeismic, { spanM: s.spanM }, out);
  // A beam that takes earthquake keeps its span within 25 widths and span × depth within 100 widths squared.
  const seismicWidth = s.seismic ? Math.max(0.25, s.spanM / 25, Math.sqrt((s.spanM * h) / 100)) : 0.2;
  const b = round3(ceilTo(Math.max(seismicWidth, h / 3), 0.05));
  return { value: { b, h }, ...out };
}

/** A solid slab's thickness from its panel; under masonry partitions a one-way slab is held to the stricter ratios. */
export function rcSlab(shortM: number, longM: number, continuous = true, partitions = false): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcSlabThickness, { spanM: shortM }, out);
  const oneWay = longM / shortM > 2;
  if (oneWay && partitions) use(RULES.rcSlabPartitions, { spanM: shortM }, out);
  const ratio = partitions ? (continuous ? 19 : 14) : (continuous ? 28 : 20);
  const t = oneWay ? Math.max(0.1, shortM / ratio) : Math.max(0.12, shortM / 40);
  return { value: round3(ceilTo(t, 0.01)), ...out };
}

export type ColumnPosition = 'interior' | 'edge' | 'corner';

export interface ColumnOptions { corner?: boolean; fcMPa?: number; fyMPa?: number; clearHeightM?: number; position?: ColumnPosition; seismic?: boolean }

/** A square column's side from the floors and the area it carries, and from its clear height when given, so its slenderness needs no check. */
export function rcColumn(tributaryM2: number, storeys: number, opts: ColumnOptions = {}): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcColumnArea, { storeys }, out);
  const N = 10 * tributaryM2 * storeys * (opts.corner ? 1.3 : 1);
  const ag = (2.1 * (N / 1000)) / (0.01 * (opts.fyMPa ?? 420) + 0.85 * (opts.fcMPa ?? 25));
  let side = Math.max(0.2, Math.sqrt(ag));
  if (opts.clearHeightM !== undefined) {
    use(RULES.rcColumnSimplified, { storeys }, out);
    const pos = opts.position ?? (opts.corner ? 'corner' : 'interior');
    side = Math.max(side, opts.seismic ? 0.3 : 0.25, opts.clearHeightM / (pos === 'corner' ? 8 : pos === 'edge' ? 9 : 10));
  }
  return { value: round3(ceilTo(side, 0.05)), ...out };
}
