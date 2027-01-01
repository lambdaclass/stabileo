import type { SolverDiagnosticMsg } from './client';
import type { DraftFinding } from './draft-check';

export interface AppliedOutcome {
  /** What the chat says, and the count it says it with. */
  key: 'ai.applied' | 'ai.appliedWithIssues' | 'ai.appliedIncomplete' | 'ai.appliedNotSolved';
  tone: 'success' | 'warning';
  n: number;
  /** What «Fix issues» sends the AI: the solver's findings, why the analysis did not run, and where the model is not the building asked for. */
  diagnostics: SolverDiagnosticMsg[];
}

/**
 * What a draft applied came to. A solve that stopped before the solver (a stair on a slab it does
 * not share nodes with, a plate it could not mesh) gives its reason as an error to fix; a draft
 * whose model is not the one asked for (a stair end's reaction on nothing, a slab missing) is never
 * called applied and solved without saying so, however cleanly the solver ran.
 */
export function appliedOutcome(o: {
  solvedError: string | null;
  results: boolean;
  solver: ReadonlyArray<{ code: string; severity: string; message: string }>;
  findings: readonly DraftFinding[];
  /** The analysis was refused for a choice only the person can make, the drawing plane: nothing for the assistant to fix. */
  awaitsPerson?: boolean;
  /** The reactions solved are not the load the tool was told: solved is not verified, and it is not said as a success. */
  loadDiffers?: boolean;
  /** The model applied is not what the message of the turn states: it is not said as a success. */
  requestDiffers?: boolean;
}): AppliedOutcome {
  const solver = o.solver.filter((d) => d.severity === 'error' || d.severity === 'warning').map((d) => ({ code: d.code, severity: d.severity, message: d.message }) as SolverDiagnosticMsg);
  const wrong = o.findings.filter((f) => f.severity === 'error').map((f) => ({ code: 'DRAFT_NOT_AS_ASKED', severity: 'error', message: f.text }) as SolverDiagnosticMsg);
  const refused = !o.results && o.solvedError && !o.awaitsPerson ? [{ code: 'ANALYSIS_REFUSED', severity: 'error', message: o.solvedError } as SolverDiagnosticMsg] : [];
  const diagnostics = [...refused, ...wrong, ...solver];
  if (!o.results) return { key: 'ai.appliedNotSolved', tone: 'warning', n: diagnostics.length, diagnostics };
  if (wrong.length) return { key: 'ai.appliedIncomplete', tone: 'warning', n: wrong.length, diagnostics };
  if (solver.length) return { key: 'ai.appliedWithIssues', tone: 'warning', n: solver.length, diagnostics };
  if (o.loadDiffers) return { key: 'ai.applied', tone: 'warning', n: 0, diagnostics };
  if (__PUBLIC_FEATURES__.aiRequestCheck && o.requestDiffers) return { key: 'ai.applied', tone: 'warning', n: 0, diagnostics };
  return { key: 'ai.applied', tone: 'success', n: 0, diagnostics };
}
