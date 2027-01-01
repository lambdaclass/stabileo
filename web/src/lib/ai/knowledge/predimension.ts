import { PROFILE_FAMILIES, type ProfileFamily, type SteelProfile } from '../../data/steel-profiles';
import type { MemberRole } from '../../engine/generators/member-roles';
import { beamSpanDepth, beamWidth, framedPanel, slabPanelThickness, type SlabPanel } from './rc-sizing';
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

/**
 * The codes and material a predimension is made for: load factors from the load code, steel rules and
 * resistance factors from the steel code, concrete rules from the concrete code, fy from the steel the
 * project uses. `uls` and `phi` are the project's own, where the rules keep none for its codes.
 */
export interface DesignBasis {
  loadCode?: KnowledgeCode; steelCode: KnowledgeCode; concreteCode?: KnowledgeCode; steelFyMPa?: number;
  /** The project's steel in the grade catalogue, which every option is built in. */
  steelGradeId?: string;
  uls?: { dead: number; live: number }; phi?: number;
  /** The codes by name, where the library's configurations were studied under others: a starting point the steel sheet then checks. */
  startingPoint?: { loads: string; steel: string };
}

export const DEFAULT_BASIS: DesignBasis & { concreteCode: KnowledgeCode } = { loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018', concreteCode: 'cirsoc-201-2025' };

const uls = (b: DesignBasis) => b.uls ?? ({ dead: codeParam(b.loadCode!, 'ulsDead'), live: codeParam(b.loadCode!, 'ulsLive') });

/** A tube whose walls do not buckle locally before yielding in compression: flat width over thickness up to 1.40√(E/fy) (AISC 360 Table B4.1a, case 6). */
export function nonSlenderWalls(p: SteelProfile, fyMPa: number, code: KnowledgeCode = DEFAULT_BASIS.steelCode): boolean {
  if (!p.t) return true;
  const ch = RULES.trussChordArea;
  return (Math.max(p.h, p.b) - 3 * p.t) / p.t <= param(ch, 'wallSlendernessFactor', code) * Math.sqrt(param(ch, 'eMPa', code) / fyMPa) + 1e-9;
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
export function trussDepth(spanM: number, maxDepthM?: number, code: KnowledgeCode = DEFAULT_BASIS.steelCode): Sized<{ depthM: number; panels: number }> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.trussFlatDepth, { spanM }, out);
  use(RULES.trussPanel, { spanM }, out);
  const r = RULES.trussFlatDepth;
  let depthM = Math.max(param(r, 'minDepthM', code), round3(ceilTo(spanM / param(r, 'depthDivisor', code), param(r, 'depthStepM', code))));
  if (maxDepthM !== undefined && depthM > maxDepthM) { depthM = maxDepthM; use(RULES.trussTransportDepth, { spanM }, out); }
  const panels = Math.max(param(RULES.trussPanel, 'minPanels', code), 2 * Math.round(spanM / depthM / 2));
  return { value: { depthM, panels }, ...out };
}

/** First profiles per role for a steel roof, from its span, spacing and loads, each with its rules. */
export function roofProfiles(c: RoofCase, opts: { truss: 'flat' | 'pitched' | 'rolled'; depthM?: number; basis?: DesignBasis }): Sized<Partial<Record<MemberRole, string>>> {
  const out = { rules: [] as string[], outside: [] as string[] };
  const basis = opts.basis ?? DEFAULT_BASIS;
  const ULS = uls(basis);
  const code = basis.steelCode;
  const w = (ULS.dead * c.deadKnM2 + ULS.live * c.liveKnM2) * c.bayM;
  const M = (w * c.spanM * c.spanM) / 8;
  const profiles: Partial<Record<MemberRole, string>> = {};
  if (opts.truss === 'rolled') {
    use(RULES.portalRafterDepth, { spanM: c.spanM }, out);
    use(RULES.portalColumnInertia, { spanM: c.spanM }, out);
    const hMin = (c.spanM / param(RULES.portalRafterDepth, 'depthDivisor', code)) * 1000;
    const rafter = lightestProfile(paramText(RULES.portalRafterDepth, 'family', code) as ProfileFamily, (p) => p.h >= hMin);
    profiles.rafter = rafter.name;
    profiles.column = lightestProfile(paramText(RULES.portalColumnInertia, 'family', code) as ProfileFamily, (p) => p.iy >= param(RULES.portalColumnInertia, 'inertiaRatio', code) * rafter.iy).name;
  } else {
    use(RULES.trussChordArea, { spanM: c.spanM }, out);
    const ch = RULES.trussChordArea;
    const depth = opts.depthM ?? (opts.truss === 'flat' ? trussDepth(c.spanM, undefined, code).value.depthM : c.spanM / param(RULES.trussPitchedRise, 'riseDivisor', code));
    const N = M / Math.max(param(ch, 'minLeverM', code), depth);
    const fy = basis.steelFyMPa ?? param(ch, 'fyMPa', code);
    const areaCm2 = (N / ((basis.phi ?? codeParam(basis.steelCode, 'phiTension')) * fy * 1000)) * 1e4;
    const family = paramText(ch, 'chordFamily', code) as ProfileFamily;
    profiles.chord = lightestProfile(family, (p) => p.a >= areaCm2 && p.h >= param(ch, 'chordMinHmm', code) && nonSlenderWalls(p, fy, code)).name;
    const web = lightestProfile(family, (p) => p.a >= areaCm2 * param(ch, 'webAreaRatio', code) && p.h >= param(ch, 'webMinHmm', code) && nonSlenderWalls(p, fy, code)).name;
    profiles.diagonal = web;
    profiles.post = web;
  }
  use(RULES.purlinSpan, { bayM: c.bayM }, out);
  const pu = RULES.purlinSpan;
  const purlinM = (((ULS.dead * c.deadKnM2 + ULS.live * c.liveKnM2) * param(pu, 'tributaryM', code)) * c.bayM * c.bayM) / 8;
  const wxCm3 = (purlinM / ((basis.phi ?? codeParam(basis.steelCode, 'phiFlexure')) * (basis.steelFyMPa ?? param(pu, 'fyMPa', code)) * 1000)) * 1e6;
  profiles.purlin = lightestProfile(paramText(pu, 'family', code) as ProfileFamily, (p) => (p.iy / (p.h / 20)) >= wxCm3).name;
  return { value: profiles, ...out };
}

/** Frame spacing for a shed when none is given: about span/4, between 5 and 8 m. */
export function frameSpacing(spanM: number, code: KnowledgeCode = DEFAULT_BASIS.steelCode): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.frameSpacing, { spanM }, out);
  const r = RULES.frameSpacing;
  return { value: Math.min(param(r, 'maxM', code), Math.max(param(r, 'minM', code), Math.round(spanM / param(r, 'spanDivisor', code)))), ...out };
}

export interface RcSpan { spanM: number; continuous: boolean; seismic?: boolean; code?: KnowledgeCode }

/** A reinforced-concrete beam's section from its longest span: both ends continuous, or neither. */
export function rcBeam(s: RcSpan): Sized<{ b: number; h: number }> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcBeamDepth, { spanM: s.spanM }, out);
  const code = s.code ?? DEFAULT_BASIS.concreteCode;
  const h = beamSpanDepth(s.spanM, s.continuous ? 2 : 0, { code });
  use(RULES.rcBeamWidth, { depthM: h }, out);
  use(RULES.rcBeamMinimum, { spanM: s.spanM }, out);
  if (s.seismic) use(RULES.rcBeamSeismic, { spanM: s.spanM }, out);
  return { value: { b: beamWidth(h, s.spanM, { seismic: !!s.seismic, code }), h }, ...out };
}

/** A solid slab's thickness from its panel resting on four sides, continuous on all or none; under masonry partitions a one-way slab is held to the stricter ratios. */
export function rcSlab(shortM: number, longM: number, continuous = true, partitions = false, code: KnowledgeCode = DEFAULT_BASIS.concreteCode): Sized<number> {
  return rcSlabPanel(framedPanel(shortM, longM, continuous, partitions), code);
}

/** A solid slab panel's thickness by how it rests (`rc-sizing.ts`); a panel resting on four sides always has one. */
export function rcSlabPanel(panel: SlabPanel, code: KnowledgeCode = DEFAULT_BASIS.concreteCode): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  const size = slabPanelThickness(panel, { code });
  if (size.thicknessM === null) throw new Error(`rcSlabPanel: a panel that ${size.bearing.kind === 'unsupported' ? 'rests on no side' : 'rests ambiguously'} has no thickness`);
  use(RULES.rcSlabThickness, { spanM: size.bearing.kind === 'twoWay' ? size.bearing.shortM : size.bearing.spanM }, out);
  if (size.oneWay && panel.partitions) use(RULES.rcSlabPartitions, { spanM: size.bearing.kind === 'twoWay' ? size.bearing.shortM : size.bearing.spanM }, out);
  return { value: size.thicknessM, ...out };
}

export type ColumnPosition = 'interior' | 'edge' | 'corner';

/** `floorLoadKnM2`: the load per floor, housing or offices; `extraKn`: what the column weighs itself, added to what it carries. */
export interface ColumnOptions { code?: KnowledgeCode; corner?: boolean; fcMPa?: number; fyMPa?: number; clearHeightM?: number; position?: ColumnPosition; seismic?: boolean; floorLoadKnM2?: number; extraKn?: number }

/** The codes whose columns were measured with a building's own loads: under any other the rule keeps its average floor. */
const OWN_LOADS_MEASURED: ReadonlySet<KnowledgeCode> = new Set(['cirsoc-201-2025']);

export interface StatedLoads { deadLoad?: number; liveLoad?: number }

/** A solid slab and the beams along both sides of a bay, kN/m² of it: the beams only below the slab. */
export function bayWeight(bayM: readonly [number, number], slabM: number, beam: { b: number; h: number }, code: KnowledgeCode): number {
  const area = bayM[0] * bayM[1], ribs = area > 0 ? (beam.b * Math.max(0, beam.h - slabM) * (bayM[0] + bayM[1])) / area : 0;
  return param(RULES.rcColumnArea, 'concreteUnitWeightKnM3', code) * (slabM + ribs);
}

/**
 * The floor a column is sized for, kN/m² in service: the rule's average, or its slab and beams with the loads the
 * building states where that is more. A load left out counts as none, as it does in the model.
 */
export function columnFloorLoad(averageKnM2: number, s: StatedLoads, weightKnM2: number, code: KnowledgeCode): number {
  return OWN_LOADS_MEASURED.has(code) ? Math.max(averageKnM2, weightKnM2 + (s.deadLoad ?? 0) + (s.liveLoad ?? 0)) : averageKnM2;
}

/** A square column's side from the floors and the area it carries, and from its clear height when given, so its slenderness needs no check. */
export function rcColumn(tributaryM2: number, storeys: number, opts: ColumnOptions = {}): Sized<number> {
  const out = { rules: [] as string[], outside: [] as string[] };
  use(RULES.rcColumnArea, { storeys }, out);
  const a = RULES.rcColumnArea, sim = RULES.rcColumnSimplified, code = opts.code ?? DEFAULT_BASIS.concreteCode;
  const N = ((opts.floorLoadKnM2 ?? param(a, 'floorLoadKnM2', code)) * tributaryM2 * storeys + (opts.extraKn ?? 0)) * (opts.corner ? param(a, 'cornerFactor', code) : 1);
  const ag = (param(a, 'loadFactor', code) * (N / 1000)) / (param(a, 'steelRatio', code) * (opts.fyMPa ?? param(a, 'fyMPa', code)) + param(a, 'concreteFactor', code) * (opts.fcMPa ?? param(a, 'fcMPa', code)));
  let side = Math.max(param(a, 'minSideM', code), Math.sqrt(ag));
  if (opts.clearHeightM !== undefined) {
    use(sim, { storeys }, out);
    const pos = opts.position ?? (opts.corner ? 'corner' : 'interior');
    side = Math.max(side, param(sim, opts.seismic ? 'seismicMinSideM' : 'minSideM', code), opts.clearHeightM / param(sim, `${pos}Divisor`, code));
  }
  return { value: round3(ceilTo(side, param(a, 'stepM', code))), ...out };
}
