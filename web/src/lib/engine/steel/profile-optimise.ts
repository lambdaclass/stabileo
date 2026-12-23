/**
 * The lightest catalogue profile that passes, for a steel member or for every member sharing a
 * section.
 *
 * ── What it does ──────────────────────────────────────────────────
 *
 * For each candidate in the family, lightest first, every member of the group is checked with
 * the SAME computation the verification runs (`checkSteelMember`), against the demands of the
 * current analysis and with each member's own lengths. The first candidate that passes every
 * member is the answer.
 *
 * ── What it deliberately does not do ──────────────────────────────
 *
 * It does not re-analyse. The demands are those of the solve on hand, and in a statically
 * indeterminate structure changing a section changes them — a lighter beam attracts less moment,
 * a lighter column lets the frame sway more. So a pick is a proposal made against one analysis:
 * applying it leaves the model "designed but not re-verified", and it is the user's re-analysis
 * that says whether the picks still hold (`store/steel-optimise.svelte.ts`). Iterating to a fixed
 * point here, out of sight, would present a converged answer the user never saw converge — and
 * a loop that does not converge would present nothing at all.
 */

import { DESIGN_CODES } from '../../data/section-catalog';
import { FAMILY_LIST, PROFILE_FAMILIES, familyToShape, profileToSectionFull, type ProfileFamily, type SteelProfile } from '../../data/steel-profiles';
import { checkSteelMember, steelGoverningRatio, type SteelMemberDemand, type SteelSegmentDiagram } from '../verification-service';
import { weldedEndFor, type MemberEnd } from './tension-connection';
import type { AngleCompressionInput } from './angle-section';
import type { SteelSpec } from '../codes/argentina/cirsoc301';

export interface OptimiseMember {
  elementId: number;
  demand: SteelMemberDemand;
  lengths: { L: number; Lb: number; Kx?: number; Ky?: number; freeEnd?: boolean; tensionEnds?: readonly MemberEnd[]; angle?: AngleCompressionInput };
  /** The unbraced-segment diagram Cb reads, when the member is a chain. See `checkSteelMember`. */
  segment?: SteelSegmentDiagram;
}

/**
 * What a candidate must satisfy beyond the strength check.
 *
 * `deflection` carries, per member with a deflection rule, the deflection of the analysis on hand
 * in each local plane and the limit, with the current section's inertias. A candidate's deflection
 * is read as the current one times the inverse ratio of inertias in each plane: exact for a
 * member whose loads do not depend on its stiffness (a simply supported or cantilever member), an
 * estimate for one in a frame, which the re-verification after the next solve then checks.
 */
export interface OptimiseCriteria {
  /**
   * Confirm a pass with the screened check, without the engine's certified twin. Its picks are
   * provisional: the caller certifies what it ends with (`autoSizeSteel`).
   */
  screenOnly?: boolean;
  /** Families searched. Absent means the current profile's own. */
  families?: readonly ProfileFamily[];
  hMinMm?: number;
  hMaxMm?: number;
  bMaxMm?: number;
  /** Largest acceptable utilisation. One unless stated. */
  target?: number;
  deflection?: ReadonlyArray<{
    elementId: number;
    /** Deflection along local y (bending about z) and along local z (bending about y), m. */
    v: number; w: number;
    direction: 'resultant' | 'localY' | 'localZ';
    limit: number;
    /** The current section's second moments, m⁴. */
    iy: number; iz: number;
  }>;
  /**
   * The section a candidate is checked as. The catalogue lists no J for most rolled shapes, and a
   * section the section engine has resolved carries its geometry's (`candidateSection`); without
   * it lateral-torsional buckling is refused past Lp and the search skips to the first profile
   * whose catalogue row happens to state one. Absent: the catalogue row.
   */
  sectionOf?: (p: SteelProfile) => ReturnType<typeof profileToSectionFull>;
}

/** Families the member checker can read: its expressions are those of doubly symmetric I and H. */
export const I_FAMILIES: readonly ProfileFamily[] = FAMILY_LIST.filter((f) => ['I', 'H'].includes(familyToShape(f)));

/**
 * The I and H families worth offering beside the ones a model already uses: those a design code
 * offers together with any of them. With none in use, none: each group then stays in its own.
 */
export function optimiseFamilies(used: readonly ProfileFamily[]): ProfileFamily[] {
  if (used.length === 0) return [];
  const near = new Set(DESIGN_CODES.filter((c) => used.some((f) => c.families.includes(f))).flatMap((c) => c.families));
  return I_FAMILIES.filter((f) => near.has(f) || used.includes(f));
}

/** The candidates, lightest first, across the families asked for and within the size limits. */
export function candidates(criteria: OptimiseCriteria, current: ProfileFamily): SteelProfile[] {
  const fams = criteria.families?.length ? criteria.families : [current];
  return fams.flatMap((f) => familyByWeight(f))
    .filter((p) => (criteria.hMinMm == null || p.h >= criteria.hMinMm) && (criteria.hMaxMm == null || p.h <= criteria.hMaxMm) && (criteria.bMaxMm == null || p.b <= criteria.bMaxMm))
    .sort((a, b) => a.weight - b.weight || a.h - b.h);
}

/** The largest deflection over limit of a candidate, from the current deflections scaled by inertia. */
export function deflectionRatio(profile: SteelProfile, deflection: NonNullable<OptimiseCriteria['deflection']>): number {
  const iy = profile.iy * 1e-8, iz = profile.iz * 1e-8;
  let worst = 0;
  for (const d of deflection) {
    const v = d.v * (d.iz / iz), w = d.w * (d.iy / iy);
    const read = d.direction === 'localY' ? Math.abs(v) : d.direction === 'localZ' ? Math.abs(w) : Math.hypot(v, w);
    if (d.limit > 0) worst = Math.max(worst, read / d.limit);
  }
  return worst;
}

/** A candidate's verdict on a group: the worst member and its ratio. */
export interface CandidateVerdict {
  profile: SteelProfile;
  /** Largest utilisation over the group's members. */
  ratio: number;
  /** The member that governs. */
  elementId: number;
  passes: boolean;
  /** Estimated deflection over limit, when a deflection criterion was given. */
  deflectionRatio?: number;
  /**
   * The engine refused a check for want of data on the MEMBER (an angle's E.5 end condition, a
   * double angle's connectors, the end connection) or for a clause it does not implement (F.9,
   * F.10): no other profile of the search can pass, so it stops there. The message key.
   */
  memberRefusal?: string;
}

/** Refusals no choice of profile can lift (`c301.refuse.*`). */
const MEMBER_LEVEL_REFUSALS = new Set([
  'c301.refuse.e5Condition', 'c301.refuse.e6Spacing', 'c301.refuse.e6Connector', 'c301.refuse.f9', 'c301.refuse.f10',
  'c301.refuse.noConnection', 'c301.refuse.endsMissing', 'c301.refuse.engineUnavailable',
]);

/** A family's profiles, lightest first (ties by depth, so the shallower one wins). */
export function familyByWeight(family: ProfileFamily): SteelProfile[] {
  return [...(PROFILE_FAMILIES[family] ?? [])].sort((a, b) => a.weight - b.weight || a.h - b.h);
}

/** A member's lengths with its welded ends, and an angle's E.5 loading, as declared for the candidate's shape. */
export function lengthsFor(lengths: OptimiseMember['lengths'], section: { shape?: string; h?: number }): OptimiseMember['lengths'] {
  const ends = lengths.tensionEnds;
  if (!ends?.length) return lengths;
  const restated = ends.map((e) => { const c = weldedEndFor(e.connection, section.shape, section.h); return c === e.connection ? e : { ...e, ...(c ? { connection: c } : {}) }; });
  if (restated.every((e, k) => e === ends[k])) return lengths;
  const angle = section.shape === 'L' ? (lengths.angle ?? { endCondition: 'e5aLong' }) : undefined;
  const { angle: _, ...rest } = lengths;
  return { ...rest, tensionEnds: restated, ...(angle ? { angle } : {}) };
}

/** How one profile does on a group. Null when the checker cannot run on it (missing inputs). */
export function verdictFor(
  profile: SteelProfile,
  members: readonly OptimiseMember[],
  material: { fy?: number; e?: number; fu?: number },
  criteria: OptimiseCriteria = {},
  /** Screen without the engine gate (see `checkSteelMember`); a pass must then be confirmed. */
  screen = false,
  spec?: SteelSpec,
): CandidateVerdict | null {
  const target = criteria.target ?? 1;
  const section = criteria.sectionOf?.(profile) ?? profileToSectionFull(profile);
  let worst: { ratio: number; elementId: number } | null = null;
  let passes = true;
  let memberRefusal: string | undefined;
  for (const m of members) {
    const v = checkSteelMember(m.elementId, m.demand, section, material, lengthsFor(m.lengths, section), m.segment, { screen, ...(spec ? { spec } : {}) });
    if (!v) return null;
    for (const c of [v.tension, v.compression, v.flexureZ, v.flexureY, v.shear, v.interaction]) {
      const k = c?.notEvaluatedMessage?.key;
      if (k && c!.ratio > 0 && MEMBER_LEVEL_REFUSALS.has(k.replace(/^a360\./, 'c301.'))) memberRefusal ??= k;
    }
    const r = steelGoverningRatio(v);
    // A held verdict (a limit state not evaluated, or one that depends on whether the profile is
    // rolled or welded) is not a pass, however low the ratios that ran.
    if (v.overallStatus === 'fail' || v.overallStatus === 'held' || !(r <= target)) passes = false;
    if (!worst || r > worst.ratio) worst = { ratio: r, elementId: m.elementId };
  }
  if (!worst) return null;
  const refusal = memberRefusal ? { memberRefusal } : {};
  if (criteria.deflection?.length) {
    const dr = deflectionRatio(profile, criteria.deflection);
    return { profile, ratio: worst.ratio, elementId: worst.elementId, passes: passes && dr <= 1, deflectionRatio: dr, ...refusal };
  }
  return { profile, ratio: worst.ratio, elementId: worst.elementId, passes, ...refusal };
}

export interface OptimiseResult {
  /** The lightest passing profile, or null when no candidate passes. */
  chosen: CandidateVerdict | null;
  /** The heaviest checked when none passes, so the user sees how far off the family is. */
  best: CandidateVerdict | null;
  /** How many candidates were checked in full. */
  tried: number;
  /** How many were set aside by the plastic bound (`mayPass`) without the full check. */
  pruned: number;
}

/**
 * Whether a profile could pass at all, from its tabulated area and elastic moduli alone.
 *
 * No resistance exceeds the plastic one: axial Fy·A, flexure Fy·Z, and for an I section Z stays
 * under 1.5·S about the strong axis and 1.7·S about the weak one (1.5 is the rectangle's shape
 * factor, the limit an I approaches as its web vanishes; the weak axis is the flanges' rectangles
 * plus a little web). A profile below any of these for any member cannot pass, so it is skipped
 * without the full check, which meshes the section in the engine. This only removes candidates
 * the check would have failed; it never changes which one is chosen.
 */
export function mayPass(p: SteelProfile, members: readonly OptimiseMember[], material: { fy?: number }, target = 1): boolean {
  if (!material.fy) return true;
  const fy = material.fy * 1000; // kPa
  const A = p.a * 1e-4, Sy = (p.iy * 1e-8) / (p.h / 2000), Sz = (p.iz * 1e-8) / (p.b / 2000);
  for (const m of members) {
    const d = m.demand;
    if (Math.max(d.Nc, d.Nt) > target * fy * A) return false;
    if (Math.abs(d.MuStrong) > target * fy * 1.5 * Sy) return false;
    if (Math.abs(d.MuWeak) > target * fy * 1.7 * Sz) return false;
  }
  return true;
}

/** Members a search starts from on a large group: the ones the lightest candidate finds most demanded. */
const ACTIVE_START = 8;

/**
 * The lightest profile, of `family` or of the criteria's families, that passes every member of the group.
 *
 * A large group (a shed's 300 chords) is searched on its most demanded members, and a profile that
 * passes them is checked on all; a member that fails it joins the ones searched on. A profile that
 * fails some members fails the group, so the answer is the exhaustive search's, found in a fraction
 * of the checks.
 */
export function lightestPassing(
  family: ProfileFamily,
  members: readonly OptimiseMember[],
  material: { fy?: number; e?: number; fu?: number },
  criteria: OptimiseCriteria = {},
): OptimiseResult {
  const list = candidates(criteria, family);
  const read = new Map<SteelProfile, Map<boolean, CandidateVerdict | null>>();
  const onGroup = (p: SteelProfile, screen: boolean): CandidateVerdict | null => {
    const byMode = read.get(p) ?? new Map<boolean, CandidateVerdict | null>();
    read.set(p, byMode);
    if (!byMode.has(screen)) byMode.set(screen, verdictFor(p, members, material, criteria, screen));
    return byMode.get(screen)!;
  };
  const ranked = members.length > 2 * ACTIVE_START ? () => mostDemanded(list, members, material, criteria) : null;
  const out = search(list, members, material, criteria, onGroup, ranked);
  // A best read on part of the group is not the group's; read it again on all of it.
  if (out.partial && out.best) out.best = onGroup(out.best.profile, !!criteria.screenOnly) ?? out.best;
  return { chosen: out.chosen, best: out.best, tried: out.tried, pruned: out.pruned };
}

function mostDemanded(list: readonly SteelProfile[], members: readonly OptimiseMember[], material: { fy?: number; e?: number; fu?: number }, criteria: OptimiseCriteria): OptimiseMember[] | null {
  const probe = list[0];
  if (!probe) return null;
  const ranked: Array<{ m: OptimiseMember; r: number }> = [];
  for (const m of members) {
    const v = verdictFor(probe, [m], material, criteria, true);
    if (!v) return null;
    ranked.push({ m, r: v.ratio });
  }
  return ranked.sort((a, b) => b.r - a.r).slice(0, ACTIVE_START).map((x) => x.m);
}

function search(
  list: readonly SteelProfile[],
  members: readonly OptimiseMember[],
  material: { fy?: number; e?: number; fu?: number },
  criteria: OptimiseCriteria,
  onGroup: (p: SteelProfile, screen: boolean) => CandidateVerdict | null,
  ranked: (() => OptimiseMember[] | null) | null,
): OptimiseResult & { partial: boolean } {
  let tried = 0, pruned = 0;
  let best: CandidateVerdict | null = null;
  let bestOnGroup = false;
  let active: OptimiseMember[] | null = null;
  let whole = true;
  const done = (chosen: CandidateVerdict | null) => ({ chosen, best, tried, pruned, partial: !whole && !chosen && !bestOnGroup });
  for (const p of list) {
    if (I_FAMILIES.includes(p.family) && !mayPass(p, members, material, criteria.target ?? 1)) { pruned++; continue; }
    if (!active) {
      const start = ranked?.() ?? null;
      whole = !start;
      active = start ? [...start] : [...members];
    }
    for (;;) {
      // Screen fast, then confirm a pass with the engine gate on the whole group: only a confirmed pass is chosen.
      let v = whole ? onGroup(p, true) : verdictFor(p, active, material, criteria, true);
      if (!v) break;
      tried++;
      let confirmed = false;
      if (v.passes) {
        v = onGroup(p, !!criteria.screenOnly);
        if (v?.passes) { best = v; bestOnGroup = true; return done(v); }
        if (!v) break;
        confirmed = true;
        if (!whole && !v.memberRefusal && !active.some((m) => m.elementId === v!.elementId)) {
          const failing = members.find((m) => m.elementId === v!.elementId);
          if (failing) { active.push(failing); continue; }
        }
      }
      // A refusal on the member's own data: no other profile can pass either.
      if (v.memberRefusal) { best = v; bestOnGroup = confirmed; return done(null); }
      if (!best || v.ratio < best.ratio) { best = v; bestOnGroup = confirmed; }
      break;
    }
  }
  // Everything pruned: the heaviest candidate says how far the search is from passing.
  if (!best && list.length > 0) { best = onGroup(list[list.length - 1]!, !!criteria.screenOnly); bestOnGroup = true; }
  return done(null);
}

/** Every profile of the search on a group, lightest first, each with its verdict: the whole series checked. */
export function seriesVerdicts(
  family: ProfileFamily,
  members: readonly OptimiseMember[],
  material: { fy?: number; e?: number; fu?: number },
  criteria: OptimiseCriteria = {},
): CandidateVerdict[] {
  const out: CandidateVerdict[] = [];
  for (const p of candidates(criteria, family)) {
    const v = verdictFor(p, members, material, criteria);
    if (v) out.push(v);
  }
  return out;
}

