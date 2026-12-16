/**
 * Automatic sizing of cold-formed members to CIRSOC 303-2009: what the engine's search
 * (`engine/src/postprocess/cold_formed/sizing.rs`) is given, read from the model the same way the
 * verification reads it (`cirsoc303Request`), and what it answers. The search and every check are
 * the engine's; this module only gathers the members, the candidates and the criteria.
 */
import type { EngineMessage } from '../../../codes/message';
import { PROFILE_FAMILIES, familyToShape, type ProfileFamily, type SteelProfile } from '../../../data/steel-profiles';
import type { MemberDeflection } from '../../../steel-sheets/deflection';
import { sizeCirsoc303Member } from '../../wasm-solver';
import { EngineCheckError } from '../../engine-unavailable';
import { certifyCallInWorker, PoolUnavailableError } from '../../solver-pool';
import { cirsoc303Request, coldFormedGeometryOf, type ColdFormedGeometry, type ColdFormedMemberInput } from './cirsoc303';

/** The cold-formed catalogue families the search can offer. */
export const COLD_FORMED_SIZING_FAMILIES: readonly ProfileFamily[] = ['PKC', 'IRAMPC', 'IRAMPU'];

export type SizingRank = 'weight' | 'cost' | 'depth' | 'ratio';

export interface ColdFormedSizingCriteria {
  families: readonly ProfileFamily[];
  rankBy?: SizingRank;
  /** Largest acceptable utilisation, at most 1. */
  target?: number;
  minDepthMm?: number;
  maxDepthMm?: number;
  maxFlangeMm?: number;
  minThicknessMm?: number;
  /** Price per kg by family, for ranking by cost. */
  pricePerKg?: Partial<Record<ProfileFamily, number>>;
  /** Keep each member's deflection within its rule, scaled from the analysis on hand. */
  deflection?: boolean;
}

export type SizingStatus = 'passes' | 'fails' | 'incomplete' | 'refused' | 'filtered';

export interface SizingAlternative {
  name: string;
  family: ProfileFamily;
  geometry: ColdFormedGeometry;
  /** kg/m. */
  mass?: number;
  costPerM?: number;
  status: SizingStatus;
  /** Largest ratio of the evaluated checks: absent when none ran, null when unbounded. */
  ratio?: number | null;
  /** A failing section is read only until its first failing member: `ratio` is then a lower bound. */
  ratioIsLowerBound?: boolean;
  governingCheck: string;
  governingElement: number;
  deflectionRatio?: number;
  unevaluated: string[];
  reasons: EngineMessage[];
}

export interface ColdFormedSizingResult {
  chosen?: string;
  alternatives: SizingAlternative[];
  heldBy: EngineMessage[];
  refused?: EngineMessage;
}

export interface SizingMemberInput extends Omit<ColdFormedMemberInput, 'geometry'> {
  /** The section the member has now: its second moments scale the deflection, m⁴. */
  section: { iy?: number; iz?: number };
  deflection?: MemberDeflection;
}

/** Catalogue profiles of `families` the method reads (a C or a U), as engine candidates. */
export function sizingCandidates(families: readonly ProfileFamily[]): Array<{ name: string; family: ProfileFamily; mass: number; geometry: ColdFormedGeometry }> {
  const out: Array<{ name: string; family: ProfileFamily; mass: number; geometry: ColdFormedGeometry }> = [];
  for (const f of families) {
    for (const p of PROFILE_FAMILIES[f] ?? []) {
      const geometry = coldFormedGeometryOf({ name: p.name, profileFamily: p.family, shape: familyToShape(p.family) });
      if (geometry) out.push({ name: p.name, family: f, mass: p.weight, geometry });
    }
  }
  return out;
}

const read = (v: number, w: number, d: 'localY' | 'localZ' | 'resultant') => (d === 'localY' ? Math.abs(v) : d === 'localZ' ? Math.abs(w) : Math.hypot(v, w));

/**
 * The engine's service deflection of a member, from the sheet's deflection row: the local-z
 * component bends the section about its strong axis (it scales with `iy`, as `deflectionTrial`
 * reads it), the local-y one about the weak axis. Null when the member has no deflection rule or
 * deflects nothing; `unverified` when the row could not be computed.
 */
export function serviceDeflectionOf(d: MemberDeflection | undefined, section: { iy?: number; iz?: number }): Record<string, unknown> | null | 'unverified' {
  if (!d) return null;
  const b = d.basis;
  if (!b || !section.iy || !section.iz) return 'unverified';
  const now = read(b.v, b.w, b.direction);
  if (!(now > 0) || !(b.ratio > 0)) return null;
  const limitMm = (now / b.ratio) * 1000;
  const strong = b.direction === 'localY' ? 0 : Math.abs(b.w) * 1000;
  const weak = b.direction === 'localZ' ? 0 : Math.abs(b.v) * 1000;
  return {
    currentMm: strong, referenceIxMm4: section.iy * 1e12, limitMm,
    weakMm: weak, referenceIyMm4: section.iz * 1e12, resultant: b.direction === 'resultant',
  };
}

export type SizingRequest = { members: Array<Record<string, unknown>>; candidates: ReturnType<typeof sizingCandidates>; criteria: Record<string, unknown> };

/** The engine request, or the reason it cannot be made: a member without its data, a deflection not computed. */
export function sizingRequest(members: readonly SizingMemberInput[], criteria: ColdFormedSizingCriteria, placeholder: ColdFormedGeometry): SizingRequest | { refusal: 'memberData' | 'deflectionUnverified' } {
  const out: Array<Record<string, unknown>> = [];
  for (const m of members) {
    const req = cirsoc303Request({ ...m, geometry: placeholder });
    if (!req) return { refusal: 'memberData' };
    const { geometry: _g, ...member } = req.member;
    const deflection = criteria.deflection ? serviceDeflectionOf(m.deflection, m.section) : null;
    if (deflection === 'unverified') return { refusal: 'deflectionUnverified' };
    out.push({ member, demands: req.demands, ...(deflection ? { deflection } : {}) });
  }
  return {
    members: out,
    candidates: sizingCandidates(criteria.families),
    criteria: {
      rankBy: criteria.rankBy ?? 'weight',
      ...(criteria.target != null ? { target: criteria.target } : {}),
      ...(criteria.minDepthMm ? { minDepthMm: criteria.minDepthMm } : {}),
      ...(criteria.maxDepthMm ? { maxDepthMm: criteria.maxDepthMm } : {}),
      ...(criteria.maxFlangeMm ? { maxFlangeMm: criteria.maxFlangeMm } : {}),
      ...(criteria.minThicknessMm ? { minThicknessMm: criteria.minThicknessMm } : {}),
      pricePerKg: Object.fromEntries(Object.entries(criteria.pricePerKg ?? {}).filter(([, v]) => v != null && v > 0)),
    },
  };
}

export function runSizing(req: SizingRequest): ColdFormedSizingResult {
  return sizeCirsoc303Member(req) as ColdFormedSizingResult;
}

/** The same search in a worker, so the page keeps drawing; on this thread where there are no workers. */
export async function runSizingOffThread(req: SizingRequest): Promise<ColdFormedSizingResult> {
  try {
    return (await certifyCallInWorker('size_cirsoc303_member', [JSON.stringify(req)])) as ColdFormedSizingResult;
  } catch (e) {
    if (e instanceof PoolUnavailableError) return runSizing(req);
    throw new EngineCheckError('CIRSOC 303 sizing', e instanceof Error ? e.message : String(e));
  }
}

/** The catalogue profile of an alternative. */
export const profileOfAlternative = (a: Pick<SizingAlternative, 'name' | 'family'>): SteelProfile | undefined =>
  (PROFILE_FAMILIES[a.family] ?? []).find((p) => p.name === a.name);
