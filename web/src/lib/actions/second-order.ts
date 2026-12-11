/**
 * The Basic mode's P-Δ and critical load as the advanced panel runs them: with the reader's
 * settings in 2D, and the first-mode B₂ added to the space P-Δ.
 */
import type { SolverInput } from '../engine/types';
import type { SolverInput3D } from '../engine/types-3d';
import { runPDelta2D, type SoPDeltaResult } from '../engine/second-order/run-pdelta';
import { runBuckling2D, type SoBucklingResult } from '../engine/second-order/run-buckling';
import { firstModeB2, type SoSettings } from '../engine/second-order/settings';
import { solveBuckling3D } from '../engine/wasm-solver';
import { refusedWithCode } from '../engine/containment-error';
import { secondOrderSettings } from '../store/second-order.svelte';
import { modelStore, resultsStore } from '../store';
import type { DrawPlane } from '../geometry/plane-projection';
import { explainedSteps } from '../store/explained-steps.svelte';
import { openExplainedMethod } from './step-wizards';
import { tp } from '../i18n';

/** 2D P-Δ with the panel's settings; a sentence when the chosen method cannot take the model. */
export function pdeltaBasic2D(includeSelfWeight: boolean, plane: DrawPlane): SoPDeltaResult | string | null {
  const input = modelStore.buildSolverInput(includeSelfWeight, plane);
  if (!input) return null;
  const got = runPDelta2D(input, secondOrderSettings.snapshot());
  return got.ok ? got.result : tp(got.reason.key, got.reason.params);
}

export function bucklingBasic2D(input: SolverInput): SoBucklingResult | string {
  const s = secondOrderSettings.snapshot();
  const got = runBuckling2D(input, s);
  return got.ok ? got.result : tp(got.reason.key, got.reason.params);
}

/** The space P-Δ with B₂ = 1/(1 − 1/λ₁) from its first buckling factor, as the plane one reports it. When the buckling solve fails, B₂ is unknown, `isStable` is null (not checked) and the reason travels in `bucklingError`. */
export function withFirstModeB2<R extends { b2Factor: number; isStable: boolean }>(input: SolverInput3D, result: R): Omit<R, 'isStable'> & { isStable: boolean | null; secondOrder?: { lambda1: number | null; b2: number; bucklingError?: string } } {
  let lambda1: number;
  try {
    lambda1 = solveBuckling3D(input, 1).modes[0]?.loadFactor ?? NaN;
    if (!Number.isFinite(lambda1) && lambda1 !== Infinity) throw new Error('no buckling mode');
  } catch (e) {
    if (!refusedWithCode(e, 'no_compressed_elements')) return { ...result, b2Factor: NaN, isStable: result.isStable === false ? false : null, secondOrder: { lambda1: null, b2: NaN, bucklingError: String((e as Error)?.message ?? e) } };
    lambda1 = Infinity;
  }
  const b2 = firstModeB2(lambda1);
  return { ...result, b2Factor: b2, isStable: result.isStable && lambda1 > 1, secondOrder: { lambda1, b2 } };
}

export function currentSecondOrder(selected: 'pdelta' | 'buckling' | null) {
  if (resultsStore.pdeltaResult) return 'pdelta';
  if (resultsStore.bucklingResult) return 'buckling';
  return selected;
}

export function runPlaneSecondOrder(kind: 'pdelta' | 'buckling', run: () => void): 'pdelta' | 'buckling' | null {
  const published = () => kind === 'pdelta' ? resultsStore.pdeltaResult : resultsStore.bucklingResult;
  const before = published();
  run();
  const after = published();
  if (after && after !== before) return kind;
  if (resultsStore.pdeltaResult) resultsStore.clearPDelta();
  if (resultsStore.bucklingResult) resultsStore.clearBuckling();
  return null;
}

/** Open one of the second-order explained methods over the model on screen, with the panel's assumptions. */
export function openSecondOrderSteps(methodId: string, s: Pick<SoSettings, 'method' | 'axialRigid'> = secondOrderSettings.snapshot()): void {
  openExplainedMethod(methodId);
  explainedSteps.setOption('axialRigid', s.axialRigid);
  if (methodId.endsWith('-kg')) explainedSteps.setOption('chord', s.method === 'string');
}

export function rerunSecondOrder(runPDelta: () => void, runBuckling: () => void, selected: 'pdelta' | 'buckling' | null = null): void {
  const kind = currentSecondOrder(selected);
  if (!kind) return;
  resultsStore.clearAdvanced();
  if (kind === 'pdelta') runPDelta();
  else runBuckling();
}
