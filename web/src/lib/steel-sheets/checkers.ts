/**
 * One checker per sheet code, read into the same rows: every check of a member with its clause and
 * ratio, the one that governs, and the member's verdict. A check the code requires and the checker
 * did not make keeps the member from passing, whatever the ratio of the rest.
 */
import { searchOrder } from './built-up';
import type { CheckRow } from '../design-contract';
import type { EngineMessage } from '../codes/message';
import { statusOfRatio } from '../design-contract/status';
import { steelCheckRows } from '../engine/design/check-rows';
import { EC3_SHEET, IS800_SHEET, CE_STEEL_SHEET, NTC_STEEL_SHEET } from '../engine/design/other-codes/steel-codes';
import { IS800 } from '../engine/design/is800';
import { NTC_STEEL } from '../engine/design/ec3-national';
import { memberContexts, runOtherCode } from '../engine/design/other-codes/run';
import type { CheckKind, CheckReading, MemberContext, OtherCode, OtherCodeRow } from '../engine/design/other-codes/types';
import type { SteelSpec, SteelVerification } from '../engine/codes/argentina/cirsoc301';
import { staysAssumed, STAYS_REASON, type MemberFlanges } from '../engine/steel/flange-bracing';
import { I_FAMILIES, mayPass, type OptimiseMember } from '../engine/steel/profile-optimise';
import { amplifiedByCompression, checkSteelMember, deflectionStated, heldOnFirstOrder, withOwnDeflection } from '../engine/verification-service';
import { UNBOUNDED_DEFLECTION } from '../engine/steel/member-second-order';
import { resultsStore } from '../store/results.svelte';
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';
import { modelStore } from '../store/model.svelte';
import { verificationStore } from '../store/verification.svelte';
import { steelVerificationSteps } from '../store/steel-check';
import { candidateSection, membersFor, profileFields } from '../store/steel-optimise.svelte';
import { isColdFormedSection } from '../profiles/cold-formed-catalogue';
import { secondOrderForces, steelDemandBasis, heldRows, stabilityHold } from '../store/steel-demand-basis';
import { STEEL_SHEET_CODES, type SteelSheetCode } from './codes';
import { deflectionTrial, sheetDeflections, type MemberDeflection } from './deflection';
import { seismicReading, type SeismicTrial } from './seismic';
import { coldFormedGeometryOf, cirsoc303Rows, runCirsoc303, type ColdFormedGeometry } from '../engine/codes/argentina/cirsoc303';
import { COLD_FORMED_CODES, coldFormedCodeOf, type ColdFormedCode, type ColdFormedSteel } from '../engine/codes/cold-formed-codes';
import { serviceDemandBasis, transientCombinations } from '../store/service-demands';
import { COLD_FORMED_SIZING_FAMILIES, profileOfAlternative, runSizing, sizingRequest, type ColdFormedSizingCriteria, type ColdFormedSizingResult, type SizingMemberInput, type SizingRequest } from '../engine/codes/argentina/cirsoc303-sizing';

import { VERDICT_RANK, type MemberVerdict } from './verdict';
export { VERDICT_RANK, type MemberVerdict };

export interface SheetMember {
  elementId: number;
  rows: CheckRow[];
  /** The largest ratio of the checks made; null when none was. */
  ratio: number | null;
  verdict: MemberVerdict;
  governing?: CheckRow;
  /** Why the member was not checked, or what keeps it from passing (i18n keys). */
  reasonKeys: string[];
  /** The same reasons as messages, with the parameters they are written with, each once. */
  reasons: EngineMessage[];
  /** The engine's interval re-check enclosed the utilization below one: [lower, upper]. */
  proven?: { lower: number; upper: number };
}

/** How many of the worst members a candidate is tried on before the whole group. */
const SCREEN = 3;
/** How many members a search checks between two yields: a few ms each, so the page never waits long. */
const CHUNK = 2;

type Material = { fy?: number; e?: number; fu?: number };
/** Each member's own steel: a group, or a unified set, can mix grades. */
type Materials = ReadonlyMap<number, Material>;

/** The plastic bound of `profile-optimise.ts` on members of several grades: each grade on its own members. */
function mayPassEach(p: SteelProfile, members: readonly OptimiseMember[], materials: Materials): boolean {
  const byGrade = new Map<Material, OptimiseMember[]>();
  for (const m of members) { const g = materials.get(m.elementId); if (g) byGrade.set(g, [...(byGrade.get(g) ?? []), m]); }
  return [...byGrade].every(([g, ms]) => mayPass(p, ms, g));
}

type Section = import('../store/model.svelte').Section;
const coldFormedCandidates = new Map<string, Section>();

/**
 * The section a member would have with `profile`: its own when it already has that profile, else
 * the profile turned as its own is. A cold-formed one is read by CIRSOC 303 from its catalogue
 * fields alone, so it skips the canonical section, a mesh and a torsion solve per profile.
 */
function sectionFor(profile: SteelProfile, own: Section | undefined): Section {
  if (own && own.name === profile.name && own.profileFamily === profile.family && !own.drawn && !own.built && !own.composition && !own.declared) return own;
  const rotation = own?.rotation ?? 0;
  if (!isColdFormedSection({ name: profile.name, profileFamily: profile.family })) return candidateSection(profile, rotation);
  const key = `${profile.family}|${profile.name}|${rotation}`;
  let s = coldFormedCandidates.get(key);
  if (!s) coldFormedCandidates.set(key, (s = { id: -1, ...profileFields(profile), rotation } as Section));
  return s;
}

/** The results the sheet reads flag their moments as amplified by compression beyond a first-order reading: every steel member is held on them. */
export const amplifiedNow = () => amplifiedByCompression(steelDemandBasis().perCombo.values());

/** The demands carry the second-order effects: every combination solved by P-Delta, none flagged as first-order. */
const secondOrder = (amplified: boolean) => !amplified && secondOrderForces();

/** A profile whose member reaches its Euler load between its nodes is not a choice, whatever its other checks read. */
const trialOf = (m: SheetMember): Trial => ({ ratio: m.ratio ?? 0, verdict: m.reasonKeys.some((k) => k === UNBOUNDED_DEFLECTION) ? 'fail' : m.verdict });

/**
 * How `profile` does on `members`, each read as the sheet reads it (`steelMember`: the rows and
 * their verdict, a held check with its ratio), so a trial and the sheet agree on the same profile.
 */
function memberTrial(profile: SteelProfile, members: readonly OptimiseMember[], materials: Materials, screen: boolean, spec: ColdFormedSteel, amplified: boolean, deflections: ReadonlyMap<number, MemberDeflection>): Trial | null {
  let worst: Trial = { ratio: 0, verdict: 'ok' };
  for (const m of members) {
    const material = materials.get(m.elementId);
    if (!material) return null;
    const section = sectionFor(profile, modelStore.sections.get(modelStore.elements.get(m.elementId)?.sectionId ?? -1));
    const cf = coldFormedGeometryOf(section);
    if (cf) {
      const read = coldFormedMember(m, cf, material, spec, amplified, section);
      if (!read.rows.length) return null;
      worst = joinTrials(worst, trialOf(read));
      const d = deflectionTrial(deflections.get(m.elementId), section);
      if (d) worst = joinTrials(worst, d);
      continue;
    }
    if (spec === 'is800-2007') return null;
    const v = checkSteelMember(m.elementId, m.demand, section as never, material as never, m.lengths as never, m.segment, { screen, spec });
    if (!v) return null;
    const checked = heldOnFirstOrder(v, amplified);
    const read = withSeismic(steelMember(checked, spec), spec, { verification: checked, section, material, amplified, screen });
    worst = joinTrials(worst, trialOf(read));
    const d = deflectionTrial(deflections.get(m.elementId), section);
    if (d) worst = joinTrials(worst, d);
  }
  return worst;
}

/** How `profile` does over `members`, a chunk at a time; null when a chunk cannot be read. Stops at the first chunk over `target`. */
function* worstRatio(profile: SteelProfile, members: readonly OptimiseMember[], material: Materials, screen: boolean, spec: SteelSpec, amplified: boolean, deflections: ReadonlyMap<number, MemberDeflection>, target = 1): Generator<void, Trial | null> {
  let worst: Trial = { ratio: 0, verdict: 'ok' };
  for (let i = 0; i < members.length; i += CHUNK) {
    const t = memberTrial(profile, members.slice(i, i + CHUNK), material, screen, spec, amplified, deflections);
    if (!t) return null;
    worst = joinTrials(worst, t);
    if (worst.ratio > target || worst.verdict === 'fail') return worst;
    if (i + CHUNK < members.length) yield;
  }
  return worst;
}

/** How far a check has got: members done of the members it reads. */
export interface CheckProgress { done: number; total: number }

/** Members the engine checkers read per step. */
const ENGINE_STEP = 8;

/** How a group does with a profile: its largest ratio, and the worst verdict over its members. */
export interface Trial { ratio: number; verdict: MemberVerdict }

/**
 * A group read once for trying profiles on it: its members' demands and lengths, which no profile
 * changes. `run` tries a profile on the members `from` to `to`; `mayPass` is false for a profile
 * whose plastic resistance is already below a demand (`profile-optimise.ts`).
 */
export interface PreparedGroup {
  size: number;
  /** The members' element ids, in the order `run` counts them: members with nothing to check are left out. */
  ids: readonly number[];
  /** `screen`: without the engine gate, for a search that confirms what it keeps (`checkSteelMember`). */
  run(profile: SteelProfile, from: number, to: number, screen?: boolean): Trial | null;
  mayPass(profile: SteelProfile, from?: number, to?: number): boolean;
}

/** Two readings of parts of a group as one. */
export function joinTrials(a: Trial, b: Trial): Trial {
  return { ratio: Math.max(a.ratio, b.ratio), verdict: VERDICT_RANK[b.verdict] > VERDICT_RANK[a.verdict] ? b.verdict : a.verdict };
}

/** A profile on the whole of a prepared group. */
export function trialOn(g: PreparedGroup, profile: SteelProfile): Trial | null {
  return g.size ? g.run(profile, 0, g.size) : null;
}

export interface SheetChecker {
  code: SteelSheetCode;
  /** Each member's verdict against the analysis on hand. */
  check(ids: readonly number[]): Map<number, SheetMember>;
  /** The same a few members at a time, yielding how many of the model's members are done. */
  checkSteps(ids: readonly number[]): Generator<CheckProgress, Map<number, SheetMember>>;
  /** How the group would do with `profile` in place of its section, against the analysis on hand. */
  trial(ids: readonly number[], profile: SteelProfile): Trial | null;
  /** The group `ids`, in that order, read once for trying profiles on it; null when it cannot be. */
  prepare(ids: readonly number[]): PreparedGroup | null;
  /**
   * The lightest profile of `family` under which no member of the group fails, or null when there
   * is none. `worst`, the members by their current ratio, highest first, lets a candidate that
   * fails one of them be dropped before the whole group is checked with it.
   */
  lightest(ids: readonly number[], family: ProfileFamily, worst?: readonly number[], criteria?: ProposalCriteria): SteelProfile | null;
  /** The same search a step at a time: it yields after each piece of work, so a caller can let the page draw between them. It ends with the profile and how the whole group does with it. */
  search(ids: readonly number[], family: ProfileFamily, worst?: readonly number[], criteria?: ProposalCriteria): Generator<void, { profile: SteelProfile; trial: Trial } | null>;
}

/**
 * What a proposed profile must meet besides passing: a ratio no higher than `target` (≤ 1), a depth
 * no greater than `maxDepth`, mm, and a weight no less than `minWeight`, kg/m (`floorOf`).
 */
export interface ProposalCriteria { target?: number; maxDepth?: number; minWeight?: number; builtUp?: boolean; gapMm?: number }

export const targetOf = (c?: ProposalCriteria) => Math.min(c?.target ?? 1, 1);
export const fits = (p: SteelProfile, c?: ProposalCriteria) => !(c?.maxDepth && c.maxDepth > 0 && p.h > c.maxDepth) && !(c?.minWeight && p.weight < c.minWeight - 1e-9);

/** Run a search to its end. */
export function drain<T>(it: Generator<unknown, T>): T {
  for (let r = it.next(); ; r = it.next()) if (r.done) return r.value;
}

const worstRow = (rows: readonly CheckRow[]): CheckRow | undefined =>
  rows.reduce<CheckRow | undefined>((w, r) => (r.ratio !== null && (!w || w.ratio === null || r.ratio > w.ratio) ? r : w), undefined);

/** A member's verdict from its rows: a failing row fails it, a row not evaluated leaves it incomplete. */
export function memberOf(elementId: number, rows: CheckRow[], reasonKeys: string[] = [], messages?: readonly EngineMessage[]): SheetMember {
  const governing = worstRow(rows);
  const ratio = governing?.ratio ?? null;
  const verdict: MemberVerdict = rows.some((r) => r.status === 'fail') || (ratio !== null && ratio > 1) ? 'fail'
    : rows.length === 0 ? 'skipped'
    : rows.some((r) => r.status === 'unsupported' || r.status === 'notVerified') || reasonKeys.length > 0 ? 'incomplete'
    : 'ok';
  const seen = new Set<string>();
  const reasons = (messages ?? reasonKeys.map((key): EngineMessage => ({ key }))).filter((m) => { const k = `${m.key}|${JSON.stringify(m.params ?? {})}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { elementId, rows, ratio, verdict, ...(governing ? { governing } : {}), reasonKeys: [...new Set(reasonKeys)], reasons };
}

/**
 * A member with its deflection row beside its strength rows. A member the code could not check
 * stays skipped unless its deflection fails.
 */
export function withDeflection(m: SheetMember, d: MemberDeflection | undefined): SheetMember {
  if (!d) return m;
  const rows = [...m.rows, d.row];
  const merged = memberOf(m.elementId, rows, [...m.reasonKeys, ...(d.unverified ? [d.unverified.key] : [])], [...m.reasons, ...(d.unverified ? [d.unverified] : [])]);
  if (m.verdict === 'skipped' && merged.verdict !== 'fail') return { ...m, rows };
  return m.proven && d.row.status !== 'fail' ? { ...merged, proven: m.proven } : merged;
}

/** An Argentine sheet's member with the rows of the seismic system the project declares (INPRES-CIRSOC 103 Parte IV). */
function withSeismic(m: SheetMember, spec: SteelSpec, trial: SeismicTrial): SheetMember {
  const s = spec === 'cirsoc301-2018' ? seismicReading(m.elementId, trial) : null;
  if (!s) return m;
  const merged = memberOf(m.elementId, [...m.rows, ...s.rows], [...m.reasonKeys, ...s.reasons.map((x) => x.key)], [...m.reasons, ...s.reasons]);
  return m.proven && merged.verdict === 'ok' ? { ...merged, proven: m.proven } : merged;
}

const readsService = (spec: string) => { const c = coldFormedCodeOf(spec); return !!c && COLD_FORMED_CODES[c].workingStress === true; };
const coldFormedBasis = (spec: string) => (readsService(spec) ? serviceDemandBasis() : steelDemandBasis());
const transientFor = (code: ColdFormedCode) => (COLD_FORMED_CODES[code].workingStress ? transientCombinations() : undefined);

/** The member's forces with the moments its own deflection adds, where the specification reads second-order ones: IS 801 divides by 1 − fa/F′e itself. */
function coldFormedDemand(m: OptimiseMember, geometry: ColdFormedGeometry, section: Section, material: Material, code: ColdFormedCode, amplified: boolean): Pick<OptimiseMember, 'demand'> & { bent?: ReturnType<typeof withOwnDeflection>['bent'] } {
  if (!secondOrder(amplified) || COLD_FORMED_CODES[code].workingStress || !material.e) return { demand: m.demand };
  const lengths = m.lengths as { L: number; Lb: number; Lx?: number; Ly?: number };
  return withOwnDeflection(m.demand, { ...lengths, Ly: lengths.Ly ?? lengths.Lb }, { ...section, shape: geometry.shape, h: geometry.h / 1000, b: geometry.b / 1000, t: geometry.t / 1000, c: geometry.d / 1000 }, material.e);
}

/**
 * A cold-formed member under the specification that goes with the sheet's steel code
 * (`cold-formed-codes.ts`). Under a code without one the member is reported not checked.
 */
export function coldFormedMember(m: OptimiseMember, geometry: ColdFormedGeometry, material: Material, spec: ColdFormedSteel, amplified: boolean, section: Section): SheetMember {
  const code = coldFormedCodeOf(spec);
  if (!code) return memberOf(m.elementId, [], ['steelSheet.reason.coldFormedCode']);
  const declarations = modelStore.elements.get(m.elementId)?.coldFormed;
  const own = coldFormedDemand(m, geometry, section, material, code, amplified);
  const r = runCirsoc303({ code, elementId: m.elementId, geometry, material, lengths: m.lengths as never, demand: own.demand, declarations, secondOrder: secondOrder(amplified), transient: transientFor(code) });
  if (!r) return memberOf(m.elementId, [], ['steelSheet.reason.noCheck']);
  if (r.refused) return memberOf(m.elementId, [], [r.refused.key], [r.refused]);
  const stated = own.bent && deflectionStated(own.bent);
  const rows = cirsoc303Rows(r, code).map((row) => (stated && row.titleKey?.endsWith('.interaction') ? { ...row, derivationMessages: [...(row.derivationMessages ?? []), stated] } : row));
  const held = r.checks.filter((c) => c.notEvaluated && (c.ratio === null || !Number.isFinite(c.ratio))).map((c) => c.notEvaluated!);
  if (own.bent?.unbounded) held.push({ key: UNBOUNDED_DEFLECTION });
  if (staysAssumed((m.lengths as { flanges?: MemberFlanges }).flanges)) held.push({ key: STAYS_REASON });
  return memberOf(m.elementId, rows, held.map((h) => h.key), held);
}

/** The engine's sizing request for the cold-formed members `ids`, which share one section, read as the sheet reads them. */
export function coldFormedSizingRequest(ids: readonly number[], criteria: ColdFormedSizingCriteria, spec: string): SizingRequest | { refusal: 'notReadable' | 'memberData' | 'deflectionUnverified' } {
  const live = ids.filter((id) => modelStore.elements.has(id));
  const section = modelStore.sections.get(modelStore.elements.get(live[0] ?? -1)?.sectionId ?? -1), geometry = coldFormedGeometryOf(section);
  const code = coldFormedCodeOf(spec);
  if (!geometry || !code || !resultsStore.results3D || coldFormedBasis(spec).withheld) return { refusal: 'notReadable' };
  const { members, materialOf } = membersFor(live, coldFormedBasis(spec));
  if (members.length !== live.length || !members.every((m) => materialOf.has(m.elementId))) return { refusal: 'memberData' };
  const deflections = sheetDeflections(live);
  const secondOrderDemands = secondOrder(amplifiedNow());
  const inputs: SizingMemberInput[] = members.map((m) => {
    const declarations = modelStore.elements.get(m.elementId)?.coldFormed;
    const deflection = deflections.get(m.elementId), material = materialOf.get(m.elementId)!;
    return {
      code, elementId: m.elementId, material, lengths: m.lengths as SizingMemberInput['lengths'], demand: m.demand, secondOrder: secondOrderDemands, transient: transientFor(code),
      ...(declarations ? { declarations } : {}),
      ...(deflection ? { deflection } : {}),
    };
  });
  return sizingRequest(inputs, criteria, geometry);
}

/** A member from the app's own verification (CIRSOC 301-2018, or AISC 360-22 through the same checker). */
export function steelMember(v: SteelVerification, spec?: SteelSpec): SheetMember {
  const rows = steelCheckRows(v, spec);
  const held = (v.notEvaluated ?? []).map((n) => n.key);
  const m = v.overallStatus === 'held' && held.length === 0 ? memberOf(v.elementId, rows, ['steelSheet.reason.held'])
    : memberOf(v.elementId, rows, held, (v.notEvaluated ?? []).map((n) => ({ key: n.key, ...(n.params ? { params: n.params } : {}) })));
  const rc = (v as { engineRecheck?: { certified: boolean; certifiedOk: boolean; utilizationLower?: number; utilizationUpper?: number } }).engineRecheck;
  return rc?.certified && rc.certifiedOk && rc.utilizationLower !== undefined && rc.utilizationUpper !== undefined
    ? { ...m, proven: { lower: rc.utilizationLower, upper: rc.utilizationUpper } } : m;
}

const isColdFormedMember = (id: number) => coldFormedGeometryOf(modelStore.sections.get(modelStore.elements.get(id)?.sectionId ?? -1)) !== null;

/** The cold-formed members `ids` under the specification that goes with `spec`, on the demands it reads. */
function coldFormedMembers(ids: readonly number[], spec: ColdFormedSteel): Map<number, SheetMember> {
  const out = new Map<number, SheetMember>();
  if (!ids.length) return out;
  const basis = coldFormedBasis(spec);
  if (basis.withheld) return new Map(ids.map((id) => [id, memberOf(id, [], [basis.withheld!])]));
  const { members, materialOf } = membersFor(ids, basis);
  const amplified = amplifiedNow();
  for (const m of members) {
    const section = modelStore.sections.get(modelStore.elements.get(m.elementId)?.sectionId ?? -1), g = coldFormedGeometryOf(section);
    const material = materialOf.get(m.elementId);
    if (g && section && material) out.set(m.elementId, coldFormedMember(m, g, material, spec, amplified, section));
  }
  for (const id of ids) if (!out.has(id)) out.set(id, memberOf(id, [], ['steelSheet.reason.noCheck']));
  return out;
}

function* searchColdFormed(ids: readonly number[], family: ProfileFamily, criteria: Parameters<SheetChecker['search']>[3], spec: ColdFormedSteel): Generator<void, { profile: SteelProfile; trial: Trial } | null> {
  if (!coldFormedCodeOf(spec)) return null;
  const { members, materialOf } = membersFor(ids, coldFormedBasis(spec));
  const target = targetOf(criteria);
  const req = coldFormedSizingRequest(ids, { families: [family, ...COLD_FORMED_SIZING_FAMILIES.filter((f) => f !== family)], rankBy: 'weight', target, maxDepthMm: criteria?.maxDepth, deflection: true }, spec);
  if ('refusal' in req) return null;
  yield;
  const passing = runSizing(req).alternatives.filter((a) => a.status === 'passes' && (a.mass ?? 0) >= (criteria?.minWeight ?? 0) - 1e-9);
  const deflections = sheetDeflections(ids);
  for (const pick of [...passing.filter((a) => a.family === family), ...passing.filter((a) => a.family !== family)]) {
    const profile = profileOfAlternative(pick);
    const trial = profile ? memberTrial(profile, members, materialOf, false, spec, amplifiedNow(), deflections) : null;
    if (profile && trial && trial.ratio <= target && trial.verdict !== 'fail') return { profile, trial };
    yield;
  }
  return null;
}

/**
 * The alternatives of a sizing whose members are compressed and bent, each passing one read again
 * with its own stiffness: the engine sizes on the moments of the straight member, which leaves out
 * no section that passes, and each one adds its own with its deflection.
 */
export function* readOnOwnStiffness(result: ColdFormedSizingResult, ids: readonly number[], criteria: ColdFormedSizingCriteria, spec: string): Generator<void, ColdFormedSizingResult> {
  const { members, materialOf } = membersFor(ids, coldFormedBasis(spec));
  const compressed = members.filter((m) => m.demand.Nc > 0);
  if (!compressed.length || !secondOrder(amplifiedNow()) || readsService(spec)) return result;
  const deflections = sheetDeflections(ids), target = criteria.target ?? 1, alternatives: ColdFormedSizingResult['alternatives'] = [];
  for (const a of result.alternatives) {
    const profile = a.status === 'passes' ? profileOfAlternative(a) : undefined;
    const trial = profile && memberTrial(profile, compressed, materialOf, false, spec as ColdFormedSteel, amplifiedNow(), deflections);
    alternatives.push(!trial ? a : { ...a, ratio: trial.ratio, ...(trial.ratio > target || trial.verdict === 'fail' ? { status: 'fails' as const } : {}) });
    if (profile) yield;
  }
  const passing = alternatives.filter((a) => a.status === 'passes');
  return { ...result, alternatives: [...passing, ...alternatives.filter((a) => a.status !== 'passes')], chosen: passing[0]?.name };
}

const isColdFormedProfile = (p: SteelProfile) => COLD_FORMED_SIZING_FAMILIES.includes(p.family as ProfileFamily);

/** `base` for the members it reads, and the cold-formed specification that goes with `spec` for the rest. */
function withColdFormed(base: SheetChecker, spec: ColdFormedSteel): SheetChecker {
  return {
    ...base,
    check(ids) { return drain(this.checkSteps(ids)); },
    *checkSteps(ids) {
      const cold = ids.filter(isColdFormedMember);
      const coldSet = new Set(cold);
      const out = yield* base.checkSteps(ids.filter((id) => !coldSet.has(id)));
      for (const [id, m] of coldFormedMembers(cold, spec)) out.set(id, m);
      return out;
    },
    trial(ids, profile) {
      const g = this.prepare(ids);
      return g ? trialOn(g, profile) : null;
    },
    prepare(ids) {
      const hot = base.prepare(ids);
      let bound: { members: OptimiseMember[]; materialOf: Materials; amplified: boolean; deflections: ReadonlyMap<number, MemberDeflection> } | null = null;
      const cold = () => {
        if (bound) return bound;
        const at = new Map<number, OptimiseMember>();
        const read = membersFor(ids, coldFormedBasis(spec));
        for (const m of read.members) at.set(m.elementId, m);
        const order = hot?.ids ?? ids;
        return (bound = { members: order.flatMap((id) => at.get(id) ?? []), materialOf: read.materialOf, amplified: amplifiedNow(), deflections: sheetDeflections(ids) });
      };
      return hot && {
        ...hot,
        run(profile, from, to, screen = false) {
          if (!isColdFormedProfile(profile)) return hot.run(profile, from, to, screen);
          if (coldFormedBasis(spec).withheld) return null;
          const c = cold();
          return c.members.length === hot.size ? memberTrial(profile, c.members.slice(from, to), c.materialOf, screen, spec, c.amplified, c.deflections) : null;
        },
      };
    },
    lightest(ids, family, worst, criteria) { return drain(this.search(ids, family, worst, criteria))?.profile ?? null; },
    *search(ids, family, worst, criteria) {
      if (COLD_FORMED_SIZING_FAMILIES.includes(family)) return yield* searchColdFormed(ids, family, criteria, spec);
      return yield* base.search(ids, family, worst, criteria);
    },
  };
}

/**
 * The app's own member checker under `spec`: shapes, held readings, engine gate and the working
 * line by line. CIRSOC's run is the one the design table and the 3D view read, so it is published.
 */
function appChecker(code: SteelSheetCode, spec: SteelSpec): SheetChecker {
  return {
    code,
    check(ids) { return drain(this.checkSteps(ids)); },
    *checkSteps(ids) {
      const out = new Map<number, SheetMember>();
      const run = yield* steelVerificationSteps(spec);
      if (spec === 'cirsoc301-2018' && Array.isArray(run)) verificationStore.setSteel(run);
      const byId: ReadonlyMap<number, SteelVerification> = new Map((Array.isArray(run) ? run : []).map((v) => [v.elementId, v]));
      const cold = ids.filter(isColdFormedMember);
      const coldSet = new Set(cold);
      for (const id of ids) {
        if (coldSet.has(id)) continue;
        const v = byId.get(id);
        const e = modelStore.elements.get(id), section = modelStore.sections.get(e?.sectionId ?? -1), material = modelStore.materials.get(e?.materialId ?? -1);
        out.set(id, v && section && material ? withSeismic(steelMember(v, spec), spec, { verification: v, section, material, amplified: amplifiedNow() }) : memberOf(id, [], ['steelSheet.reason.noCheck']));
      }
      for (const [id, m] of coldFormedMembers(cold, spec)) out.set(id, m);
      return out;
    },
    trial(ids, profile) {
      const g = this.prepare(ids);
      return g ? trialOn(g, profile) : null;
    },
    prepare(ids) {
      const { members, materialOf } = membersFor(ids);
      if (!members.length || !members.every((m) => materialOf.has(m.elementId))) return null;
      const amplified = amplifiedNow();
      const deflections = sheetDeflections(ids);
      return {
        size: members.length,
        ids: members.map((m) => m.elementId),
        run: (profile, from, to, screen = false) => memberTrial(profile, members.slice(from, to), materialOf, screen, spec, amplified, deflections),
        mayPass: (p, from = 0, to = members.length) => !I_FAMILIES.includes(p.family as ProfileFamily) || mayPassEach(p, members.slice(from, to), materialOf),
      };
    },
    lightest(ids, family, worst, criteria) { return drain(this.search(ids, family, worst, criteria))?.profile ?? null; },
    *search(ids, family, worst, criteria) {
      const { members, materialOf } = membersFor(ids);
      if (!members.length || !members.every((m) => materialOf.has(m.elementId))) return null;
      const material = materialOf;
      const amplified = amplifiedNow();
      const deflections = sheetDeflections(ids);
      const target = targetOf(criteria);
      if (COLD_FORMED_SIZING_FAMILIES.includes(family)) return yield* searchColdFormed(ids, family, criteria, spec);
      const head = new Set((worst ?? []).slice(0, SCREEN));
      const few = members.filter((m) => head.has(m.elementId));
      for (const p of searchOrder(family, criteria)) {
        if (!fits(p, criteria) || (I_FAMILIES.includes(family) && !mayPassEach(p, members, material))) continue;
        yield;
        if (few.length && few.length < members.length) {
          const quick = memberTrial(p, few, material, true, spec, amplified, deflections);
          if (!quick || quick.ratio > target || quick.verdict === 'fail') continue;
        }
        const screen = yield* worstRatio(p, members, material, true, spec, amplified, deflections, target);
        if (screen === null || screen.ratio > target || screen.verdict === 'fail') continue;
        const v = yield* worstRatio(p, members, material, false, spec, amplified, deflections, target);
        if (v !== null && v.ratio <= target && v.verdict !== 'fail') return { profile: p, trial: v };
      }
      return null;
    },
  };
}

const ADDED: ReadonlySet<string> = new Set([(c: string) => c, IS800.clause, NTC_STEEL.clause].flatMap((clause) => ['6.3.1.4', '6.3.4'].map(clause)));

const CHECK_TITLES: Record<CheckKind, string> = {
  tension: 'Tension', compression: 'Compression', flexureStrong: 'Flexure, strong axis', flexureWeak: 'Flexure, weak axis',
  flexure: 'Flexure', shear: 'Shear', interaction: 'Axial and flexure', noTensionSteel: 'Tension steel', lateralTorsional: 'Lateral-torsional buckling',
};

/**
 * A code checked through the engine's checkers: its parts as rows, each against the worst demand
 * read. A row a flag of the demand disables (`OtherCode.disables`) is not evaluated, whatever its ratio.
 */
export function otherCodeMember(code: SteelSheetCode, row: OtherCodeRow, disables?: OtherCode['disables']): SheetMember {
  if (row.status === 'skipped') return memberOf(row.elementId, [], [row.reasonKey]);
  const info = STEEL_SHEET_CODES[code];
  const r = row.reading;
  const at = { combination: row.comboName, location: `x = ${row.stationX.toFixed(2)} m` };
  const fromPart = (p: NonNullable<CheckReading['parts']>[number]): CheckRow => ({
    code: info.regulation, edition: info.edition, clause: p.clause, title: CHECK_TITLES[p.kind], titleKey: `steelSheet.check.${p.kind}`,
    inputs: [], ratio: p.ratio, status: statusOfRatio(p.ratio), ...at, ...(p.steps?.length ? { derivationMessages: p.steps as never } : {}), ...(p.mode ? { bucklingMode: p.mode } : {}),
  });
  const parts = r.parts?.length ? r.parts : [{ kind: 'interaction' as CheckKind, clause: r.clause ?? '', ratio: r.ratio }];
  // A traced checker gives its rows; a resistance the adapter adds beside it (EC3 6.3.1.4, 6.3.4) joins them.
  const read: CheckRow[] = r.rows
    ? [...r.rows.map((x) => ({ ...x, ...at })), ...parts.filter((p) => !r.rows!.some((x) => x.clause === p.clause) && ADDED.has(p.clause)).map(fromPart)]
    : parts.map(fromPart);
  const off = new Set(r.unevaluated.flatMap((k) => disables?.[k] ?? []));
  const isOff = (x: CheckRow) => off.has(x.titleKey?.replace('steelSheet.check.', '') as CheckKind) || r.unevaluated.some((u) => u.startsWith(`${x.title} `));
  const rows = read.map((x): CheckRow => (isOff(x) ? { ...x, ratio: null, status: 'unsupported' } : x));
  return memberOf(row.elementId, rows, r.unevaluated.map((u) => (u === STAYS_REASON ? u : `steelSheet.unevaluated::${u}`)));
}

function contextsFor(ids: readonly number[]): MemberContext[] {
  const { perCombo, combinations } = steelDemandBasis();
  return memberContexts(modelStore.model as never, perCombo, combinations, ids);
}

function engineChecker(code: SteelSheetCode, other: OtherCode): SheetChecker {
  return {
    code,
    check(ids) { return drain(this.checkSteps(ids)); },
    *checkSteps(ids) {
      const out = new Map<number, SheetMember>();
      yield { done: 0, total: ids.length };
      for (let i = 0; i < ids.length; i += ENGINE_STEP) {
        const these = ids.slice(i, i + ENGINE_STEP);
        const run = runOtherCode(other, contextsFor(these));
        for (const row of run.rows) out.set(row.elementId, otherCodeMember(code, row, other.disables));
        for (const id of these) if (!out.has(id)) out.set(id, memberOf(id, [], [run.errorKey ?? 'steelSheet.reason.noCheck']));
        yield { done: Math.min(i + ENGINE_STEP, ids.length), total: ids.length };
      }
      return out;
    },
    trial(ids, profile) {
      const g = this.prepare(ids);
      return g ? trialOn(g, profile) : null;
    },
    prepare(ids) {
      const all = contextsFor(ids);
      const at = new Map(all.map((c) => [c.elementId, c]));
      const order = ids.filter((id) => at.has(id));
      if (order.length === 0) return null;
      const deflections = sheetDeflections(order);
      // A run validates its demands against the members it was built for, so each stretch has contexts of its own.
      const stretches = new Map<string, MemberContext[]>([[`0|${order.length}`, order.map((id) => at.get(id)!)]]);
      const contextsOf = (from: number, to: number): MemberContext[] => {
        const key = `${from}|${Math.min(to, order.length)}`;
        let c = stretches.get(key);
        if (!c) { c = contextsFor(order.slice(from, to)); stretches.set(key, c); }
        return c;
      };
      let bound: ReturnType<typeof membersFor> | null = null;
      return {
        size: order.length,
        ids: order,
        run(profile, from, to) {
          const ctxs = contextsOf(from, to).map((c) => ({ ...c, section: { ...sectionFor(profile, c.section), id: c.section.id } }));
          const run = runOtherCode(other, ctxs as never);
          let ratio = 0;
          let verdict: MemberVerdict = 'ok';
          const sections = new Map(ctxs.map((c) => [c.elementId, c.section]));
          for (const row of run.rows) {
            const m = otherCodeMember(code, row, other.disables);
            const d = deflectionTrial(deflections.get(row.elementId), sections.get(row.elementId)!);
            const v = d && VERDICT_RANK[d.verdict] > VERDICT_RANK[m.verdict] ? d.verdict : m.verdict;
            if (VERDICT_RANK[v] > VERDICT_RANK[verdict]) verdict = v;
            ratio = Math.max(ratio, m.ratio ?? 0, d?.ratio ?? 0);
          }
          return run.errorKey ? null : { ratio, verdict };
        },
        mayPass(p, from = 0, to = order.length) {
          if (!I_FAMILIES.includes(p.family as ProfileFamily)) return true;
          bound ??= membersFor(order);
          const these = new Set(order.slice(from, to));
          return mayPassEach(p, bound.members.filter((m) => these.has(m.elementId)), bound.materialOf);
        },
      };
    },
    lightest(ids, family, worst, criteria) { return drain(this.search(ids, family, worst, criteria))?.profile ?? null; },
    *search(ids, family, worst, criteria) {
      const inGroup = new Set(ids);
      const few = (worst ?? []).slice(0, SCREEN).filter((id) => inGroup.has(id));
      const head = new Set(few);
      const g = this.prepare([...few, ...ids.filter((id) => !head.has(id))]);
      if (!g) return null;
      const target = targetOf(criteria);
      const over = (t: Trial | null | undefined) => !t || t.verdict === 'fail' || t.ratio > target;
      for (const p of searchOrder(family, criteria)) {
        if (!fits(p, criteria) || !g.mayPass(p)) continue;
        yield;
        if (few.length && few.length < g.size && over(g.run(p, 0, few.length))) continue;
        let verdict: MemberVerdict | null = 'ok';
        let read: Trial = { ratio: 0, verdict: 'ok' };
        for (let i = 0; i < g.size && verdict !== null && verdict !== 'fail'; i += CHUNK) {
          if (i) yield;
          const t = g.run(p, i, i + CHUNK);
          if (t) read = joinTrials(read, t);
          const v = !t || t.verdict === 'skipped' ? null : t.ratio > target ? 'fail' : t.verdict;
          verdict = v === null ? null : VERDICT_RANK[v] > VERDICT_RANK[verdict!] ? v : verdict;
        }
        if (verdict === 'ok' || verdict === 'incomplete') return { profile: p, trial: read };
      }
      return null;
    },
  };
}

const CHECKERS: Record<SteelSheetCode, SheetChecker> = {
  'cirsoc301-2018': appChecker('cirsoc301-2018', 'cirsoc301-2018'),
  'aisc360-22': appChecker('aisc360-22', 'aisc360-22'),
  'en1993-1-1': engineChecker('en1993-1-1', EC3_SHEET),
  'nsr10-f2': appChecker('nsr10-f2', 'nsr10-f2'),
  'is800-2007': withColdFormed(engineChecker('is800-2007', IS800_SHEET), 'is800-2007'),
  'nbr8800-2024': appChecker('nbr8800-2024', 'nbr8800-2024'),
  'nbr8800-2008': appChecker('nbr8800-2008', 'nbr8800-2008'),
  'e090-2006': appChecker('e090-2006', 'e090-2006'),
  'nch427-2016': appChecker('nch427-2016', 'nch427-2016'),
  'ntc-acero-2023': appChecker('ntc-acero-2023', 'ntc-acero-2023'),
  'bnbc2020-steel': appChecker('bnbc2020-steel', 'bnbc2020-steel'),
  'nec15-steel': appChecker('nec15-steel', 'nec15-steel'),
  'cythye-2018': appChecker('cythye-2018', 'cythye-2018'),
  'sni1729-2020': appChecker('sni1729-2020', 'sni1729-2020'),
  'ce2021-steel': engineChecker('ce2021-steel', CE_STEEL_SHEET),
  'ntc2018-steel': engineChecker('ntc2018-steel', NTC_STEEL_SHEET),
};

/** `base` under NBR 8800: while its stability analysis has combinations without equilibrium no member verifies and no profile is tried. */
function withStability(base: SheetChecker): SheetChecker {
  const held: SheetChecker = {
    ...base,
    check: (ids) => drain(held.checkSteps(ids)),
    *checkSteps(ids) {
      const out = yield* base.checkSteps(ids), why = stabilityHold();
      if (why) for (const [id, m] of out) out.set(id, memberOf(id, heldRows(m.rows, why), [...m.reasonKeys, why.key], [...m.reasons, why]));
      return out;
    },
    trial: (ids, profile) => (stabilityHold() ? null : base.trial(ids, profile)),
    prepare: (ids) => (stabilityHold() ? null : base.prepare(ids)),
    lightest: (ids, family, worst, criteria) => (stabilityHold() ? null : base.lightest(ids, family, worst, criteria)),
    *search(ids, family, worst, criteria) { return stabilityHold() ? null : yield* base.search(ids, family, worst, criteria); },
  };
  return held;
}

const NBR_8800 = withStability(CHECKERS['nbr8800-2024']);
export const checkerFor = (code: SteelSheetCode): SheetChecker => (code === 'nbr8800-2024' ? NBR_8800 : CHECKERS[code]);
