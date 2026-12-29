import { resultsStore } from '../store/results.svelte';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { selfWeightFor } from '../engine/self-weight';
import { promptLabel } from './capabilities/limits';
import type { ArtifactView } from './client';

export type ViewedKind = 'case' | 'combination' | 'envelope' | 'sum';

/** The kinds of load case that act at once: dead, live and roof live. */
const ACT_TOGETHER: ReadonlySet<string> = new Set(['D', 'L', 'Lr']);

/** Which results a figure was read from, and the revision of the model they were solved for. */
export interface ViewedResults {
  kind: ViewedKind;
  /** The case or combination's id and name; null for an envelope or a sum. */
  id: number | null;
  name: string | null;
  /** How many load cases a sum adds, or combinations an envelope takes its maxima from. */
  count: number;
  /** A sum of cases that can act at once (dead and live loads): with wind, snow or an earthquake among them it is no state at all. */
  together?: boolean;
  modelRevision: number;
}

const solvedCases = () => (uiStore.is3DWorkspace ? resultsStore.perCase3D : resultsStore.perCase);
const solvedCombos = () => (uiStore.is3DWorkspace ? resultsStore.perCombo3D : resultsStore.perCombo);
const loadedCases = () => {
  const weighing = { analysis: modelStore.solveAnalysis(uiStore.analysisMode === 'pro', uiStore.includeSelfWeight) };
  return new Set([
    ...modelStore.loads.map((l) => (l.data as { caseId?: number }).caseId ?? 1),
    ...modelStore.model.loadCases.filter((c) => selfWeightFor(weighing, c, uiStore.includeSelfWeight).length > 0).map((c) => c.id),
  ]);
};
const caseName = (id: number) => modelStore.model.loadCases.find((c) => c.id === id)?.name ?? null;

/** The results on screen: a load case, a combination, the envelope of the combinations, or every load case added without factors. Null with none. */
export function viewedResults(): ViewedResults | null {
  if (!(uiStore.is3DWorkspace ? resultsStore.results3D : resultsStore.results)) return null;
  const modelRevision = modelStore.modelVersion;
  if (resultsStore.activeView === 'envelope') return { kind: 'envelope', id: null, name: null, count: solvedCombos().size, modelRevision };
  if (resultsStore.activeView === 'combo') {
    const id = resultsStore.activeComboId;
    if (id === null || !solvedCombos().has(id)) return null;
    return { kind: 'combination', id, name: modelStore.model.combinations.find((c) => c.id === id)?.name ?? null, count: 1, modelRevision };
  }
  if (resultsStore.activeCaseId !== null) {
    const id = resultsStore.activeCaseId;
    return solvedCases().has(id) ? { kind: 'case', id, name: caseName(id), count: 1, modelRevision } : null;
  }
  const loaded = loadedCases();
  if (loaded.size <= 1) {
    const id = loaded.size === 1 ? [...loaded][0]! : null;
    return { kind: 'case', id, name: id === null ? null : caseName(id), count: 1, modelRevision };
  }
  const kinds = new Map(modelStore.model.loadCases.map((c) => [c.id, c.type]));
  return { kind: 'sum', id: null, name: null, count: loaded.size, together: [...loaded].every((id) => ACT_TOGETHER.has(String(kinds.get(id)))), modelRevision };
}

/** The same in words for the AI: an envelope is no state in equilibrium and a sum of cases no design state, and it is told so. */
export function viewedLine(v: ViewedResults): string {
  const named = v.name ? ` ${JSON.stringify(promptLabel(v.name))}` : '';
  const what = v.kind === 'case' ? `load case${named}`
    : v.kind === 'combination' ? `combination${named}`
    : v.kind === 'envelope' ? `the envelope of the ${v.count} combinations: absolute maxima, not a state in equilibrium`
    : `the ${v.count} load cases added together without factors: not a load case, a combination or a design state`;
  if (v.kind === 'sum' && v.together === false) return `The results on screen add ${v.count} load cases without factors, some of which never act together (wind, snow, an earthquake or others): no figure is given for that sum. ${solvedCases().size > 0 ? 'What each case does alone follows' : 'The cases were not solved one by one, so there is no figure of any of them either'}. Model revision ${v.modelRevision}.`;
  return `These figures are of ${what}. Model revision ${v.modelRevision}.`;
}

/** The same for the artifact a review reads. */
export function artifactView(v: ViewedResults | null = viewedResults()): ArtifactView | null {
  if (!v) return null;
  return { kind: v.kind, name: v.name === null ? null : promptLabel(v.name), count: v.count, modelRevision: v.modelRevision, note: viewedLine(v) };
}

/** The reaction of each solved load case, vertical and horizontal, for a sum that hides them. */
export function reactionsByCase(max = 16): Array<{ name: string; fz: number; fh: number }> {
  const out: Array<{ name: string; fz: number; fh: number }> = [];
  const loaded = loadedCases();
  for (const [id, r] of solvedCases()) {
    const rows = r.reactions as Array<{ fx?: number; fy?: number; fz?: number; rx?: number; rz?: number }>;
    const fz = rows.reduce((sum, x) => sum + (x.fz ?? x.rz ?? 0), 0);
    const fh = Math.hypot(rows.reduce((sum, x) => sum + (x.fx ?? x.rx ?? 0), 0), rows.reduce((sum, x) => sum + (x.fz === undefined ? 0 : x.fy ?? 0), 0));
    if (loaded.has(id) || Math.abs(fz) > 0.05 || fh > 0.05) out.push({ name: promptLabel(caseName(id) ?? `case ${id}`), fz, fh });
  }
  return out.slice(0, max);
}

/** Shows the results a figure was read from, when they are still there. */
export function showViewed(v: ViewedResults): boolean {
  if (v.modelRevision !== modelStore.modelVersion) return false;
  if (v.kind === 'envelope') resultsStore.activeView = 'envelope';
  else if (v.kind === 'combination' && v.id !== null && solvedCombos().has(v.id)) { resultsStore.activeComboId = v.id; resultsStore.activeView = 'combo'; }
  else if (v.kind === 'case' && v.id !== null && solvedCases().has(v.id)) resultsStore.activeCaseId = v.id;
  else if (v.kind === 'case' && loadedCases().size <= 1) { resultsStore.activeCaseId = null; resultsStore.activeView = 'single'; }
  else if (v.kind === 'sum') { resultsStore.activeCaseId = null; resultsStore.activeView = 'single'; }
  else return false;
  return true;
}
