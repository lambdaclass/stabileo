/**
 * What PRO's Diagnostics lists, and the one count every other place says: the findings about the
 * model (identical messages grouped into one) that are not mere information, plus the notices
 * about the results.
 */
import type { SolverDiagnostic } from '../engine/types';
import { checkModel } from '../engine/model-diagnostics';
import { mergeFindings } from '../engine/model-findings';
import { reviewModelSanity, sanityDiagnostics } from '../engine/model-sanity';
import { plateDiagnostics, zoneDiagnostics } from '../store/plate-diagnostics';
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { uiStore } from '../store/ui.svelte';
import { t, i18n } from '../i18n';
import { knownIssueMessage } from '../engine/known-issue-message';

export interface DiagnosticGroup {
  key: string;
  first: SolverDiagnostic;
  items: SolverDiagnostic[];
}

export function modelChecks(): SolverDiagnostic[] {
  void (modelStore.nodes.size + modelStore.elements.size + modelStore.supports.size + modelStore.loads.length + modelStore.materials.size
    + modelStore.sections.size + modelStore.model.loadCases.length + (modelStore.model.plates?.size ?? 0) + (modelStore.model.quads?.size ?? 0));
  return checkModel({
    nodes: modelStore.nodes,
    elements: modelStore.elements,
    materials: modelStore.materials,
    sections: modelStore.sections,
    supports: modelStore.supports,
    loads: modelStore.loads as never,
    loadCases: modelStore.model.loadCases,
    plates: modelStore.model.plates,
    quads: modelStore.model.quads,
    connectors: modelStore.model.connectors,
    constraints: modelStore.model.constraints,
    groups: modelStore.model.groups,
    combinations: modelStore.combinations,
    selfWeightCaseIds: (modelStore.analysis?.selfWeight ?? []).map((w) => w.caseId),
  });
}

/** The engine's sanity review of the model on the canvas and its results; null when it cannot run. */
export function modelSanityReview() {
  const perCase = resultsStore.perCase3D;
  return reviewModelSanity({
    model: { ...(modelStore.model as object), nodes: modelStore.nodes, elements: modelStore.elements, materials: modelStore.materials,
      sections: modelStore.sections, supports: modelStore.supports, loads: modelStore.loads, loadCases: modelStore.model.loadCases } as never,
    perCase,
    single: perCase.size === 0 ? resultsStore.results3D : null,
    modal: resultsStore.modalResult3D,
    includeSelfWeight: uiStore.includeSelfWeight,
    leftHand: uiStore.axisConvention3D === 'leftHand',
  });
}

function sanityChecks(is3D: boolean): SolverDiagnostic[] {
  if (!is3D) return [];
  const reviewed = modelSanityReview();
  return reviewed ? sanityDiagnostics(reviewed.report, reviewed.shellKeys, t, i18n.locale) : [];
}

/** Every finding about the model, the gates' and the solver's, one per finding; the result notices (`known_issue`) are listed on their own. */
export function collectDiagnostics(is3D: boolean): SolverDiagnostic[] {
  const general = is3D ? resultsStore.diagnostics3D : resultsStore.diagnostics;
  const solver = is3D ? resultsStore.solverDiagnostics3D : resultsStore.solverDiagnostics;
  const fromGates = is3D ? resultsStore.structuredDiagnostics3D : resultsStore.structuredDiagnostics;
  void modelStore.modelVersion; void modelStore.model.groups;
  const objects = is3D ? [...plateDiagnostics(t), ...zoneDiagnostics(t)] : [];
  const notices = __PUBLIC_FEATURES__.proPlatesUnified
    ? (is3D ? resultsStore.knownIssues3D : resultsStore.knownIssues).messages : [];
  const gateFindings = fromGates.filter(finding => finding.code !== 'known_issue'
    || finding.elementIds?.length || finding.nodeIds?.length || finding.shellKeys?.length || finding.objects?.length
    || !notices.includes(finding.message));
  return [...objects, ...mergeFindings([...modelChecks(), ...sanityChecks(is3D)], general, solver, gateFindings)];
}

/** A message with its numbers left out: "DOF 648 (node 121)…" and "DOF 649 (node 121)…" say the same thing. */
export function numbersMasked(text: string): string {
  return text.replace(/\d+(?:[.,]\d+)?/g, '…');
}

/** Findings that say the same thing (one per plate, say) as one group, in the order they first appear. */
export function groupDiagnostics(list: readonly SolverDiagnostic[]): DiagnosticGroup[] {
  const groups = new Map<string, DiagnosticGroup>();
  for (const d of list) {
    const key = `${d.severity}\u0000${d.source}\u0000${d.code}\u0000${numbersMasked(d.message)}`;
    const g = groups.get(key);
    if (g) g.items.push(d);
    else groups.set(key, { key, first: d, items: [d] });
  }
  return [...groups.values()];
}

const GRAVITY: Record<string, number> = { error: 0, warning: 1 };

/** Basic's list of what the solve said: the gates', the solver's and the notices, one group for each thing said, the gravest first. */
export function basicFindings(is3D: boolean): DiagnosticGroup[] {
  const notices = is3D ? resultsStore.knownIssues3D : resultsStore.knownIssues;
  const found: SolverDiagnostic[] = [
    ...(is3D ? resultsStore.diagnostics3D : resultsStore.diagnostics),
    ...(is3D ? resultsStore.structuredDiagnostics3D : resultsStore.structuredDiagnostics),
    ...(is3D ? resultsStore.solverDiagnostics3D : resultsStore.solverDiagnostics),
  ].map((d) => ({ ...d, source: '' as never, message: 'phase' in d && typeof d.phase === 'string' ? knownIssueMessage({ ...d, phase: d.phase } as never) : d.message }) as SolverDiagnostic);
  for (const message of notices.messages) {
    if (!found.some((d) => d.message === message)) found.push({ source: '' as never, code: 'known_issue', message, severity: notices.refused ? 'error' : 'warning' } as SolverDiagnostic);
  }
  return groupDiagnostics(found).sort((a, b) => (GRAVITY[a.first.severity] ?? 2) - (GRAVITY[b.first.severity] ?? 2));
}

export { withoutIssueRef } from './diagnostic-text';

export interface ReviewCount { model: number; results: number; total: number }

export function countReviewFindings(findings: readonly SolverDiagnostic[], notices: readonly string[]): ReviewCount {
  const results = new Set(notices);
  const model = findings.filter(d => d.severity !== 'info' && !(d.code === 'known_issue' && results.has(d.message))).length;
  return { model, results: results.size, total: model + results.size };
}

export function reviewCount(is3D: boolean): ReviewCount {
  const groups = groupDiagnostics(collectDiagnostics(is3D));
  const notices = is3D ? resultsStore.knownIssues3D : resultsStore.knownIssues;
  return countReviewFindings(groups.map(g => g.first), notices.messages);
}
