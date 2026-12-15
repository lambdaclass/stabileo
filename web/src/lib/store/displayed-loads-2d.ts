/**
 * Applied loads of a plane static result, for the 2D free-body view and its figure: the loads the
 * plane solve that gave the result was given (`solver-service.ts` `buildSolverLoads2D`), so the
 * free body drawn with them balances. The 3D counterpart is `displayed-loads-3d.ts`.
 *
 *   a case          its own loads, and the self-weight when Basic's rule puts it in that case;
 *   a combination   its cases' loads and weight, each times its factor (the combination is the
 *                   factored sum of the cases' results, `combineResults`);
 *   the single solve every load once, and the weight once when it is on;
 *   an envelope     none: no state of equilibrium (`despieceNote2D`).
 *
 * The plane solve takes each case's own loads: a case's includes, notional loads and reduction
 * are read by the space solve only (`case-effects.ts`), and are not drawn here either.
 *
 * The result is matched by identity against the solve's, never read off the selection alone.
 */
import { isMagnitudeCombination } from '../engine/result-scopes';
import { sumCombinationFactors } from '../engine/wasm-solver';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { uiStore } from './ui.svelte';
import { selfWeightFor, selfWeightMemberLoads } from '../engine/self-weight';
import { GRAVITY_SELF_WEIGHT } from '../engine/analysis-settings';
import type { AnalysisResults } from '../engine/types';
import { scaledLoad } from '../model/loads/load-magnitudes';
import type { Load, LoadCombination } from './model.svelte';
import type { DespieceNote } from './displayed-loads-3d';

export type PlaneLoadSelection = { kind: 'case'; id: number } | { kind: 'combo'; id: number } | { kind: 'single' } | { kind: 'envelope' } | { kind: 'other' };

function which2D(r: AnalysisResults): PlaneLoadSelection {
  const s = resultsStore;
  const { cases, combos } = s.displaySets2D;
  if (r === s.envelope?.maxAbsResults || (r === s.results && s.activeView === 'envelope')) return { kind: 'envelope' };
  if (s.activeView === 'combo' && s.activeComboId !== null && combos.get(s.activeComboId) === r) return { kind: 'combo', id: s.activeComboId };
  if (s.activeView === 'single' && s.activeCaseId !== null && cases.get(s.activeCaseId) === r) return { kind: 'case', id: s.activeCaseId };
  if (r === s.singleResults) return { kind: 'single' };
  for (const [id, v] of combos) if (v === r) return { kind: 'combo', id };
  for (const [id, v] of cases) if (v === r) return { kind: 'case', id };
  return { kind: 'other' };
}

/** What the free body of `r` (the result on screen when absent) cannot claim; null for a static state. */
export function despieceNote2D(r: AnalysisResults | null | undefined = resultsStore.results): DespieceNote | null {
  return r && which2D(r).kind === 'envelope' ? 'envelope' : null;
}

/** The applied loads of `r`, the result on screen when absent; none for a result of no one load state. */
export function displayedLoads2D(r: AnalysisResults | null | undefined = resultsStore.results): readonly Load[] {
  if (!r) return modelStore.loads;
  const resolve = resultsStore.screenModelFor(r)?.planeLoads ?? capturePlaneLoads(modelStore.loads);
  return resolve(which2D(r));
}

export function capturePlaneLoads(loads: readonly Load[]): (selection: PlaneLoadSelection) => Load[] {
  const include = uiStore.includeSelfWeight;
  const model = modelStore.model;
  const firstId = loads.reduce((max, load) => Math.max(max, load.data.id), 0) + 1_000_000;
  const weight = include ? selfWeightMemberLoads(model, [{ caseId: 0, ...GRAVITY_SELF_WEIGHT }], { plane: true, firstId }) : [];
  const analysis = modelStore.solveAnalysis(false, include);
  const weightedCases = new Set(model.loadCases.filter(lc => selfWeightFor({ analysis }, lc, include).length > 0).map(lc => lc.id));
  const combinations = new Map(model.combinations.map(c => [c.id, { method: c.method, factors: c.factors.map(f => ({ ...f })) }]));
  return selection => {
    if (selection.kind === 'single') return [...loads, ...weight];
    if (selection.kind !== 'case' && selection.kind !== 'combo') return [];
    const combo = selection.kind === 'combo' ? combinations.get(selection.id) : undefined;
    if (selection.kind === 'combo' && (!combo || isMagnitudeCombination(combo))) return [];
    return factoredPlaneLoads(selection, combo, loads, weightedCases, weight);
  };
}

function factoredPlaneLoads(w: Extract<PlaneLoadSelection, { id: number }>, combo: Pick<LoadCombination, 'factors'> | undefined, loads: readonly Load[], weightedCases: Set<number>, weight: Load[]): Load[] {
  const factors = new Map(sumCombinationFactors(combo?.factors ?? [{ caseId: w.id, factor: 1 }])
    .map(({ caseId, factor }) => [caseId, factor]));
  const out: Load[] = [];
  for (const load of loads) {
    const k = factors.get(load.data.caseId ?? 1) ?? 0;
    if (k !== 0) out.push(k === 1 ? load : scaledLoad(load, k));
  }
  for (const [caseId, k] of factors) {
    if (k === 0 || !weightedCases.has(caseId)) continue;
    for (const load of weight) {
      const factored = scaledLoad(load, k);
      out.push({ ...factored, data: { ...factored.data, caseId } } as Load);
    }
  }
  return out;
}
