import { stabilityHold } from './steel-demand-basis';
import { drawnBeamReinforcement } from '../design-contract/reinforcement';
import { completeMemberDemands } from '../engine/member-demand-gate';
import { ConcurrentDemand } from '../engine/concurrent-demand';
// Verification store — the single source of truth for RC design state.
//
// PR15 ARCHITECTURE
// ─────────────────
// Two INDEPENDENT freshness axes, which the previous implementation conflated:
//
//   analysisRevision  — bumped on every real model mutation and every new solve.
//                       Governs whether retained demand data is still valid.
//   demandRevision    — bumped when station demand data is replaced.
//                       Part of the provided-verification memo key.
//   baselineRevision  — the analysisRevision captured when the code-check baseline
//                       (required steel, memos, interaction diagrams) was computed.
//                       `isBaselineStale` compares it with the current analysis.
//
// Reinforcement edits touch NEITHER axis. Provided-reinforcement verification is
// DERIVED state, memoised per element on (rebarHash, demandRevision), so it is never
// "stale" — it is recomputed or it is a cache hit. This is what makes an edit cheap
// (one cache miss) and honest (the numbers shown are always current), and it is why
// `clear()` must never be called from a rebar-edit path.
//
// The store owns no model access: `_setReinforcementProvider` is wired in
// store/index.ts, mirroring the existing `_setModelFlatnessProvider` pattern.

import { columnBarsOf } from '../engine/detailing/joint-threading';
import type { BeamCornerRecord } from '../engine/design/end-support-anchorage';
import { beamCornerRecord, columnCageDia } from '../engine/design/end-support-anchorage';
import { detailableReinforcement } from '../engine/design/outcome';
import type { ElementVerification } from '../engine/codes/argentina/cirsoc201';
import type { SteelVerification } from '../engine/codes/argentina/cirsoc301';
import type { MemberDesignResult, DesignCheckSummary } from '../engine/design-check-results';
import type { ProvidedReinforcement } from './model.svelte';
import type { ProvidedRebarResult } from '../engine/station-design-forces';
import { declaredContextMembers, type MemberContext } from '../engine/design/member-context';
import { combinationGaps } from './combination-gaps.svelte';
import { regulationsStore } from './regulations.svelte';
import type { DesignRunSummary, MemberDesignOutcome } from '../engine/design/outcome';
import { utilizationStatus } from '../engine/design/outcome';
import { steelMemberStatus, steelUtilization } from '../engine/steel/steel-utilization';
import { rebarHash } from '../engine/design/rebar-hash';
import { getDesignCode } from '../engine/design/code-adapter';
import type { OrientationIssue } from '../engine/design/orientation-diagnostic';
import { failingLimits, isKnownBiaxialLimitation }
  from '../engine/detailing/element-status';

export type VerificationStatus = 'ok' | 'warn' | 'fail';

/** Honest per-element display state for the table, summary and viewport. */
export type DisplayStatus =
  | 'ok' | 'warn' | 'fail'
  /**
   * The member carries a PROPOSAL: its primary axis was designed and verified, its secondary
   * axis is evaluated by no check in this app.
   *
   * ── Why this is a display state and not a shade of `fail` ──────
   *
   * Because it was `fail`, and that was wrong in a way that mattered. A PROVISIONAL_BIAXIAL
   * member's steel fails the authoritative verifier BY CONSTRUCTION — the verifier pushes the
   * biaxial refusal for exactly these members — so the summary bar reported "✗ 22 fail" about
   * 22 members whose primary axis had passed every check that ran. Twenty-two red crosses that
   * meant "we did not look", presented identically to twenty-two that would mean "we looked and
   * it does not hold".
   *
   * It is emphatically NOT a pass. It sits with `fail` and `unavailable` on the wrong side of
   * every gate, it is never merged into `ok`, and the reason it exists is to stop a proposal
   * being READ as either of the other two.
   *
   * The engineering is untouched: the outcome, the verdict, the certificate and the geometry
   * are exactly what they were. Only the word changes, and only where the app was using the
   * wrong one.
   */
  | 'provisional'
  /** No reinforcement, no demand, or nothing checkable — never green. */
  | 'unavailable'
  /** The code-check baseline predates the current analysis. */
  | 'stale';

/**
 * Something that holds a member short of conformity that is not one of its own section checks.
 *
 * A member's checks (flexure, shear, anchorage, …) are LOCAL: each states that one provision is
 * met at the section it was evaluated on. Whether the MEMBER conforms also depends on the forces
 * it was checked against, on the steel as it can be built, on its service behaviour and on the
 * provisions only a substitute evaluates. Each of these is a hold, with the reason as an i18n key.
 *
 *   analysis   — its slab is joined to the columns at one node, so the split of the slab's load
 *                between beams and columns it was designed from is not established (`analysis-validity.ts`);
 *   detailing  — the detailing left a condition open on it: an anchorage, a bar outside the
 *                section, a clash or a lap it could not resolve or check (`detailing.*`);
 *   deflection — its deflection exceeds the limit (Tabla 24.2.2);
 *   deflectionUnverified — its deflection could not be computed: a loaded case without a result, a sum refused;
 *   refused    — the design refused it (SEARCH_EXHAUSTED, SECTION_INADEQUATE, UNSUPPORTED, …);
 *   seismic    — its chapter-18 checks run only as a substitute, which does not verify them;
 *   enginePending — a provision the engine's checker does not apply yet, which the member needs:
 *                a shallow beam (h ≤ 250 mm) with Vu > φVc and Av < Av,min, which CIRSOC 201-2025
 *                §9.6.3.1 does not exempt and the engine does (`ProvidedRebarResult.shallowMinShear`).
 */
export type MemberHoldKind = 'combinations' | 'analysis' | 'detailing' | 'deflection' | 'deflectionUnverified' | 'refused' | 'seismic' | 'enginePending';
export type DeflectionHold = { kind: 'fail' } | { kind: 'unverified'; reason: string };
export interface MemberHold { kind: MemberHoldKind; key: string; params?: Record<string, string | number> }

/**
 * The member's verdict, apart from its local checks.
 *
 * `local` is what the member's own section checks say read alone (`ok` there means «the local
 * checks of the section pass», never «the member conforms»); `status` is the member's verdict,
 * the one every count, colour and badge follows: never `ok` or `warn` while a hold applies.
 * `assumptions` are readings the verdict was reached under and states (an undeclared lateral
 * role, designed as part of the system: the more demanding reading, so it does not hold).
 */
export interface MemberVerdict {
  status: DisplayStatus;
  local: DisplayStatus;
  holds: MemberHold[];
  assumptions: MemberAssumption[];
}
/** A reading the verdict was reached under, stated beside it (i18n key). */
export interface MemberAssumption { key: string }

/**
 * What holds a steel member, from its CIRSOC 301 verification: each limit state its checks left
 * out, and an undeclared fabrication its verdict depends on. Both are `refused` holds (a required
 * check the design could not run), never failing ones: they leave the member not verified.
 */
export function steelHolds(v: SteelVerification): MemberHold[] {
  const holds: MemberHold[] = [];
  for (const n of v.notEvaluated ?? []) {
    // The engine's refusal (`c301.refuse.*`) with its parameters; a parameter that is itself a
    // message is kept as its key, which the hold's text translates (`holdText`).
    const flat: Record<string, string | number> = {};
    for (const [k, x] of Object.entries(n.params ?? {})) {
      flat[k] = typeof x === 'object' && x && 'key' in x ? String((x as { key: string }).key) : (x as string | number);
    }
    const params = { clause: n.clause || '—', what: n.key, ...flat };
    // One hold per refusal: the same refusal of two checks (flexure about each axis) is one reason.
    if (!holds.some((h) => JSON.stringify(h.params) === JSON.stringify(params))) holds.push({ kind: 'refused', key: 'verdict.hold.steelNotEvaluated', params });
  }
  const fab = v.fabrication;
  if (fab?.basis === 'undeclared' && fab.dependsOnIt) {
    holds.push({ kind: 'refused', key: fab.tube ? 'verdict.hold.steelSeam' : 'verdict.hold.steelFabrication', params: { rolled: fab.rolled.ratio.toFixed(2), welded: fab.welded.ratio.toFixed(2) } });
  }
  const lh = v.loadHeight;
  if (lh?.basis === 'undeclared' && lh.dependsOnIt) {
    holds.push({ kind: 'refused', key: 'verdict.hold.steelLoadHeight', params: { top: lh.top.ratio.toFixed(2), web: (lh.web?.ratio ?? 0).toFixed(2) } });
  }
  return holds;
}

/** Holds that fail the member (its steel as built or its service behaviour does not conform). */
const FAILING_HOLDS: ReadonlySet<MemberHoldKind> = new Set(['detailing', 'deflection']);

export interface ProvidedSummaryCounts {
  ok: number; warn: number; fail: number;
  /**
   * Members whose LOCAL checks pass (ok or near the limit) and whose verdict a hold keeps from
   * passing. Already counted in `fail` or `unavailable`; stated apart so a reader sees how many
   * favourable local checks are not approvals.
   */
  held: number;
  /** Members carrying a proposal. Counted apart from both the passes and the failures. */
  provisional: number;
  unavailable: number; stale: number;
  total: number;
  /** Members with reinforcement assigned. */
  withReinforcement: number;
}

function createVerificationStore() {
  const deflectionHolds = (elementId: number): MemberHold[] => {
    const d = serviceabilityProvider?.(elementId);
    if (d?.kind === 'fail') return [{ kind: 'deflection', key: 'verdict.hold.deflection' }];
    if (d?.kind === 'unverified') return [{ kind: 'deflectionUnverified', key: 'verdict.hold.deflectionUnverified', params: { reason: d.reason } }];
    return [];
  };
  // ── Legacy CIRSOC-specific results (memos, interaction diagrams, required steel) ──
  let concreteVerifs = $state<ElementVerification[]>([]);
  let steelVerifs = $state<SteelVerification[]>([]);
  let concreteMap = $state<Map<number, ElementVerification>>(new Map());
  let steelMap = $state<Map<number, SteelVerification>>(new Map());

  // ── Unified code-check baseline ──
  let designResults = $state<MemberDesignResult[]>([]);
  let designMap = $state<Map<number, MemberDesignResult>>(new Map());
  let designSummary = $state<DesignCheckSummary | null>(null);

  // ── Revisions ──
  let analysisRevision = $state(1);
  let demandRevision = $state(0);
  let baselineRevision = $state(0);
  /** Bumped on EVERY results publish (setResults3D/setCombinationResults3D via
   *  resultsStore — wired in store/index.ts, decoupled the same way as _onMutation).
   *  UNLIKE analysisRevision, this advances on a plain re-solve too (e.g. a
   *  self-weight or axis-convention toggle) — no structural mutation required.
   *  MemberContext stamps this at build time; a mismatch means the retained
   *  context describes forces a later solve has since superseded. */
  let solveGeneration = $state(0);

  // ── Retained demand data (independent of presentation) ──
  let contexts = $state<Map<number, MemberContext>>(new Map());
  let orientationIssues = $state<OrientationIssue[]>([]);

  // ── Design outcomes (VERIFIED / SECTION_INADEQUATE / …) ──
  let runSummary = $state<DesignRunSummary | null>(null);

  /*
   * ── Out of date, and why ──
   *
   * A model change clears the analysis, and with it every member context and verdict. A member
   * that had been checked then read «not checked», as if nobody had designed it, and design's
   * list emptied: nothing said the design it holds no longer matches the model. The members that
   * had a design read against the old analysis are kept here, with what changed, until a new
   * analysis gives them a context again (`setDemandData`) or a new steel check a verdict.
   */
  let outOfDate = $state<Set<number>>(new Set());
  let outOfDateReason = $state<'model' | 'design' | null>(null);
  /**
   * The members design listed without a design of their own (never checked, or missing data) when
   * a change cleared the analysis. Kept listed «not checked» beside the out-of-date ones, so the
   * list does not lose part of the structure until the next analysis gives them a context again.
   */
  let stillListed = $state<Set<number>>(new Set());

  // ── Provided-verification memo cache (NOT reactive: keyed, rebuilt on demand) ──
  const providedCache = new Map<number, { key: string; result: ProvidedRebarResult }>();
  /** Bumped whenever the cache is invalidated, so $derived consumers recompute. */
  let providedRevision = $state(0);
  let cachedDemandSnapshot: { context: MemberContext; elementId: number; demands: MemberContext['demands']; stations: MemberContext['stations']; memberIds: MemberContext['demandMemberIds'] }[] | undefined;

  let reinforcementProvider: ((elementId: number) => ProvidedReinforcement | undefined) | null = null;
  /** The conditions the detailing left open on the member, by key (wired in index.ts). */
  let detailingIssueProvider: ((elementId: number) => readonly string[]) | null = null;
  /** Whether the member's seismic checks ran only as a substitute (wired in index.ts). */
  let seismicSubstituteProvider: ((elementId: number) => boolean) | null = null;
  let serviceabilityProvider: ((elementId: number) => DeflectionHold | null) | null = null;
  /** A refusal kept with the project (`design-refusals.ts`), for a member this session has not designed. */
  let refusalProvider: ((elementId: number) => MemberDesignOutcome | undefined) | null = null;

  function rebuildLegacyMaps() {
    const cm = new Map<number, ElementVerification>();
    for (const v of concreteVerifs) cm.set(v.elementId, v);
    concreteMap = cm;
    const sm = new Map<number, SteelVerification>();
    for (const v of steelVerifs) sm.set(v.elementId, v);
    steelMap = sm;
  }

  function rebuildDesignMap() {
    const dm = new Map<number, MemberDesignResult>();
    for (const r of designResults) dm.set(r.elementId, r);
    designMap = dm;
  }

  function dropCache() {
    cachedDemandSnapshot = undefined;
    providedCache.clear();
    providedRevision++;
  }

  /**
   * A beam's context with the columns' bars it threads (`joint-threading-check.ts`), read off the
   * columns' saved reinforcement when no design run has set them (`setDesignOutcomes`): a
   * reopened project checks its saved beams against its saved columns, as the run that designed
   * them did. Without it the reopened memoria lost each beam's two «bars through the joint» rows.
   */
  function withSavedColumns(ctx: MemberContext | undefined): MemberContext | undefined {
    if (!ctx || ctx.elementType !== 'beam' || ctx.columnBars) return ctx;
    const colBars = new Map<number, { count: number; diameterMm: number }>();
    for (const [id, c] of contexts) {
      if (c.elementType !== 'column') continue;
      const bars = columnBarsOf(reinforcementProvider?.(id));
      if (bars) colBars.set(id, bars);
    }
    return colBars.size > 0 ? { ...ctx, columnBars: colBars } : ctx;
  }

  /** Compute (or reuse) the authoritative provided-rebar verification. */
  function validateCachedDemands() {
    const current = [...contexts.values()].filter(ctx => ctx.demands || ctx.stations);
    if (cachedDemandSnapshot?.length === current.length && current.every((ctx, index) => {
      const previous = cachedDemandSnapshot![index]!;
      return previous.context === ctx && previous.elementId === ctx.elementId && previous.demands === ctx.demands && previous.stations === ctx.stations && previous.memberIds === ctx.demandMemberIds;
    })) return;
    completeMemberDemands(current.map(ctx => ({
      elementId: ctx.elementId, demands: ctx.demands?.demands ?? [],
      tuples: ctx.demands?.concurrent ?? (ctx.stations ? ConcurrentDemand.fromStations(ctx.stations) : undefined),
      expectedCombinationIds: ctx.demands?.expectedCombinationIds ?? ctx.stations?.expectedCombinationIds,
      stationTs: ctx.demands?.stationTs ?? ctx.stations?.stationTs,
    })), declaredContextMembers(current));
    for (const ctx of current) {
      if (ctx.demands) {
        for (const d of ctx.demands.demands) { Object.freeze(d.forces); Object.freeze(d); }
        Object.freeze(ctx.demands.demands);
        Object.freeze(ctx.demands.concurrent);
        Object.freeze(ctx.demands.expectedCombinationIds);
        Object.freeze(ctx.demands.stationTs);
        Object.freeze(ctx.demands);
      }
      if (ctx.stations) {
        for (const combo of ctx.stations.comboResults) {
          for (const forces of combo.stations) Object.freeze(forces);
          Object.freeze(combo.stations);
          Object.freeze(combo.transverseLoading);
          Object.freeze(combo);
        }
        Object.freeze(ctx.stations.comboResults);
        Object.freeze(ctx.stations.stationTs);
        Object.freeze(ctx.stations.expectedCombinationIds);
        Object.freeze(ctx.stations);
      }
    }
    cachedDemandSnapshot = current.map(context => ({ context, elementId: context.elementId, demands: context.demands, stations: context.stations, memberIds: context.demandMemberIds }));
    providedCache.clear();
  }

  function providedFor(elementId: number): ProvidedRebarResult | null {
    void providedRevision;   // explicit reactive dependency
    void demandRevision;
    const ctx = withSavedColumns(contexts.get(elementId));
    if (!ctx) return null;
    const reinf = reinforcementProvider?.(elementId);
    if (!reinf) return null;
    // The concrete design code comes from Project Regulations, and it is part of the cache
    // key: a project that rebinds the role must not read back a result verified under the
    // previous one.
    const codeId = regulationsStore.concreteDesignCode();
    if (!codeId) return null;
    const key = `${rebarHash(reinf)}|${JSON.stringify(reinf[drawnBeamReinforcement])}|${demandRevision}|${codeId}`;
    validateCachedDemands();
    const hit = providedCache.get(elementId);
    if (hit && hit.key === key) return hit.result;
    const adapter = getDesignCode(codeId);
    if (!adapter) return null;
    const result = adapter.verify(ctx, reinf);
    providedCache.set(elementId, { key, result });
    return result;
  }

  /**
   * Re-verify one member at the effective depth its FINAL geometry actually has.
   *
   * Coordination moves steel. A joint-layer raise costs lever arm directly, and Table
   * 26.6.2.1(a)'s unfavourable tolerance on d applies whether or not anything moved. A
   * certificate issued against the pre-coordination arrangement describes geometry that no
   * longer exists, so the authoritative check is run again here against the real one.
   *
   * The depth loss is applied to the LAYER CENTROIDS, which is the only quantity that
   * actually changed. Inflating the cover produced the same `d` and quietly falsified
   * everything else that reads cover — the transverse fit check, anchorage geometry, and
   * the cover checks themselves. The section and its true cover are the member; only the
   * bars moved within it.
   */
  function reverifyAtFinalDepth(
    elementId: number,
    loss: { bottomRaise: number; topLower: number; depthTolerance: number },
    /**
     * Reinforcement to check, when it is not (yet) the model's.
     *
     * The design–detailing feedback loop proposes replacement steel and needs it re-verified
     * BEFORE anything is persisted — if it were written first, a repair that turned out not
     * to work would already have overwritten the engineer's model. Absent, the model's own
     * reinforcement is used, which is what every other caller wants.
     */
    reinforcement?: ProvidedReinforcement,
  ): 'ok' | 'warn' | 'fail' {
    const ctx = withSavedColumns(contexts.get(elementId));
    let reinf = reinforcement;
    if (!reinf?.[drawnBeamReinforcement]) {
      const saved = reinforcementProvider?.(elementId);
      const drawing = saved?.[drawnBeamReinforcement];
      reinf = reinf && drawing ? { ...reinf, [drawnBeamReinforcement]: drawing } : reinf ?? saved;
    }
    if (!ctx || !reinf) return 'fail';
    // Same source as every other design decision: the project's `concrete` role.
    const codeId = regulationsStore.concreteDesignCode();
    const adapter = codeId ? getDesignCode(codeId) : undefined;
    if (!adapter) return 'fail';
    const total = Math.max(0, loss.bottomRaise) + Math.max(0, loss.topLower)
      + Math.max(0, loss.depthTolerance);
    const atFinal = total < 1e-9 ? ctx : {
      ...ctx,
      // Each face carries its own movement; the tolerance applies to both because it
      // applies to d itself.
      finalGeometry: {
        bottomRaise: Math.max(0, loss.bottomRaise),
        topLower: Math.max(0, loss.topLower),
        depthTolerance: Math.max(0, loss.depthTolerance),
      },
    };
    const result = adapter.verify(atFinal, reinf);
    if (!result) return 'fail';
    return result.overallStatus === 'fail'
      ? 'fail'
      : result.overallStatus === 'warn' ? 'warn' : 'ok';
  }

  /** The reinforcement currently attached to a member, for hashing and for documents. */
  function reinforcementFor(elementId: number): ProvidedReinforcement | undefined {
    return reinforcementProvider?.(elementId) ?? undefined;
  }

  /**
   * The rebar hash the cached certificate was issued against.
   *
   * Empty when nothing has been verified. A document compares this with the hash of the
   * reinforcement actually in the model; disagreement means the certificate describes
   * geometry that no longer exists, which is worse than having no certificate at all.
   */
  function certifiedHashFor(elementId: number): string {
    return providedCache.get(elementId)?.key.split('|')[0] ?? '';
  }

  return {
    reverifyAtFinalDepth,
    reinforcementFor,
    certifiedHashFor,
    // ── Legacy accessors (backward compat) ──
    get concrete() { return concreteVerifs; },
    get steel() { return steelVerifs; },
    get concreteMap() { return concreteMap; },
    get steelMap() { return steelMap; },

    // ── Unified baseline accessors ──
    get design() { return designResults; },
    get designMap() { return designMap; },
    get summary() { return designSummary; },

    /** Whether any verification results exist (legacy or unified). */
    get hasResults() { return concreteVerifs.length > 0 || steelVerifs.length > 0 || designResults.length > 0; },

    // ── Revisions ──
    get analysisRevision() { return analysisRevision; },
    get demandRevision() { return demandRevision; },
    get baselineRevision() { return baselineRevision; },
    get providedRevision() { return providedRevision; },
    get solveGeneration() { return solveGeneration; },
    /** Called on every results publish (wired to resultsStore in store/index.ts). */
    bumpSolveGeneration() { solveGeneration++; },
    /** True when the code-check baseline was computed for an older analysis. */
    get isBaselineStale() {
      return designResults.length > 0 && baselineRevision !== analysisRevision;
    },
    /** True when the retained context for this element was built for an OLDER
     *  solve generation than the current one — a re-solve (e.g. a self-weight or
     *  axis-convention toggle) published new forces without contexts being
     *  rebuilt. Distinct from `isBaselineStale`, which tracks the code-check
     *  baseline (required steel) against structural mutations, not re-solves. */
    isContextStale(elementId: number): boolean {
      const ctx = contexts.get(elementId);
      return !!ctx && ctx.solveGeneration !== solveGeneration;
    },
    get hasDemandData() { return contexts.size > 0; },

    /**
     * The design code in force, resolved from the project's `concrete` role binding.
     *
     * Read-only on purpose. This store used to OWN the selection, writable from a dropdown
     * beside the Design commands, which made it a second regulation surface that could
     * disagree with Project Regulations. There is one selector now, and it is not here.
     */
    get concreteCodeId() { return regulationsStore.concreteDesignCode(); },

    /** Wired in store/index.ts so this store never imports modelStore. */
    _setReinforcementProvider(fn: (elementId: number) => ProvidedReinforcement | undefined) {
      reinforcementProvider = fn;
    },
    /** Wired in store/index.ts, for the same reason: this store never imports the detailing. */
    _setDetailingIssueProvider(fn: (elementId: number) => readonly string[]) {
      detailingIssueProvider = fn;
    },
    /** Wired in store/index.ts: whether the seismic report checks the member only as a substitute. */
    _setSeismicSubstituteProvider(fn: (elementId: number) => boolean) {
      seismicSubstituteProvider = fn;
    },
    /** Wired in store/index.ts: the refusals kept with the project (`design-refusals.ts`). */
    _setRefusalProvider(fn: (elementId: number) => MemberDesignOutcome | undefined) {
      refusalProvider = fn;
    },
    _setServiceabilityProvider(fn: (elementId: number) => DeflectionHold | null) {
      serviceabilityProvider = fn;
    },
    /** Whether the member's deflection check (CIRSOC 201 Tabla 24.2.2, CIRSOC 301 L) fails or is not verified. */
    serviceabilityFails(elementId: number): boolean {
      return !!serviceabilityProvider?.(elementId);
    },

    /**
     * A real model mutation happened (or a fresh solve landed): the analysis moved
     * on. Drops retained demand, the code-check baseline and every cached
     * verification. Replaces the old unconditional `clear()` in the mutation hook —
     * unconditional so the revision counter can never silently fail to advance.
     */
    invalidateAnalysis(reason: 'model' | 'design' = 'model') {
      const was = new Set(outOfDate);
      for (const id of contexts.keys()) if (reinforcementProvider?.(id)) was.add(id);
      for (const id of steelMap.keys()) was.add(id);
      const listed = new Set(stillListed);
      for (const id of contexts.keys()) if (!was.has(id)) listed.add(id);
      for (const id of was) listed.delete(id);
      outOfDate = was;
      stillListed = listed;
      if (was.size > 0) outOfDateReason = reason;
      analysisRevision++;
      contexts = new Map();
      orientationIssues = [];
      runSummary = null;
      concreteVerifs = [];
      steelVerifs = [];
      concreteMap = new Map();
      steelMap = new Map();
      designResults = [];
      designMap = new Map();
      designSummary = null;
      dropCache();
    },

    /**
     * The project's design code or edition changed.
     *
     * Deliberately NOT invalidateAnalysis(): that clears the member contexts, and
     * clearing state the user did not ask to lose is the exact regression PR15 was
     * written to repair. The reinforcement itself lives on the model and is untouched
     * here — what stops being valid is the verdicts, because they were reached under a
     * different rule set.
     *
     * Bumping demandRevision is what forces every memoised verification to recompute
     * under the new adapter; the design table stays on screen, showing "not verified"
     * rather than a stale pass.
     */
    invalidateForCodeChange() {
      demandRevision++;
      runSummary = null;
      concreteVerifs = [];
      steelVerifs = [];
      concreteMap = new Map();
      steelMap = new Map();
      designResults = [];
      designMap = new Map();
      designSummary = null;
      dropCache();
    },

    // ── Retained demand ──
    /** Publish freshly computed member contexts (station demands + geometry). */
    setDemandData(next: Map<number, MemberContext>, issues: OrientationIssue[] = []) {
      if (outOfDate.size > 0) {
        const left = new Set([...outOfDate].filter((id) => !next.has(id) && !steelMap.has(id)));
        outOfDate = left;
        if (left.size === 0) outOfDateReason = null;
      }
      if (stillListed.size > 0) stillListed = new Set([...stillListed].filter((id) => !next.has(id)));
      contexts = next;
      orientationIssues = issues;
      demandRevision++;
      dropCache();
    },
    get contexts() { return contexts; },
    /** Members whose design was read against an analysis a change has since cleared. */
    get outOfDate(): ReadonlySet<number> { return outOfDate; },
    /** Members listed without a design when the analysis was cleared; read «not checked». */
    get stillListed(): ReadonlySet<number> { return stillListed; },
    /** What cleared it: a change to the structure, or to what design reads of it. */
    get outOfDateReason() { return outOfDateReason; },
    /** A member stops being out of date: it has a verdict against the analysis in force. */
    _settleOutOfDate(ids: Iterable<number>) {
      if (outOfDate.size === 0) return;
      const left = new Set(outOfDate);
      for (const id of ids) left.delete(id);
      if (left.size === outOfDate.size) return;
      outOfDate = left;
      if (left.size === 0) outOfDateReason = null;
    },
    contextFor(elementId: number): MemberContext | undefined { return contexts.get(elementId); },
    hasDemandFor(elementId: number): boolean { return contexts.has(elementId); },
    get orientationIssues() { return orientationIssues; },
    get orientationSuspectCount() { return new Set(orientationIssues.map(i => i.elementId)).size; },

    // ── Code-check baseline ──
    /**
     * Publish the code-check baseline (required steel, memos, P-M diagrams) and
     * stamp the analysis revision it belongs to.
     *
     * Unlike the old `setConcrete`, this does NOT wipe the unified results — that
     * behaviour made opening the report dialog erase the whole design table.
     */
    setDesignBaseline(
      concrete: ElementVerification[],
      normalized: MemberDesignResult[],
      summary: DesignCheckSummary | null,
      steel: SteelVerification[] = [],
    ) {
      concreteVerifs = concrete;
      steelVerifs = steel;
      rebuildLegacyMaps();
      if (steel.length) this._settleOutOfDate(steel.map((v) => v.elementId));
      designResults = normalized;
      designSummary = summary;
      rebuildDesignMap();
      baselineRevision = analysisRevision;
    },

    setSteel(verifs: SteelVerification[]) {
      steelVerifs = verifs;
      rebuildLegacyMaps();
      this._settleOutOfDate(verifs.map((v) => v.elementId));
    },
    /** Set unified design-check results (multi-code baseline). */
    setDesignResults(results: MemberDesignResult[], summary: DesignCheckSummary) {
      designResults = results;
      designSummary = summary;
      rebuildDesignMap();
      baselineRevision = analysisRevision;
    },

    // ── Design outcomes ──
    setDesignOutcomes(summary: DesignRunSummary | null) {
      runSummary = summary;
      // The designed columns' cages, on every beam's context: a beam's hooks keep clear of them
      // (`end-support-anchorage.ts`), as they did in the design run that produced these outcomes.
      const cages = new Map<number, number>();
      const colBars = new Map<number, { count: number; diameterMm: number }>();
      for (const [id, o] of summary?.outcomes ?? []) {
        if (contexts.get(id)?.elementType !== 'column') continue;
        const dia = columnCageDia(detailableReinforcement(o)?.rebar);
        if (dia > 0) cages.set(id, dia);
        const bars = columnBarsOf(detailableReinforcement(o)?.rebar);
        if (bars) colBars.set(id, bars);
      }
      const corners = new Map<number, BeamCornerRecord>();
      for (const [id, o] of summary?.outcomes ?? []) {
        const c = contexts.get(id);
        if (c?.elementType !== 'beam') continue;
        const rec = beamCornerRecord(detailableReinforcement(o)?.rebar, c.material.stirrupDia);
        if (rec) corners.set(id, rec);
      }
      // The beams the detailing will not lay: no design to detail (`detailableReinforcement`).
      const absent = new Set<number>();
      for (const [id, c] of contexts) {
        if (c.elementType === 'beam' && !detailableReinforcement(summary?.outcomes.get(id))) absent.add(id);
      }
      if ([...contexts.values()].some((c) => c.elementType === 'beam')) {
        contexts = new Map([...contexts].map(([id, c]) => [id, c.elementType === 'beam' ? { ...c, columnCages: cages, columnBars: colBars, beamCorners: corners, absentBeams: absent } : c]));
      }
      dropCache();
    },
    get runSummary() { return runSummary; },
    /**
     * The member's design outcome: this session's run, or else a refusal kept with the project.
     * A verified member comes back from its saved bars; a refused one has none, and without the
     * kept refusal it read, after a reopen, as a member with nothing wrong.
     */
    outcomeFor(elementId: number): MemberDesignOutcome | undefined {
      return runSummary?.outcomes.get(elementId) ?? refusalProvider?.(elementId);
    },

    // ── Provided-reinforcement verification (the PRIMARY status) ──
    providedFor,
    /** Invalidate one element's cached verification (after a rebar edit). */
    invalidateElement(elementId: number) {
      providedCache.delete(elementId);
      providedRevision++;
    },
    invalidateElements(ids: Iterable<number>) {
      let n = 0;
      for (const id of ids) { providedCache.delete(id); n++; }
      if (n > 0) providedRevision++;
    },

    /**
     * Honest display status. Provided-reinforcement verification takes priority
     * over the code-check baseline, because the baseline describes the steel the
     * code REQUIRES, not the steel the member HAS. Reading the baseline was the
     * actual trust bug: the viewport stayed green after a user weakened rebar.
     */
    localStatus(elementId: number): DisplayStatus {
      void providedRevision;
      // A steel member: its CIRSOC 301 verdict, when one ran against this analysis. A limit state
      // it left out reads «not evaluated» (`unavailable`), whatever the ratios that did run say.
      const steel = steelMap.get(elementId);
      if (steel) return steelMemberStatus(steel);
      const reinf = reinforcementProvider?.(elementId);
      // Designed against an analysis a change cleared: out of date, not «never checked».
      if (!contexts.has(elementId)) return outOfDate.has(elementId) ? 'stale' : 'unavailable';
      if (!reinf) return 'unavailable';
      const pv = providedFor(elementId);
      if (!pv || pv.strengthCheckCount === 0) return 'unavailable';
      if (pv.overallStatus === 'none') return 'unavailable';
      if (this.isBaselineStale) return 'stale';
      if (this.isContextStale(elementId)) return 'stale';
      /**
       * A proposal is a proposal, not a failure.
       *
       * Checked after staleness and before the verdict is returned, so the ordering matches
       * `statusOf`'s: a stale member is stale whatever its outcome, because the numbers behind
       * the verdict no longer describe the model.
       *
       * The predicate is `isKnownBiaxialLimitation` and it is the SAME one the detailing
       * status uses — imported, not restated. Both surfaces had to make this exception and for
       * a release only one of them did, which is precisely the drift a shared predicate exists
       * to prevent. It is narrow: a proposal that also fails on flexure or shear keeps `fail`,
       * because then something is wrong beyond the limitation the member declares.
       *
       * Nothing about the verdict changes. `providedFor` still says `fail`, the certificate is
       * still absent, `getDisplayRatio` still reports the utilisation. This decides one word.
       */
      if (pv.overallStatus === 'fail' && isKnownBiaxialLimitation({
        outcome: this.outcomeFor(elementId)?.outcome,
        verificationStatus: pv.overallStatus,
        verificationLimiting: failingLimits(pv.checks),
        limiting: [],
      })) {
        return 'provisional';
      }
      return pv.overallStatus;
    },

    /**
     * What holds the member short of conformity beyond its own section checks (`MemberHold`).
     * Read whatever the local checks say: a failing member held by an unvalidated analysis says
     * both things.
     */
    memberHolds(elementId: number): MemberHold[] {
      const holds: MemberHold[] = [];
      const v = contexts.get(elementId)?.slabColumnJoint;
      if (v?.verdict === 'pointJoint') holds.push({ kind: 'analysis', key: 'verdict.hold.analysis', params: { ...(v.params ?? {}) } });
      const open = detailingIssueProvider?.(elementId) ?? [];
      if (open.length) holds.push({ kind: 'detailing', key: 'verdict.hold.detailing', params: { n: open.length, keys: [...new Set(open)].join(', ') } });
      if (contexts.has(elementId)) holds.push(...deflectionHolds(elementId));
      const o = this.outcomeFor(elementId)?.outcome;
      if (o && o !== 'VERIFIED' && o !== 'PROVISIONAL_BIAXIAL') holds.push({ kind: 'refused', key: 'verdict.hold.refused', params: { outcome: o } });
      if (seismicSubstituteProvider?.(elementId)) holds.push({ kind: 'seismic', key: 'verdict.hold.seismic' });
      // §9.6.3.1 on a shallow beam: the engine exempts it, the clause does not. Held, never approved
      // and never failed on a rule the engine has not applied; the worst region names the numbers.
      const shallow = this.providedFor(elementId)?.shallowMinShear;
      if (shallow?.length) {
        const w = shallow.reduce((a, b) => (b.Vu / Math.max(b.phiVc, 1e-9) > a.Vu / Math.max(a.phiVc, 1e-9) ? b : a));
        holds.push({ kind: 'enginePending', key: 'verdict.hold.shallowMinShear', params: {
          h: Math.round(w.h * 1000), vu: w.Vu.toFixed(1), phiVc: w.phiVc.toFixed(1),
          av: w.Av.toFixed(2), avMin: w.AvMin.toFixed(2), s: (w.spacing * 100).toFixed(1),
        } });
      }
      return holds;
    },

    /**
     * The member's verdict: its local checks, what holds it, and the one status every count,
     * colour and badge follows. A favourable local status never survives a hold: a hold that
     * says the steel as built or the service behaviour does not conform fails the member; one
     * that says the member could not be verified (its analysis, its seismic provisions)
     * leaves it not verified. A refusal already reads as not verified (it has no bars).
     */
    memberVerdict(elementId: number): MemberVerdict {
      const local = this.localStatus(elementId);
      const sv = steelMap.get(elementId);
      const why = sv ? stabilityHold() : null;
      const holds: MemberHold[] = [...(combinationGaps().length ? [{ kind: 'combinations' as const, key: 'verdict.hold.combinations' }] : []), ...(sv ? [...(why ? [{ kind: 'refused' as const, key: why.key, params: why.params as MemberHold['params'] }] : []), ...steelHolds(sv), ...deflectionHolds(elementId)] : this.memberHolds(elementId))];
      const ctx = contexts.get(elementId);
      const assumptions: MemberAssumption[] = ctx?.elementType === 'beam' && ctx.lateral?.role === 'undeclared'
        ? [{ key: 'verdict.assume.lateral' }] : [];
      let status = local;
      if (local === 'ok' || local === 'warn') {
        if (holds.some((h) => FAILING_HOLDS.has(h.kind))) status = 'fail';
        else if (holds.length) status = 'unavailable';
      }
      return { status, local, holds, assumptions };
    },

    /** The member's verdict as one word (`memberVerdict`): what the table, the counts and the viewport read. */
    getDisplayStatus(elementId: number): DisplayStatus {
      return this.memberVerdict(elementId).status;
    },

    /**
     * Utilization for display: ALWAYS demand/capacity.
     *
     * Null when nothing can answer: no provided verification CARRYING A STRENGTH CHECK, and no
     * code-check baseline for the member. Not the same as "no reinforcement" — a member whose
     * provided verification ran and checked no strength falls through to the baseline exactly
     * as an unreinforced one does, and reads the same from here.
     *
     * Null ALSO when the utilization is not finite, and that is the fix this docstring used
     * to describe as pending.
     *
     * It used to return `99`. Ninety-nine is not a utilization anyone computed — it is "this
     * could not be computed" wearing the type of an answer, and it reached the design table
     * as a ratio and the 3-D viewer as a colour. A reader has no way to tell a sentinel from
     * a real number, and 99 is plausible on the wrong scale: it reads as "the demand is
     * ninety-nine times the capacity", which is catastrophic and false. The engine meant
     * "not computable".
     *
     * The decision the old comment deferred: every consumer decides for itself, and all four
     * already could. `DesignTable` prints `—` for null and draws no bar, `ChangedMembersPanel`
     * prints `—`, and both viewport paths already return early or pass null through to
     * `verificationStateColor`, which keeps colouring by STATE. Nothing is lost by saying
     * nothing: the member still reads as failing, through its status, which is the part that
     * was true.
     */
    getDisplayRatio(elementId: number): number | null {
      void providedRevision;
      const steel = steelMap.get(elementId);
      // A held steel member has no utilisation to show: the ratios that ran leave a limit state
      // out, or differ with a datum the section does not declare.
      if (steel) { const u = steelUtilization(steel); return steel.overallStatus !== 'held' && Number.isFinite(u) ? u : null; }
      const pv = providedFor(elementId);
      if (pv && pv.strengthCheckCount > 0) {
        return Number.isFinite(pv.worstUtilization) ? pv.worstUtilization : null;
      }
      // Fall back to the code-check baseline only for members with no rebar, and
      // only so the viewport can show *something* — the status stays 'unavailable'.
      const dr = designMap.get(elementId);
      // The baseline's ∞ (a check it could not evaluate) is no utilization either.
      return dr && Number.isFinite(dr.utilization) ? dr.utilization : null;
    },

    /** Aggregate counts for the summary bar. Never merges non-passing into pass. */
    get providedSummary(): ProvidedSummaryCounts {
      void providedRevision;
      const counts: ProvidedSummaryCounts = {
        ok: 0, warn: 0, fail: 0, held: 0, provisional: 0,
        unavailable: 0, stale: 0, total: 0, withReinforcement: 0,
      };
      for (const id of contexts.keys()) {
        counts.total++;
        if (reinforcementProvider?.(id)) counts.withReinforcement++;
        // Counted by the member's verdict, never by its local checks: a held member is not a pass.
        const v = this.memberVerdict(id);
        if ((v.local === 'ok' || v.local === 'warn') && v.status !== v.local) counts.held++;
        switch (v.status) {
          case 'ok': counts.ok++; break;
          case 'warn': counts.warn++; break;
          case 'fail': counts.fail++; break;
          case 'provisional': counts.provisional++; break;
          case 'stale': counts.stale++; break;
          default: counts.unavailable++; break;
        }
      }
      return counts;
    },

    /**
     * Worst utilization for an element, for the viewport colour map.
     * PROVIDED-FIRST: the previous implementation read `designMap`, i.e. the
     * auto-design status, which is "designed to pass" by construction and ignored
     * the user's actual reinforcement entirely.
     */
    getMaxRatio(elementId: number): number | null {
      return this.getDisplayRatio(elementId);
    },

    /** Overall status for an element (viewport labels). Provided-first. */
    getStatus(elementId: number): VerificationStatus | null {
      const d = this.getDisplayStatus(elementId);
      if (d === 'ok' || d === 'warn' || d === 'fail') return d;
      /**
       * A proposal reports the verdict underneath it here, and that is deliberate.
       *
       * This is the three-valued channel the 2-D/3-D labels read, and it has no room for a
       * fourth state. Returning null would erase the member from the labelled set entirely —
       * a member with steel in it showing nothing at all — which is worse than the strict
       * truth, which is that the verifier does refuse this steel. The surfaces that CAN carry
       * the distinction (the table, the summary bar, the detailing panel, the 3-D workspace)
       * all read `getDisplayStatus` and get `provisional` from it.
       */
      if (d === 'provisional') return 'fail';
      if (d === 'stale') {
        const pv = providedFor(elementId);
        return pv && pv.overallStatus !== 'none' ? pv.overallStatus : null;
      }
      return null;
    },

    /** Status derived purely from the code-check baseline (reports/back-compat). */
    getBaselineStatus(elementId: number): VerificationStatus | null {
      const dr = designMap.get(elementId);
      if (dr) return dr.status === 'held' ? null : dr.status;
      const cv = concreteMap.get(elementId);
      if (cv) return cv.overallStatus;
      const sv = steelMap.get(elementId);
      // A held steel verdict is neither of the three words: no baseline status.
      if (sv) return sv.overallStatus === 'held' ? null : sv.overallStatus;
      return null;
    },

    /** Utilization status under the approved convention (demand/capacity). */
    statusForUtilization(u: number): VerificationStatus { return utilizationStatus(u); },

    /**
     * Full reset. Used by explicit "new model" flows and tests. The model-mutation
     * hook uses `invalidateAnalysis()` instead so revisions keep advancing.
     */
    clear() {
      concreteVerifs = [];
      steelVerifs = [];
      concreteMap = new Map();
      steelMap = new Map();
      designResults = [];
      designMap = new Map();
      designSummary = null;
      contexts = new Map();
      orientationIssues = [];
      runSummary = null;
      baselineRevision = 0;
      outOfDate = new Set();
      outOfDateReason = null;
      stillListed = new Set();
      dropCache();
    },
  };
}

export const verificationStore = createVerificationStore();
