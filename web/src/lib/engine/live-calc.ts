import { unifiedPlates } from '../features';
import { hasSettlement, SETTLEMENT_CASE_ID } from './settlement-case';
import { errorText } from '../utils/error-text';
import { failureMayBeMechanism, knownIssueRefusal, knownIssueResultDisposition } from './known-issues';
/**
 * live-calc.ts — Extracted live-calculation logic from App.svelte.
 *
 * Provides two functions:
 *  - runLiveCalc()    — called inside the reactive $effect when liveCalc is ON
 *  - runGlobalSolve() — the manual solve: the 'stabileo-solve' global event, Calcular, and in 3D
 *                       Enter, the ribbon and the exports (`actions/solve.ts`)
 *
 * Both delegate to modelStore.solve / solve3D but encapsulate NaN-checking,
 * combination solving, diagram-type restoration and error handling so App.svelte
 * stays thin.
 */

import { noteSolve } from '../telemetry/instrument.svelte';
import { platePreparationError, prepareDeferredSolveSlabs } from '../store/solve-slabs';
import { ensurePhysicalModel } from '../store/plates-from-shells';
import { physicalPlates, platesNeedingMesh, preparePlatesForAnalysis, preparePlatesForAnalysisAsync } from '../store/physical-plates';
import { noteBaseSolveInput } from '../store/result-provenance';
import { syncDefinedLoadsForAnalysis } from '../store/defined-loads';
import { analysisBlockMessage } from '../store/analysis-blocks';
import { syncSubgradeSprings } from '../model/building/subgrade';
import { spectralOrSay } from '../actions/solve';
import { nodesOnMembers } from './nodes-on-members';
import { localizeEngineText } from '../i18n/engine-text';
import { modelStore, resultsStore, uiStore } from '../store';
import { instability } from '../store/instability.svelte';
import { recheckStore } from '../store/recheck.svelte';
import { is3DWorkspace } from '../utils/workspace';
import { requestAutosave } from '../store/autosave-service';
import { publishCombinations3D, activePerCombo3D } from '../store/active-results';
import { t, tp } from '../i18n';
import { initSolver, isWasmReady, combineResults3D } from './wasm-solver';
import { computeGoverning2D, computeGoverning3D } from './governing-case';
import { hasNonlinearBehaviour } from './member-behaviour';
import { allLoadsResult3D } from './shell-combos';
import { certifiableInputOf, hasLoadCarrying3D, markAllLoads } from './solver-service';
import { singleSolveFactors } from './case-effects';
import { reportManualSolveDiagnostics, reportModelDiagnostics } from './solve-diagnostics';
import { solveForEdu } from '../../components/edu/edu-solver';
import { hasInvalid2DDisplacements, hasInvalid3DDisplacements } from '../geometry/coordinate-system';
import { analysisCost, hasExperimentalCrane, refusedOutright, type AnalysisCost } from './analysis-cost';
import { solveProgress, type SolvePhase } from '../store/solve-progress.svelte';
import { basicFindings, reviewCount } from '../pro/diagnostics-list';
import { onCaseSolved } from './solver-pool';
import { captureSolveSteps, onSolveStep } from './solve-steps';
import { trackLiveSolve } from './live-calc-state';

// ─── Helpers ──────────────────────────────────────────────────────────────

function formatSolveTiming(timings: any): string {
  if (!timings) return '';
  const totalMs =
    typeof timings.totalMs === 'number' ? timings.totalMs :
    typeof timings.total_us === 'number' ? timings.total_us / 1000 :
    typeof timings.totalUs === 'number' ? timings.totalUs / 1000 :
    null;
  if (totalMs == null || !Number.isFinite(totalMs)) return '';
  return totalMs >= 1000
    ? ` (${(totalMs / 1000).toFixed(2)} s)`
    : ` (${totalMs.toFixed(1)} ms)`;
}

const VALID_2D_DIAGRAMS = ['deformed', 'moment', 'shear', 'axial', 'colorMap', 'axialColor'] as const;
const VALID_3D_DIAGRAMS = ['deformed', 'momentY', 'momentZ', 'shearY', 'shearZ', 'axial', 'torsion', 'axialColor', 'colorMap'] as const;

// ─── Stale-response discipline ─────────────────────────────────────────────
// Solves are async now: while a solve is in flight the user can keep editing
// (bumping modelStore.modelVersion) or trigger a newer solve. Each solve
// request captures what it solves and a monotonically increasing request
// id; results are written to the stores only if both are still current.
let solveRequestSeq = 0;

/**
 * What a solve reads: the model, and the settings it reads besides it. Self-weight on or off (and
 * its case) clears the results without moving the model version (App.svelte), and a solve in
 * flight then published its answer without self-weight under the switch.
 */
function solveInputKey(): string {
  return [
    modelStore.modelVersion, uiStore.analysisMode, uiStore.includeSelfWeight, uiStore.selfWeightCaseId,
    uiStore.axisConvention3D, uiStore.drawPlane2D,
  ].join('|');
}

function nextSolveGuard(): () => boolean {
  const inputAtStart = solveInputKey();
  const requestId = ++solveRequestSeq;
  return () => solveInputKey() !== inputAtStart || requestId !== solveRequestSeq;
}

/** How a manual solve ended. */
export type GlobalSolveOutcome =
  /** `combinationsLeftOut`: the model's combinations were to be solved and were not, and why. */
  | { ok: true; combinationsLeftOut: string | null }
  /**
   * Not started: `overBudget`, its results would not fit the browser's memory (`analysis-cost.ts`), `force`
   * solves anyway unless it is refused outright; `experimental`, the model's crane combination is pending
   * correction and the person has not accepted solving it as an experiment (`acceptExperimental`).
   */
  | { ok: false; error: string; overBudget?: AnalysisCost; experimental?: true };

/** The last manual solve's failure, and what it was a failure of. */
let lastFailure: { input: string; error: string } | null = null;

/**
 * Why the last manual solve failed, while the model and its settings are still what it failed on.
 * An export asked for right after PRO's solve failed (`pro/export-results.ts` then
 * `actions/solve.ts` `ensureResults`) solved the same model again: the same failure, said twice.
 */
export function lastSolveFailure(): string | null {
  return lastFailure && lastFailure.input === solveInputKey() ? lastFailure.error : null;
}

// ─── Live Calc (reactive $effect) ─────────────────────────────────────────

/**
 * Execute live calculation (auto-solve on model change).
 * Called from the $effect in App.svelte when liveCalc is enabled.
 * Sets results/errors directly on the stores, unless the solve went stale
 * (model edited or a newer solve started while it was in flight).
 *
 * @param analysisMode  Current analysis mode ('2d' | '3d' | 'edu')
 * @param axisConvention3D  Current 3D axis convention string
 * @param prevDiagram  Diagram type the user was viewing before clear() — restored after solve
 */
export function runLiveCalc(analysisMode: string, axisConvention3D: string, prevDiagram?: string): Promise<void> {
  return trackLiveSolve(() => liveCalc(analysisMode, axisConvention3D, prevDiagram));
}

async function liveCalc(analysisMode: string, axisConvention3D: string, prevDiagram?: string): Promise<void> {
  if (manualSolves > 0) { deferredLive = [analysisMode, axisConvention3D, prevDiagram]; return; }
  // Skip if model is incomplete (e.g., mid-example-load after clear but before fixture applied)
  const hasElements = is3DWorkspace(analysisMode) ? hasLoadCarrying3D(modelStore.model) : modelStore.elements.size > 0;
  if (modelStore.nodes.size < 2 || !hasElements) { resultsStore.releaseScreen(); return; }
  // Floor loads kept as definitions, current before the guard is taken: the edit that started this
  // solve may not have been rewritten yet (`store/defined-loads.ts`).
  if (is3DWorkspace(analysisMode)) {
    if (unifiedPlates()) ensurePhysicalModel();
    const blocked = analysisBlockMessage();
    if (blocked) {
      nextSolveGuard();
      resultsStore.clear3D();
      uiStore.liveCalcError = blocked;
      return;
    }
    syncDefinedLoadsForAnalysis();
    syncSubgradeSprings();
  }
  const isStale = nextSolveGuard();
  try {
    if (is3DWorkspace(analysisMode)) {
      await liveCalc3D(axisConvention3D, isStale);
    } else {
      await liveCalc2D(isStale);
    }
    if (isStale()) return;
    const is3DMode = is3DWorkspace(analysisMode);
    if (!(is3DMode ? resultsStore.results3D : resultsStore.results)) resultsStore.releaseScreen();
    // What was on screen before the edit cleared it: diagram, case, combination.
    // Only onto results: a solve that published none (WASM not ready, an error,
    // NaN displacements) leaves the view waiting for the next one.
    if (resultsStore.pendingView) {
      if (is3DMode ? resultsStore.results3D : resultsStore.results) resultsStore.restoreView(is3DMode);
      return;
    }
    // Restore the diagram type the user was viewing before clear() reset it to 'none'.
    // Only restore if it's a valid diagram for the current mode — and only if
    // nothing is showing: a diagram picked while the solve was running (a slow
    // space model under Explore) is the user's latest choice, and restoring
    // the one captured when the solve was queued put it back to the deformed shape.
    if (prevDiagram && prevDiagram !== 'none' && resultsStore.diagramType === 'none') {
      const is3D = is3DWorkspace(analysisMode);
      const validList: readonly string[] = is3D ? VALID_3D_DIAGRAMS : VALID_2D_DIAGRAMS;
      if (validList.includes(prevDiagram)) {
        resultsStore.diagramType = prevDiagram as any;
      }
    }
  } catch (err: any) {
    if (!isStale()) {
      if (is3DWorkspace(analysisMode)) resultsStore.clear3D(); else resultsStore.clear();
      uiStore.liveCalcError = errorText(err, t('error.unknown'));
    }
  }
}

async function publishCasesOnly3D(leftHand: boolean, isPro: boolean, isStale: () => boolean): Promise<string | null> {
  const cases = await modelStore.solveCasesOnly3D(uiStore.includeSelfWeight, leftHand, isPro, isPro ? spectralOrSay() : undefined, { isCancelled: isStale });
  if (isStale()) return t('results.editedDuringSolve');
  if (typeof cases === 'string') return cases;
  resultsStore.setCombinationResults3D(cases.perCase, new Map(), null, [], cases.refusals);
  return [...cases.refusals.values()].join('\n') || null;
}

async function liveCalc3D(axisConvention: string, isStale: () => boolean): Promise<void> {
  if (!isWasmReady()) {
    initSolver().catch((err) => {
      console.error('[liveCalc3D] WASM initialization failed:', err);
      uiStore.liveCalcError = err?.message ?? t('error.unknown');
    });
    return;
  }
  const isPro = uiStore.analysisMode === 'pro';
  // A plate with no mesh, or one out of date, is not in the model the solve reads: results now would
  // leave it out. Live calc does not mesh behind an edit; the manual analysis does.
  const unmeshed = platesNeedingMesh({ coarse: false });
  if (unmeshed.length > 0) {
    uiStore.liveCalcError = tp('plates.liveNeedsMesh', { n: unmeshed.length });
    return;
  }
  // The live calc solves only what the manual solve may: never past memory, never a crane not accepted.
  const refused = solveRefusal();
  if (refused) { resultsStore.clear3D(); uiStore.liveCalcError = refused.error; return; }
  const r = await modelStore.solve3DAsync(uiStore.includeSelfWeight, axisConvention === 'leftHand', isPro, { isCancelled: isStale });
  if (isStale()) return;
  const baseError = typeof r === 'string' ? r : !r ? t('results.emptyModelError')
    : hasInvalid3DDisplacements(r.displacements) ? t('results.numericError3d') : null;
  if (baseError) {
    resultsStore.clear3D();
    uiStore.liveCalcError = baseError;
  } else if (r && typeof r !== 'string') {
    resultsStore.setResults3D(r, true);
  }

  /*
   * The combinations, when what was on screen was one of them (or a case, or
   * the envelope): the 3D live calc skips them otherwise, as the model may be
   * large, but re-solving a combination's view to the unit-factor loads would
   * show a different state under the same controls.
   */
  if (!modelStore.model.combinations.length) {
    if (uiStore.showLoadCasePicker && modelStore.loadCases.length) {
      const error = await publishCasesOnly3D(axisConvention === 'leftHand', isPro, isStale);
      if (!isStale() && error) uiStore.liveCalcError = [baseError, error].filter(Boolean).join('\n');
    }
    return;
  }
  if (baseError) return;
  const v = resultsStore.pendingView;
  if (v && (v.view !== 'single' || v.caseId !== null)) {
    const combo = hasNonlinearBehaviour(modelStore.model)
      ? await modelStore.solveCombinations3DParallel(uiStore.includeSelfWeight, axisConvention === 'leftHand', isPro, undefined, { isCancelled: isStale })
      : modelStore.solveCombinations3D(uiStore.includeSelfWeight, axisConvention === 'leftHand', isPro);
    if (isStale()) return;
    if (typeof combo === 'string' || !combo) {
      uiStore.liveCalcError = errorText(combo, t('results.emptyModelError'));
      return;
    }
    if (combo && typeof combo !== 'string') {
      resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
      const comboNames = new Map<number, string>();
      for (const c of modelStore.model.combinations) comboNames.set(c.id, c.name);
      // Over what design reads (`activePerCombo3D`): never a service or an SRSS or ABS combination.
      resultsStore.setGoverning3D(computeGoverning3D(activePerCombo3D(), comboNames));
    }
  }
}

async function liveCalc2D(isStale: () => boolean): Promise<void> {
  const r = await modelStore.solveAsync(uiStore.includeSelfWeight, uiStore.drawPlane2D);
  if (isStale()) return;
  if (typeof r === 'string') {
    uiStore.liveCalcError = r;
    return;
  }
  if (!r) return;

  if (hasInvalid2DDisplacements(r.displacements as Array<{ ux: number; uz?: number; uy?: number; ry?: number; rz?: number }>)) {
    uiStore.liveCalcError = t('results.numericError');
    return;
  }

  resultsStore.setResults(r, true);

  // Auto-solve combinations if defined (sync single WASM call — the model
  // cannot drift while it runs, so no extra stale check is needed here)
  if (modelStore.model.combinations.length || (uiStore.showLoadCasePicker && modelStore.loadCases.length)) {
    const combo = modelStore.solveLoadSets2D(uiStore.includeSelfWeight, uiStore.drawPlane2D);
    if (typeof combo === 'string' || !combo) {
      uiStore.liveCalcError = errorText(combo, t('results.emptyModelError'));
      return;
    }
    if (combo && typeof combo !== 'string') {
      resultsStore.setCombinationResults(combo.perCase, combo.perCombo, combo.envelope);
      const comboNames = new Map<number, string>();
      for (const c of modelStore.model.combinations) comboNames.set(c.id, c.name);
      resultsStore.setGoverning2D(computeGoverning2D(combo.perCombo, comboNames));
    }
  }
}

// ─── Global Solve (manual "Calcular" button) ─────────────────────────────

/**
 * Solve the structure manually (Calcular, and in 3D Enter, the ribbon and the exports through
 * `actions/solve.ts`). Handles 2D and 3D, combinations, toasts and mobile panel, and says how it
 * ended. Throws only when the solver cannot be started.
 */
/**
 * The shell's pending live calc (App.svelte debounces it after each edit), cancelled by every manual
 * solve: Enter, the ribbon, an export, the re-run. A live calc firing during the manual solve would
 * supersede it under the solve guard, and the manual solve would report "the model changed" for a
 * model nobody touched, or publish the live calc's single solve in its place.
 */
let cancelPendingLiveCalc: (() => void) | null = null;
let manualSolves = 0;
let latestRun = 0;
let deferredLive: [string, string, string | undefined] | null = null;
let solvedInput: string | null = null;

export function registerLiveCalcCanceller(cancel: (() => void) | null): void {
  cancelPendingLiveCalc = cancel;
}

let solveDone: ((ok: boolean) => void) | null = null;

/** Told when a solve asked for (not a live recalculation) ends, whether it solved; null stops it. */
export function onGlobalSolveDone(listener: ((ok: boolean) => void) | null): void { solveDone = listener; }

/** The manual solve running, and the input it reads: a second ask on the same input joins it. */
let inFlight: { key: string; outcome: Promise<GlobalSolveOutcome> } | null = null;

/**
 * The manual solve. Asked again while one runs on the same model and settings (Calculate pressed
 * while the AI panel's solve runs, a sheet's re-solve), it joins the one running instead of
 * superseding it, so neither is thrown away; asked on a changed input, it supersedes it, and the
 * superseded one answers that it was superseded, never with the newer model's results.
 */
/**
 * The model the person accepted an experimental crane solve for: another model (opened, replaced, a new
 * tab) asks again; its own edits do not, or the steel sheet's corrections would stop at each new profile.
 */
let acceptedExperimental: number | null = null;
const modelKey = () => modelStore.loadEpoch;

/** Said where every solve is said, the card included, when a solve is not started: no entry point drops it. */
function notStarted(outcome: Extract<GlobalSolveOutcome, { ok: false }>): GlobalSolveOutcome {
  if (__PUBLIC_FEATURES__.proPlatesUnified) { solveProgress.begin(); solveProgress.finish({ ok: false, error: outcome.error, warnings: 0, notStarted: true }); }
  return outcome;
}

/**
 * Why the model may not be solved now, or null: past the memory a tab gets (outright), past the
 * budget unless forced, or an experimental crane combination not accepted for this model. Every
 * path that solves the whole model asks it first: the manual solve, the live calc, the design's.
 */
export function solveRefusal(options: { force?: boolean } = {}): Extract<GlobalSolveOutcome, { ok: false }> | null {
  const cost = analysisCost(modelStore.model);
  const params = { combinations: cost.combinations, members: cost.members, gb: (cost.bytes / 1e9).toFixed(1), budget: (cost.budget / 1e9).toFixed(1) };
  if (refusedOutright(cost)) return { ok: false, error: tp('solve.overBudgetRefused', params), overBudget: cost };
  if (!options.force && cost.bytes > cost.budget) return { ok: false, error: tp('solve.overBudget', params), overBudget: cost };
  if (hasExperimentalCrane(modelStore.model) && acceptedExperimental !== modelKey()) return { ok: false, error: t('solve.craneExperimental'), experimental: true };
  return null;
}

export async function runGlobalSolve(options: { directBase?: boolean; force?: boolean; acceptExperimental?: boolean } = {}): Promise<GlobalSolveOutcome> {
  const outOfBudget = solveRefusal({ force: options.force });
  if (outOfBudget?.overBudget) return notStarted(outOfBudget);
  if (options.acceptExperimental) acceptedExperimental = modelKey();
  const refused = solveRefusal({ force: options.force });
  if (refused) return notStarted(refused);
  const key = `${modelStore.loadEpoch}|${solveInputKey()}|${options.directBase ? 1 : 0}`;
  if (inFlight && inFlight.key === key) return inFlight.outcome;
  const outcome = runGlobalSolveNow(options);
  const mine = { key, outcome };
  inFlight = mine;
  try { return await outcome; } finally { if (inFlight === mine) inFlight = null; }
}

async function runGlobalSolveNow(options: { directBase?: boolean }): Promise<GlobalSolveOutcome> {
  manualSolves++;
  const run = ++latestRun;
  const latest = () => run === latestRun;
  const showProgress = __PUBLIC_FEATURES__.proPlatesUnified;
  const step: ProgressStep = (phase, done = 0, total = 0) => {
    if (showProgress && latest()) solveProgress.step(phase, done, total);
  };
  solvedInput = null;
  solvedSummary = '';
  if (showProgress) {
    solveProgress.begin();
    onCaseSolved((done, total) => step('cases', done, total));
    onSolveStep(step);
  }
  let outcome: GlobalSolveOutcome | undefined;
  try {
    outcome = await globalSolve(options, { latest, step });
    return outcome;
  } catch (e) {
    outcome = { ok: false, error: e instanceof Error ? e.message : String(e) };
    throw e;
  } finally {
    manualSolves--;
    if (latest()) solveDone?.(!!outcome?.ok);
    if (showProgress && latest()) {
      onCaseSolved(null);
      onSolveStep(null);
      const warnings = outcome?.ok ? solveNoticeCount() : 0;
      const error = outcome && !outcome.ok ? outcome.error : '';
      solveProgress.finish(outcome?.ok ? { ok: true, warnings, summary: solvedSummary } : { ok: false, error, warnings });
      if (error) uiStore.dismissToastsSaying(error);
    }
    const held = deferredLive;
    if (manualSolves === 0 && held) {
      deferredLive = null;
      if (solveInputKey() !== solvedInput) void runLiveCalc(...held);
    }
  }
}

type ProgressStep = (phase: Exclude<SolvePhase, 'done' | 'failed'>, done?: number, total?: number) => void;

/** What a finished solve left to read, where the mode shows it. */
export function solveNoticeCount(): number {
  if (uiStore.analysisMode === 'pro') return reviewCount(uiStore.is3DWorkspace).total;
  return basicFindings(uiStore.is3DWorkspace).filter((g) => g.first.severity !== 'info').length;
}

let solvedSummary = '';

/** A solve that went well: said by its card where there is one, and by a toast where there is not. */
function announceSolved(headline: string, detail: string, timing: string, classification = ''): void {
  solvedSummary = classification ? `${classification} · ${detail}` : detail;
  if (!__PUBLIC_FEATURES__.proPlatesUnified) uiStore.toast(`${headline}${classification && ` — ${classification}`}${timing} — ${detail}`, 'success');
}

function refuseSpatialMesh(error: string): GlobalSolveOutcome {
  nextSolveGuard();
  resultsStore.clear3D();
  uiStore.toast(error, 'error');
  return { ok: false, error };
}

async function globalSolve(options: { directBase?: boolean }, run: { latest: () => boolean; step: ProgressStep }): Promise<GlobalSolveOutcome> {
  const startedAt = performance.now();
  cancelPendingLiveCalc?.();
  // A solve that was asked for the combinations and did not get them must not end the stale state
  // (`store/recheck.svelte.ts`): its single-solve publish stamps the project, so the stamp before it
  // is put back below. Every entry point, not only the re-check's re-run.
  const stampBefore = recheckStore.capture();
  if (uiStore.is3DWorkspace) {
    const deferredError = prepareDeferredSolveSlabs(uiStore.analysisMode, message => uiStore.toast(message, 'info'));
    if (deferredError) return refuseSpatialMesh(deferredError);
    // Physical plates with no mesh or an out-of-date one (`store/physical-plates.ts`): meshed here,
    // once for the whole solve and before its inputs are taken, or the solve stops and says which.
    if (unifiedPlates()) run.step('mesh');
    const p = unifiedPlates() ? await preparePlatesForAnalysisAsync(ensurePhysicalModel) : preparePlatesForAnalysis();
    if (!run.latest()) return { ok: false, error: t('results.editedDuringSolve') };
    if (!p.ok) return refuseSpatialMesh(platePreparationError(p));
    if (p.stale?.length) uiStore.toast(tp('plates.analysisStale', { names: p.stale.join(', ') }), 'info', undefined, true);
    if (p.meshed > 0) {
      const kept = physicalPlates().length - p.meshed;
      uiStore.toast(tp(kept > 0 ? 'plates.meshedAtAnalysisKept' : 'plates.meshedAtAnalysis', { n: p.meshed, cells: p.cells, kept }), 'info');
    }
  }
  // Floor loads kept as definitions are rewritten first when the model moved under them, so the
  // guard below starts from the model that is solved (`store/defined-loads.ts`).
  if (uiStore.is3DWorkspace) {
    const error = analysisBlockMessage();
    if (error) {
      nextSolveGuard();
      resultsStore.clear3D();
      uiStore.toast(error, 'error');
      return { ok: false, error };
    }
    syncDefinedLoadsForAnalysis();
    syncSubgradeSprings();
  }
  // Supersede any in-flight solve (live calc or an earlier manual solve).
  cancelPendingLiveCalc?.();
  const isStale = nextSolveGuard();
  const input = solveInputKey();
  solvedInput = input;

  // Pre-solve model hygiene, for the modes that had none. The PRO exclusion
  // is inside `reportModelDiagnostics` itself, so this call site — like the
  // one in `actions/solve.ts` — cannot forget it.
  //
  // Deliberately here and not in `runLiveCalc`: live calc re-solves on every
  // edit, so the same warning would fire on each keystroke of a half-built
  // model. A manual solve is the moment the user asserts the model is ready.
  reportModelDiagnostics();
  let outcome: GlobalSolveOutcome;
  if (uiStore.is3DWorkspace) {
    await ensureWasmReady('runGlobalSolve');
    outcome = await globalSolve3D(isStale, options.directBase ?? false, run.step);
  } else if (uiStore.analysisMode === 'edu') {
    // Education owns its own solve lifecycle (results are withheld until the
    // student answers), so dispatch to it explicitly.
    //
    // This used to be a bare `return`, on the assumption that edu-solver's own
    // window listener had already fired on the same 'stabileo-solve' event.
    // That made correctness depend on listener-registration order — and
    // edu-solver only registered on EducativePanel mount, so a solve dispatched
    // before mount silently did nothing at all. A direct call has no ordering
    // hazard and cannot double-solve.
    solveForEdu();
    return { ok: true, combinationsLeftOut: null };
  } else {
    outcome = await globalSolve2D(isStale);
  }
  if (!isStale()) {
    lastFailure = outcome.ok ? null : { input, error: outcome.error };
    if (!outcome.ok) resultsStore.releaseScreen();
    resultsStore.restoreView(uiStore.is3DWorkspace);
  }
  if (!isStale() && (!outcome.ok || outcome.combinationsLeftOut !== null)) recheckStore.restoreStamp(stampBefore);
  // A solve is minutes of computed state produced by one click. Waiting for the 30 s timer
  // to notice is how a run gets lost to a closed tab.
  void requestAutosave('solve');
  noteSolve(outcome.ok, startedAt);
  return outcome;
}

async function ensureWasmReady(context: string): Promise<void> {
  if (isWasmReady()) return;
  try {
    console.warn(`[${context}] WASM solver not ready, initializing now...`);
    await initSolver();
  } catch (err: any) {
    console.error(`[${context}] WASM initialization failed:`, err);
    throw new Error(err?.message || t('toast.solverInitFailed'));
  }
}

/**
 * The action a failed solve's message offers when the model is a mechanism: cutting the members
 * at the nodes they pass, which is how a first model usually falls apart, else the kinematic panel.
 */
function solveErrorAction(msg: string): string | undefined {
  if (!isMechanismError(msg)) return undefined;
  return nodesOnMembers(modelStore.nodes, modelStore.elements.values()).length > 0 ? 'split-at-nodes' : 'kinematic';
}

/** Detect if an error message is mechanism/hipostatic-related */
function isMechanismError(msg: string): boolean {
  const lc = msg.toLowerCase();
  return lc.includes('mecanismo') || lc.includes('hipostática') || lc.includes('singular') || lc.includes('inestable')
    || lc.includes('mechanism') || lc.includes('hypostatic') || lc.includes('unstable');
}

async function globalSolve3D(isStale: () => boolean, directBase: boolean, step: ProgressStep): Promise<GlobalSolveOutcome> {
  const isPro = uiStore.analysisMode === 'pro';
  const leftHand = uiStore.axisConvention3D === 'leftHand';
  // Basic with load cases off shows no combinations: none are solved.
  const hasCombos = modelStore.model.combinations.length > 0 && uiStore.showLoadCasePicker;
  const t0 = performance.now();
  // Superseded: an edit, a setting or a newer solve. Nothing was published.
  const stale: GlobalSolveOutcome = { ok: false, error: t('results.editedDuringSolve') };
  const failed = (error: string): GlobalSolveOutcome => ({ ok: false, error });

  let announceSingle: (() => void) | undefined;
  const runSingleSolve = async (): Promise<GlobalSolveOutcome> => {
    step('single');
    const r = await modelStore.solve3DAsync(uiStore.includeSelfWeight, leftHand, isPro, { isCancelled: isStale });
    if (isStale()) return stale;
    if (typeof r === 'string') {
      uiStore.toast(knownIssueRefusal(r) ?? localizeEngineText(r), 'error', solveErrorAction(r));
      // Name the mechanism, when that is what stopped it (`store/instability.svelte.ts`).
      if (isPro) { if (failureMayBeMechanism(r)) instability.explain(uiStore.includeSelfWeight, leftHand); else instability.clear(); }
      return failed(knownIssueRefusal(r) ?? localizeEngineText(r));
    }
    if (!r) {
      uiStore.toast(t('results.emptyModelError'), 'error');
      return failed(t('results.emptyModelError'));
    }
    instability.clear();
    if (hasInvalid3DDisplacements(r.displacements as Array<{ ux: number; uy: number; uz: number }>)) {
      uiStore.toast(t('results.numericError3d'), 'error');
      return failed(t('results.numericError3d'));
    }
    resultsStore.setResults3D(r);
    const timeStr = formatSolveTiming(r.timings);
    announceSingle = () => announceSolved(t('results.analysis3dSuccess'), `${r.elementForces.length} ${t('results.bars')}, ${r.reactions.length} ${t('results.reactions')}`, timeStr);
    reportManualSolveDiagnostics(r.solverDiagnostics);
    return { ok: true, combinationsLeftOut: null };
  };

  /** The combinations and "All loads" published, or why the combinations could not be had. */
  const runComboSolve = async (): Promise<GlobalSolveOutcome | string> => {
    // Version guard: capture the model's mutation epoch right before dispatching
    // the async solve. If the model changed while the (worker-based) combo solve
    // was in flight, the result below describes a superseded model — publishing
    // it would resurrect pre-edit forces as current over whatever the mid-flight
    // edit already cleared. Discard silently instead (no fallback re-solve, no
    // toast): the next live-calc pass / manual solve will pick up the new model.
    const solveEpoch = modelStore.modelVersion;
    const solveStep = captureSolveSteps?.();
    step('cases', 0, modelStore.model.loadCases.length);
    // A nonlinear base solve keeps its own worker session, so only a linear one runs beside the cases.
    const baseBeside = directBase && !hasNonlinearBehaviour(modelStore.model)
      ? modelStore.solve3DAsync(uiStore.includeSelfWeight, leftHand, isPro, { isCancelled: isStale })
      : null;
    baseBeside?.catch(() => {});
    const comboResult = await modelStore.solveCombinations3DParallel(uiStore.includeSelfWeight, leftHand, isPro, isPro ? spectralOrSay() : undefined, { isCancelled: isStale });
    if (isStale()) return stale;
    if (typeof comboResult === 'string') return comboResult;
    if (!comboResult) return t('results.emptyModelError');
    if (modelStore.modelVersion !== solveEpoch) return stale;

    // "All loads" is an unfactored physical load state, the single solve's (`case-effects.ts`
    // `singleSolveModel`). Only a linear model can reuse the sum of independently solved cases:
    // one-way members and lifting/curved supports need the active set of the combined loads,
    // including settlements exactly once. And the sum is taken at the single solve's factors
    // (`singleSolveFactors`): at 1 each, a composite case's parts were counted twice. Where no
    // factors give it (a notional case, the older self-weight switch on several dead-load cases),
    // the single solve is solved.
    // A reproduction must keep the original arithmetic: a sum of case solves is not bit-for-bit
    // identical to solving all loads together, even for a linear model.
    const listedFactors = directBase || hasNonlinearBehaviour(modelStore.model) ? null : singleSolveFactors(modelStore.model.loadCases, {
      // The rows a solve reads are PRO's; elsewhere the older switch (`analysisFor`).
      legacySelfWeight: uiStore.includeSelfWeight && !(isPro && modelStore.model.analysis?.selfWeight),
    });
    const factors = [...(listedFactors ?? [])].filter(([, factor]) => factor !== 0).map(([caseId, factor]) => ({ caseId, factor }));
    if (hasSettlement(modelStore.supports.values())) factors.push({ caseId: SETTLEMENT_CASE_ID, factor: 1 });
    let firstCaseResult;
    const direct = listedFactors === null || factors.length === 0 || factors.some(({ caseId }) => {
      const result = comboResult.perCase.get(caseId);
      return !result || knownIssueResultDisposition(result).refused;
    });
    if (direct) {
      const single = await (baseBeside ?? modelStore.solve3DAsync(uiStore.includeSelfWeight, leftHand, isPro, { isCancelled: isStale }));
      if (isStale() || modelStore.modelVersion !== solveEpoch) return stale;
      if (typeof single === 'string') return single;
      firstCaseResult = single;
    } else {
      const only = factors.length === 1 && factors[0]!.factor === 1 ? comboResult.perCase.get(factors[0]!.caseId) : null;
      const combined = only ? null : combineResults3D(factors, comboResult.perCase, modelStore.plates);
      firstCaseResult = only ?? (combined ? allLoadsResult3D(combined, comboResult.perCase, modelStore.plates, factors) : null);
      // No single solve returned this sum: the discretization estimate reads the one it stands for.
      if (firstCaseResult) markAllLoads(firstCaseResult, comboResult.perCase, factors);
    }
    if (!firstCaseResult) return t('results.emptyModelError');
    if (solveStep) await solveStep('publish');
    if (isStale() || modelStore.modelVersion !== solveEpoch) return stale;
    // The same check the single solve makes, on everything this path would publish: the base and
    // every case and combination. A NaN here goes back as the combinations' failure, and the
    // single-solve fallback refuses a NaN base by itself.
    const invalid = (r: { displacements: unknown[] }) => hasInvalid3DDisplacements(r.displacements as Array<{ ux: number; uy: number; uz: number }>);
    if (invalid(firstCaseResult) || [...comboResult.perCase.values(), ...comboResult.perCombo.values()].some(invalid)) {
      return t('results.numericError3d');
    }

    resultsStore.setResults3D(firstCaseResult);
    // A case, or the sum of the cases, has no engine input of its own: the provenance names the
    // direct single solve's (store/result-provenance.ts), so reports carry engine hashes and the
    // CLI reproduce has an input to run.
    noteBaseSolveInput((direct ? certifiableInputOf(firstCaseResult) : null) ?? modelStore.singleSolveInput3D(uiStore.includeSelfWeight, leftHand, isPro),
      direct ? 'direct' : 'case-superposition');
    publishCombinations3D(comboResult);

    const elapsed = performance.now() - t0;
    const timeStr = elapsed >= 1000 ? (elapsed / 1000).toFixed(2) + ' s' : elapsed.toFixed(0) + ' ms';
    const nBars = firstCaseResult?.elementForces.length ?? 0;
    const nReac = firstCaseResult?.reactions.length ?? 0;
    announceSolved(t('results.analysis3dSuccess'), `${nBars} ${t('results.bars')}, ${nReac} ${t('results.reactions')} + ${comboResult.perCombo.size} ${t('results.combinations')}`, ` (${timeStr})`);
    reportManualSolveDiagnostics(firstCaseResult.solverDiagnostics);
    return { ok: true, combinationsLeftOut: null };
  };

  if (hasCombos) {
    let error: string;
    try {
      const combo = await runComboSolve();
      if (typeof combo !== 'string') return combo;
      error = errorText(combo, t('results.emptyModelError'));
    } catch (e) {
      if (isStale()) return stale;
      error = errorText(e, t('results.emptyModelError'));
    }
    resultsStore.clear3D();
    // Preserve the independent single-load solve, but the requested combination
    // analysis failed. Neither its outcome nor its toast may claim success.
    await runSingleSolve();
    if (isStale()) return stale;
    uiStore.toast(error, 'error');
    return { ok: false, error };
  }

  const single = await runSingleSolve();
  if (isStale()) return stale;
  if (!single.ok) resultsStore.clear3D();
  if (uiStore.showLoadCasePicker && modelStore.loadCases.length) {
    const error = await publishCasesOnly3D(leftHand, isPro, isStale);
    if (isStale()) return stale;
    if (error) {
      // A base solve that failed has said so already: the cases failing too are not a second notice.
      if (single.ok) uiStore.toast(error, 'error');
      return failed(single.ok ? error : single.error + '\n' + error);
    }
  }
  announceSingle?.();
  return single;
}

async function globalSolve2D(isStale: () => boolean): Promise<GlobalSolveOutcome> {
  const r = await modelStore.solveAsync(uiStore.includeSelfWeight, uiStore.drawPlane2D);
  if (isStale()) return { ok: false, error: t('results.editedDuringSolve') };
  if (typeof r === 'string') {
    uiStore.toast(knownIssueRefusal(r) ?? localizeEngineText(r), 'error', solveErrorAction(r));
    return { ok: false, error: knownIssueRefusal(r) ?? localizeEngineText(r) };
  }
  if (!r) {
    uiStore.toast(t('results.emptyModelError'), 'error');
    return { ok: false, error: t('results.emptyModelError') };
  }

  if (hasInvalid2DDisplacements(r.displacements as Array<{ ux: number; uz?: number; uy?: number; ry?: number; rz?: number }>)) {
    uiStore.toast(t('results.numericError'), 'error', 'kinematic');
    return { ok: false, error: t('results.numericError') };
  }

  resultsStore.setResults(r);

  const kin = modelStore.kinematicResult;
  let classText = '';
  if (kin) {
    if (kin.classification === 'isostatic') classText = t('results.isostatic');
    else if (kin.classification === 'hyperstatic') classText = `${t('results.hyperstatic')} (${t('results.degree')} ${kin.degree})`;
  }

  // Auto-solve combinations if defined
  let comboText = '';
  let combinationsLeftOut: string | null = null;
  if (modelStore.model.combinations.length || (uiStore.showLoadCasePicker && modelStore.loadCases.length)) {
    const comboResult = modelStore.solveLoadSets2D(uiStore.includeSelfWeight, uiStore.drawPlane2D);
    if (typeof comboResult === 'string') combinationsLeftOut = knownIssueRefusal(comboResult) ?? localizeEngineText(comboResult);
    else if (!comboResult) combinationsLeftOut = t('results.emptyModelError');
    else {
      resultsStore.setCombinationResults(comboResult.perCase, comboResult.perCombo, comboResult.envelope);
      const comboNames = new Map<number, string>();
      for (const c of modelStore.model.combinations) comboNames.set(c.id, c.name);
      resultsStore.setGoverning2D(computeGoverning2D(comboResult.perCombo, comboNames));
      comboText = ` + ${comboResult.perCombo.size} ${t('results.combinations')}`;
    }
  }

  const timeStr = formatSolveTiming(r.timings);
  if (combinationsLeftOut) {
    uiStore.toast(combinationsLeftOut, 'error');
    return { ok: false, error: combinationsLeftOut };
  }
  announceSolved(t('results.calcSuccess'), `${r.elementForces.length} ${t('results.bars')}, ${r.reactions.length} ${t('results.reactions')}${comboText}`, timeStr, classText);

  // Show solver warnings/errors as separate toasts
  reportManualSolveDiagnostics(r.solverDiagnostics);
  return { ok: true, combinationsLeftOut };
}
