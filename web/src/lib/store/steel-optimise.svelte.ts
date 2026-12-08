import { isPair } from '../steel-sheets/built-up';
import { toSectionFields } from '../section/section-choice';
import { completeResultDemands } from '../engine/result-demand-gate';
/**
 * Lightest passing steel profiles: propose against the analysis on hand, write them to the
 * model, and say plainly whether they still hold after the model is solved again.
 *
 * ── The three states ──────────────────────────────────────────────
 *
 *   · PROPOSED — `run()` checked every catalogue candidate against the current demands
 *     (`engine/steel/profile-optimise.ts`). Nothing in the model has changed.
 *   · APPLIED, NOT RE-VERIFIED — `apply()` wrote the picks. Writing a section is an edit, so the
 *     results on hand are retired as for any edit; the picks were made against forces that no
 *     longer exist, and the panel says so instead of showing them as verified.
 *   · RE-VERIFIED — after a new solve, `recheck()` runs each applied profile against the new
 *     demands and the search again. Each row then HOLDS (it passes and nothing lighter does),
 *     could go LIGHTER, or FAILS NOW. All rows holding is convergence, and it is shown as such;
 *     anything else is shown as it is, one pass at a time, never iterated behind the user's back.
 */
import { isEngineError, isEngineUnavailable, engineFailureText } from '../engine/engine-unavailable';
import { modelStore, type Section } from './model.svelte';
import { resultsStore } from './results.svelte';
import { designCombinationsWithheld, stationDemandBasis } from './active-results';
import { computeStationDemands, steelDemandOf, steelMemberLengths, steelSegmentDiagram } from '../engine/verification-service';
import { steelLengths } from '../engine/steel/flange-bracing';
import { memberEndsFor } from '../engine/steel/tension-connection';
import { withTypicalAngle, withTypicalEnds } from '../engine/steel/typical-ends';
import { lightestPassing, seriesVerdicts, verdictFor, type OptimiseMember, type OptimiseResult, type CandidateVerdict, type OptimiseCriteria } from '../engine/steel/profile-optimise';
import { deflectionChecks } from './serviceability';
import { caseSumRefusalText, type CaseSumRefusal } from './case-sum';
import { ALL_PROFILES, profileToSectionFull, type ProfileFamily, type SteelProfile } from '../data/steel-profiles';
import type { AnalysisResults3D } from '../engine/types-3d';
import { isDesignedMember, maskAxialDemand } from '../engine/design/behaviour-demands';
import { isVariableMember } from '../section/variable';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { resolveOnCreate } from './canonical-sections';
import { steelCheckerFor } from '../engine/steel/member-checkers';

export type OptimiseScope = 'section' | 'member' | 'group';

/** What the user asks of the search, beyond passing the strength check. */
export interface OptimiseSettings {
  families?: ProfileFamily[];
  hMinMm?: number;
  hMaxMm?: number;
  bMaxMm?: number;
  target?: number;
  /** Also keep each member's deflection within its rule, estimated from the analysis on hand. */
  deflection?: boolean;
}

/** The deflection criterion for a group's members: each one's deflection now, its limit and its inertias. */
function deflectionCriterion(ids: readonly number[]): OptimiseCriteria['deflection'] | { refusal: CaseSumRefusal } {
  const run = deflectionChecks(ids);
  const refusal = ids.map((id) => run.unverified.get(id)).find((x) => x);
  if (refusal) return { refusal };
  const out: Array<NonNullable<OptimiseCriteria['deflection']>[number]> = [];
  for (const [id, row] of run.rows) {
    const sec = modelStore.sections.get(modelStore.elements.get(id)?.sectionId ?? -1);
    if (!sec?.iy || !sec.iz) {
      if (ids.includes(id)) return { refusal: { kind: 'unread', cases: [row.deflection.setName].filter(Boolean) } };
      continue;
    }
    out.push({ elementId: id, v: row.deflection.maxV, w: row.deflection.maxW, direction: row.rule.direction, limit: row.check.limit, iy: sec.iy, iz: sec.iz });
  }
  return out;
}

/** Candidates checked as the section engine resolves them, at the orientation of the section they replace. */
function withResolvedSections(c: OptimiseCriteria, sectionId: number): OptimiseCriteria {
  const rotation = modelStore.sections.get(sectionId)?.rotation ?? 0;
  return { ...c, sectionOf: (p) => candidateSection(p, rotation) as never };
}

function criteriaFor(settings: OptimiseSettings, ids: readonly number[]): OptimiseCriteria | { refusal: CaseSumRefusal } {
  const deflection = settings.deflection ? deflectionCriterion(ids) : undefined;
  if (deflection && 'refusal' in deflection) return deflection;
  return {
    ...(settings.families?.length ? { families: settings.families } : {}),
    ...(settings.hMinMm != null ? { hMinMm: settings.hMinMm } : {}),
    ...(settings.hMaxMm != null ? { hMaxMm: settings.hMaxMm } : {}),
    ...(settings.bMaxMm != null ? { bMaxMm: settings.bMaxMm } : {}),
    ...(settings.target != null ? { target: settings.target } : {}),
    ...(deflection ? { deflection } : {}),
  };
}

export interface OptimiseRow {
  key: string;
  scope: OptimiseScope;
  /** The group's name, for a group row. */
  groupName?: string;
  sectionId: number;
  elementIds: number[];
  family: ProfileFamily;
  currentName: string;
  current: CandidateVerdict | null;
  result: OptimiseResult;
  /** At least one member needs the proposed profile, even if the heaviest already has it. */
  changes: boolean;
}

export type RecheckStatus = 'holds' | 'lighter' | 'failsNow' | 'unchecked';

export interface AppliedRow { key: string; scope: OptimiseScope; profileName: string; elementIds: number[]; status: RecheckStatus; now?: OptimiseResult; nowRatio?: number }

const byName = new Map(ALL_PROFILES.map((p) => [p.name, p]));

/**
 * A section that is exactly one catalogue profile — the only kind this search can replace. A
 * declared section (its own properties under a catalogue-looking name), a drawn one or a built-up
 * one is not, whatever its name.
 */
/** A generator's section of one profile on its own: the catalogue profile, written as a composition. */
function singleProfile(sec: { name: string; composition?: unknown }): boolean {
  const c = sec.composition as { profileName?: string; arrangement?: string; gapMm?: number } | undefined;
  return !!c && c.arrangement === 'single' && !c.gapMm && c.profileName === sec.name;
}

export function catalogueProfileOf(sec: { name: string; profileFamily?: string; composition?: unknown; declared?: boolean; drawn?: unknown; built?: unknown } | undefined): SteelProfile | null {
  if (!sec || (sec.composition && !singleProfile(sec)) || sec.declared || sec.drawn || sec.built) return null;
  const p = byName.get(sec.name);
  return p && (!sec.profileFamily || sec.profileFamily === p.family) ? p : null;
}

export function steelDemandsWithheld() {
  return stationDemandBasis().withheld;
}

/** The demands, lengths and material of the steel members in `ids`, against the analysis on hand. */
export function membersFor(ids: readonly number[]): { members: OptimiseMember[]; materialOf: Map<number, { fy?: number; e?: number; fu?: number }> } {
  const md = { elements: modelStore.elements, nodes: modelStore.nodes, sections: modelStore.sections, materials: modelStore.materials, supports: modelStore.supports };
  const { perCombo, combinations: combos } = stationDemandBasis();
  const lengths = steelLengths(modelStore.model as never);
  // Only these members and the chains their Cb reads: the rest of the model is not asked about.
  const wanted = new Set<number>(ids);
  for (const id of ids) for (const c of lengths.get(id)?.chain ?? []) wanted.add(c);
  const scoped = { ...md, elements: new Map([...md.elements].filter(([id]) => wanted.has(id))) };
  const { demands, stations } = computeStationDemands(perCombo, combos, scoped as never);
  const scopedIds = ids.filter(id => isDesignedMember(modelStore.elements.get(id), modelStore.sections));
  completeResultDemands(resultsStore.results3D ?? { elementForces: [], displacements: [], reactions: [] }, scopedIds, demands, undefined, scopedIds);
  const forces = new Map((resultsStore.results3D?.elementForces ?? []).map((f) => [f.elementId, f]));
  const members: OptimiseMember[] = [];
  const materialOf = new Map<number, { fy?: number; e?: number; fu?: number }>();
  for (const id of ids) {
    const ef = forces.get(id);
    const e = modelStore.elements.get(id);
    if (!ef || !e || !isDesignedMember(e, modelStore.sections)) continue;
    const len = lengths.get(id);
    members.push({
      elementId: id,
      // As the check reads it: a tension-only brace is not sized for buckling.
      demand: maskAxialDemand(steelDemandOf(ef, demands.get(id), stations.get(id)), e.behaviour),
      // The same lengths, bracing, end connections and angle data the check reads
      // (`steelMemberLengths`); the end connections are resolved per candidate section (D.3).
      lengths: steelMemberLengths(withTypicalAngle(e, modelStore.model as never, len?.L ?? ef.length), len ? { L: len.L, Lb: len.Lb, freeEnd: len.freeEnd, flanges: len.flanges } : { L: ef.length, Lb: ef.length },
        withTypicalEnds(id, memberEndsFor(id, modelStore.model as never, len?.chain), modelStore.model as never)),
      // Cb reads the whole unbraced segment, which on a chained member spans sibling elements.
      segment: steelSegmentDiagram(id, len, stations, md as never),
    });
    const m = modelStore.materials.get(e.materialId);
    if (m) materialOf.set(id, m);
  }
  return { members, materialOf };
}

/**
 * The groups to optimise: every steel member with a single catalogue profile, by the section
 * it shares ('section') or one by one ('member'), limited to `ids` when given.
 *
 * Members of one group are checked against one material — the group's first — and members of a
 * section with different materials are split so that is always true.
 */
/** Members the last grouping left out because the checker does not cover their material or section. */
const outOfScope = new Set<number>();
/** Members of variable section the last grouping left out: they keep their sections, and are not designed. */
const variableLeftOut = new Set<number>();

function groups(scope: OptimiseScope, ids?: readonly number[]) {
  const wanted = ids ? new Set(ids) : null;
  const out = new Map<string, { sectionId: number; materialId: number; profile: SteelProfile; elementIds: number[]; groupName?: string }>();
  outOfScope.clear();
  variableLeftOut.clear();
  /*
   * A named group is a design group: one profile for all its steel members. A member in two
   * groups is optimised with the first, so no member receives two answers.
   */
  const groupOf = new Map<number, { id: number; name: string }>();
  if (scope === 'group') {
    for (const g of modelStore.model.groups.values()) {
      for (const id of g.members.elements ?? []) if (!groupOf.has(id)) groupOf.set(id, { id: g.id, name: g.name });
    }
  }
  for (const e of modelStore.elements.values()) {
    if (wanted && !wanted.has(e.id)) continue;
    const m = modelStore.materials.get(e.materialId);
    if (!m?.fy || m.fy <= 80) continue;
    // The checker is CIRSOC 301's hot-rolled steel one: aluminium is out of its scope, and so is
    // a cold-formed section (CIRSOC 303), whatever a catalogue lookup of its name returns.
    if (materialFamilyOf(m as never, catalogueGradeFamily).family !== 'steel') { outOfScope.add(e.id); continue; }
    if (!steelCheckerFor(modelStore.sections.get(e.sectionId)).implemented) { outOfScope.add(e.id); continue; }
    const p = catalogueProfileOf(modelStore.sections.get(e.sectionId));
    if (!p) continue;
    // A member of variable section is not designed (`isDesignedMember`), and is not resized with
    // its end I's section: it keeps it, and a row's section it names at either end is shared.
    if (isVariableMember(modelStore.sections, e)) { variableLeftOut.add(e.id); continue; }
    const grp = groupOf.get(e.id);
    if (scope === 'group' && !grp) continue;
    const key = scope === 'section' ? `s${e.sectionId}m${e.materialId}` : scope === 'group' ? `g${grp!.id}m${e.materialId}` : `e${e.id}`;
    const g = out.get(key) ?? { sectionId: e.sectionId, materialId: e.materialId, profile: p, elementIds: [], ...(grp ? { groupName: grp.name } : {}) };
    // A group's current profile is its heaviest member's: the one the group is designed around.
    if (p.weight > g.profile.weight) { g.profile = p; g.sectionId = e.sectionId; }
    g.elementIds.push(e.id);
    out.set(key, g);
  }
  return out;
}

/**
 * Write a catalogue profile to a group's members. The section in place when the group asks for it
 * and every member using it is in the group; otherwise each member takes its own section, keeping
 * its orientation and reusing a section only when it is that profile with the same properties.
 * Call inside `modelStore.batch` for one undoable edit.
 */
/** The fields a catalogue profile is written to a section with. */
/** A section's members as `run('section')` groups them, for a caller that proposes one group at a time. */
export interface SectionGroup { sectionId: number; materialId: number; profile: SteelProfile; elementIds: number[] }

export function sectionGroups(): SectionGroup[] {
  return [...groups('section').values()].map(({ sectionId, materialId, profile, elementIds }) => ({ sectionId, materialId, profile, elementIds }));
}

/**
 * The lightest passing profile for one group against the analysis on hand, as `run('section')`
 * proposes it; null when the group cannot be checked (no designed member, or the deflection a
 * criterion needs cannot be read).
 */
export function proposeFor(g: SectionGroup, settings: OptimiseSettings = {}, opts: { screenOnly?: boolean } = {}): { result: OptimiseResult; changes: boolean } | null {
  const { members } = membersFor(g.elementIds);
  if (members.length === 0) return null;
  const material = modelStore.materials.get(g.materialId);
  if (!material) return null;
  const found = criteriaFor(settings, g.elementIds);
  if ('refusal' in found) return null;
  const criteria = { ...withResolvedSections(found, g.sectionId), ...(opts.screenOnly ? { screenOnly: true } : {}) };
  const result = lightestPassing(g.profile.family as ProfileFamily, members, material, criteria);
  const changes = !!result.chosen && g.elementIds.some((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.name !== result.chosen!.profile.name);
  return { result, changes };
}

/** How a group's own profile does, certified: the check the verification runs. Null when it cannot be read. */
export function certifyGroup(g: SectionGroup, settings: OptimiseSettings = {}): CandidateVerdict | null {
  const { members } = membersFor(g.elementIds);
  const material = modelStore.materials.get(g.materialId);
  if (!members.length || !material) return null;
  const found = criteriaFor(settings, g.elementIds);
  if ('refusal' in found) return null;
  return verdictFor(g.profile, members, material, withResolvedSections(found, g.sectionId));
}

export function profileFields(p: SteelProfile) {
  if (isPair(p)) {
    const f = toSectionFields({ kind: 'standard', spec: { profileName: p.pair.part, arrangement: 'doubleBack', gapMm: p.pair.gapMm, rotationDeg: 0 } }, 0)!;
    return { name: f.name!, profileFamily: p.family, a: f.a, iy: f.iy, iz: f.iz, j: f.j, b: f.b, h: f.h, shape: undefined, tw: undefined, tf: undefined, t: undefined, composition: f.composition };
  }
  const full = profileToSectionFull(p);
  return { name: p.name, profileFamily: p.family, a: full.a, iy: full.iy, iz: full.iz, j: full.j, b: full.b, h: full.h, shape: full.shape, tw: full.tw, tf: full.tf, t: full.t, composition: undefined };
}

const candidates = new Map<string, Section>();

/**
 * A catalogue profile as the model would hold it once written: its fields and its own canonical
 * geometry, which the plastic moduli and the constants are read from. A trial must read this one,
 * never another section's geometry with the profile's numbers on top.
 */
export function candidateSection(p: SteelProfile, rotation = 0): Section {
  const key = `${p.family}|${p.name}|${rotation}|${isPair(p) ? p.pair.gapMm : ''}`;
  let s = candidates.get(key);
  if (!s) {
    s = resolveOnCreate({ id: -1, ...profileFields(p), rotation } as Section);
    if (s.canonical?.kind === 'geometry-backed') candidates.set(key, s);
  }
  return s;
}

export function writeProfile(sectionId: number, elementIds: readonly number[], p: SteelProfile, wholeSection: boolean): void {
  const fields = profileFields(p);
  // A declared, drawn or built-up section of the same name carries other properties: only the
  // very profile, turned the same way, is the same section.
  const sameAs = (rotation: number) => [...modelStore.sections.values()].find(s => {
    if (s.declared || s.drawn || s.built || (s.rotation ?? 0) !== rotation) return false;
    return Object.entries(fields).every(([key, value]) => key === 'composition'
      ? JSON.stringify(s.composition ?? null) === JSON.stringify(value ?? null)
      : s[key as keyof typeof s] === value);
  });
  // A section a member of variable section names at end J is shared too: that member is
  // not designed, and an update in place would turn its taper round.
  const allUsersChosen = [...modelStore.elements.values()].every(e =>
    (e.sectionId !== sectionId || elementIds.includes(e.id)) && e.variableSection?.sectionJ !== sectionId);
  if (wholeSection && allUsersChosen) {
    const twin = sameAs(modelStore.sections.get(sectionId)?.rotation ?? 0);
    if (twin && twin.id !== sectionId) {
      for (const id of elementIds) modelStore.updateElementSection(id, twin.id);
      modelStore.removeSection(sectionId);
    } else {
      const sec = modelStore.sections.get(sectionId);
      const composition = sec && singleProfile(sec) ? { composition: { ...(sec.composition as object), profileName: p.name } } : {};
      modelStore.updateSection(sectionId, { ...fields, ...composition } as never);
    }
  } else {
    // Each member keeps its own orientation.
    for (const id of elementIds) {
      const rotation = modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.rotation ?? 0;
      const sid = sameAs(rotation)?.id ?? modelStore.addSection({ ...fields, rotation } as never);
      modelStore.updateElementSection(id, sid);
    }
  }
}

function createSteelOptimise() {
  let rows = $state<OptimiseRow[]>([]);
  let applied = $state<AppliedRow[]>([]);
  /** The model version the picks were applied at; a later version means the user edited since. */
  let appliedAt = $state<number | null>(null);
  let error = $state<string | null>(null);
  let errorDetail = $state<string | null>(null);
  /** An engine error becomes the panel's message ("engine not available", or its own words). */
  const engineFailed = (err: unknown): boolean => {
    if (!isEngineError(err)) return false;
    error = isEngineUnavailable(err) ? 'engine.unavailable' : 'engine.failed';
    errorDetail = isEngineUnavailable(err) ? null : engineFailureText(err);
    return true;
  };
  /** The criteria of the last run, which the re-verification applies again. */
  let lastSettings: OptimiseSettings = {};
  /**
   * The project and the model version the proposals were made on. Proposals outlived a project
   * change and an edit, and "Apply" then wrote another project's picks by section id onto
   * whatever carried that id now.
   */
  let ranOn = $state<{ epoch: number; version: number } | null>(null);
  let skipped = $state(0);
  let skippedVariable = $state(0);
  let appliedEpoch = $state<number | null>(null);
  const fresh = () => ranOn !== null && ranOn.epoch === modelStore.loadEpoch && ranOn.version === modelStore.modelVersion;
  /** The analysis the proposals were checked against: a new solve makes them stale too. */
  let proposedResults: AnalysisResults3D | null = null;

  return {
    get rows() { return fresh() ? rows : []; },
    get applied() { return appliedEpoch === modelStore.loadEpoch ? applied : []; },
    get error() { return error; },
    /** The engine's own message, when `error` is `engine.failed`. */
    get errorDetail() { return errorDetail; },
    /** Picks written, and no solve since: the model is designed but not re-verified. */
    get awaitingReverify() { const a = this.applied; return a.length > 0 && a.every((x) => x.status === 'unchecked'); },
    get converged() { const a = this.applied; return a.length > 0 && a.every((x) => x.status === 'holds'); },
    get appliedAt() { return appliedAt; },
    /** Members of the last run left out: aluminium or cold-formed, which the checker does not cover. */
    get outOfScope() { return fresh() ? skipped : 0; },
    /** Members of variable section the last run left out, said apart so none is dropped silently. */
    get variableLeftOut() { return fresh() ? skippedVariable : 0; },

    /** Propose the lightest passing profile per group, against the analysis on hand. */
    run(scope: OptimiseScope, ids?: readonly number[], settings: OptimiseSettings = {}): void {
      error = null; errorDetail = null;
      try { this.runWithEngine(scope, ids, settings); } catch (err) { if (!engineFailed(err)) throw err; rows = []; }
    },

    runWithEngine(scope: OptimiseScope, ids: readonly number[] | undefined, settings: OptimiseSettings): void {
      lastSettings = settings;
      proposedResults = resultsStore.results3D;
      if (!resultsStore.results3D) { rows = []; error = 'opt.needSolve'; return; }
      // Combinations defined and none to read: the search would size for the loads at factor 1.
      const withheld = designCombinationsWithheld();
      if (withheld) { rows = []; error = withheld; return; }
      if (scope === 'group' && modelStore.model.groups.size === 0) { rows = []; error = 'opt.noGroups'; return; }
      const out: OptimiseRow[] = [];
      for (const [key, g] of groups(scope, ids)) {
        const { members } = membersFor(g.elementIds);
        if (members.length === 0) continue;
        const material = modelStore.materials.get(g.materialId)!;
        const found = criteriaFor(settings, g.elementIds);
        if ('refusal' in found) { rows = []; error = 'opt.deflectionUnverified'; errorDetail = caseSumRefusalText(found.refusal); return; }
        const criteria = withResolvedSections(found, g.sectionId);
        const result = lightestPassing(g.profile.family as ProfileFamily, members, material, criteria);
        out.push({
          key, scope, sectionId: g.sectionId, elementIds: g.elementIds, family: g.profile.family as ProfileFamily,
          ...(g.groupName ? { groupName: g.groupName } : {}),
          currentName: g.profile.name, current: verdictFor(g.profile, members, material, criteria),
          result,
          changes: !!result.chosen && g.elementIds.some(id => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.name !== result.chosen!.profile.name),
        });
      }
      rows = out;
      skipped = outOfScope.size;
      skippedVariable = variableLeftOut.size;
      ranOn = { epoch: modelStore.loadEpoch, version: modelStore.modelVersion };
    },

    /** The whole series of a row's family against its members, lightest first. */
    series(key: string): CandidateVerdict[] {
      const r = rows.find((x) => x.key === key);
      if (!r || !fresh()) return [];
      const { members } = membersFor(r.elementIds);
      const material = modelStore.materials.get(modelStore.elements.get(r.elementIds[0]!)!.materialId)!;
      const criteria = criteriaFor(lastSettings, r.elementIds);
      if ('refusal' in criteria) { error = 'opt.deflectionUnverified'; errorDetail = caseSumRefusalText(criteria.refusal); return []; }
      return seriesVerdicts(r.family, members, material, withResolvedSections(criteria, r.sectionId));
    },

    /** Take a passing profile of the series for a row, in place of the lightest. */
    choose(key: string, v: CandidateVerdict): void {
      if (!v.passes) return;
      rows = rows.map((r) => (r.key !== key ? r : {
        ...r, result: { ...r.result, chosen: v },
        changes: r.elementIds.some((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.name !== v.profile.name),
      }));
    },

    /**
     * Write the chosen profiles to the model, as one undoable edit.
     *
     * A 'section' row replaces the section in place only when every member using it was checked.
     * Otherwise assign the checked members their own sections, preserving each orientation and
     * reusing an existing section only when its profile properties also match.
     */
    apply(keys: readonly string[]): void {
      // Proposals made on another project or model version are not applied, and the panel says so.
      if (!fresh()) { rows = []; error = 'opt.needSolve'; return; }
      if (proposedResults !== resultsStore.results3D || !proposedResults) {
        rows = []; error = 'opt.needSolve'; return;
      }
      const chosen = rows.filter((r) => keys.includes(r.key) && r.result.chosen && r.changes);
      if (chosen.length === 0) return;
      modelStore.batch(() => {
        for (const r of chosen) writeProfile(r.sectionId, r.elementIds, r.result.chosen!.profile, r.scope === 'section');
      });
      applied = chosen.map((r) => ({ key: r.key, scope: r.scope, profileName: r.result.chosen!.profile.name, elementIds: r.elementIds, status: 'unchecked' as const }));
      appliedAt = modelStore.modelVersion;
      appliedEpoch = modelStore.loadEpoch;
      rows = [];
      ranOn = null;
    },

    /**
     * After a new solve: does each applied profile still pass, and is it still the lightest?
     * One pass, reported per row.
     */
    recheck(): void {
      error = null; errorDetail = null;
      try { this.recheckWithEngine(); } catch (err) { if (!engineFailed(err)) throw err; }
    },

    recheckWithEngine(): void {
      if (appliedEpoch !== modelStore.loadEpoch) { applied = []; appliedAt = null; return; }
      if (!resultsStore.results3D) { error = 'opt.needSolve'; return; }
      const withheld = designCombinationsWithheld();
      if (withheld) { error = withheld; return; }
      applied = applied.map((a) => {
        const p = byName.get(a.profileName);
        const ids = a.elementIds.filter((id) => modelStore.elements.has(id));
        if (ids.length !== a.elementIds.length || ids.some(id => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.name !== a.profileName)) {
          return { ...a, status: 'unchecked' as const };
        }
        const { members, materialOf } = membersFor(ids);
        // An inactive member follows its section but is not designed, as when the row was
        // proposed: every designed member must be checked, and only those.
        const designed = ids.filter(id => isDesignedMember(modelStore.elements.get(id), modelStore.sections));
        const material = designed.length > 0 ? materialOf.get(designed[0]!) : undefined;
        // Rows start out homogeneous. A later material assignment can split the group, so its
        // first member's grade no longer represents all members; propose the groups again.
        const materialIds = new Set(ids.map(id => modelStore.elements.get(id)!.materialId));
        if (!p || !material || members.length !== designed.length || members.length === 0 || materialIds.size !== 1) {
          return { ...a, status: 'unchecked' as const };
        }
        const found = criteriaFor(lastSettings, ids);
        if ('refusal' in found) { error = 'opt.deflectionUnverified'; errorDetail = caseSumRefusalText(found.refusal); return { ...a, status: 'unchecked' as const }; }
        const criteria = withResolvedSections(found, modelStore.elements.get(ids[0]!)!.sectionId);
        const mine = verdictFor(p, members, material, criteria);
        const now = lightestPassing(p.family as ProfileFamily, members, material, criteria);
        const status: RecheckStatus = !mine?.passes ? 'failsNow'
          : now.chosen && now.chosen.profile.name !== p.name && now.chosen.profile.weight < p.weight ? 'lighter'
          : 'holds';
        return { ...a, status, now, nowRatio: mine?.ratio };
      });
    },

    /** Forget the applied set (a new run, or the user moved on). */
    clearApplied(): void { applied = []; appliedAt = null; },
  };
}

export const steelOptimise = createSteelOptimise();
