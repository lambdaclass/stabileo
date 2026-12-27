import { resultsStore } from '../store/results.svelte';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { promptLabel } from './capabilities/limits';
import type { ArtifactView } from './client';

export type ViewedKind = 'case' | 'combination' | 'envelope' | 'sum';

/** Which results a figure was read from, and the revision of the model they were solved for. */
export interface ViewedResults {
  kind: ViewedKind;
  /** The case or combination's id and name; null for an envelope or a sum. */
  id: number | null;
  name: string | null;
  /** How many load cases a sum adds, or combinations an envelope takes its maxima from. */
  count: number;
  modelRevision: number;
}

const solvedCases = () => (uiStore.is3DWorkspace ? resultsStore.perCase3D : resultsStore.perCase);
const solvedCombos = () => (uiStore.is3DWorkspace ? resultsStore.perCombo3D : resultsStore.perCombo);
const loadedCases = () => new Set(modelStore.loads.map((l) => (l.data as { caseId?: number }).caseId ?? 1));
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
  return { kind: 'sum', id: null, name: null, count: loaded.size, modelRevision };
}

/** The same in words for the AI: an envelope is no state in equilibrium and a sum of cases no design state, and it is told so. */
export function viewedLine(v: ViewedResults): string {
  const named = v.name ? ` ${JSON.stringify(promptLabel(v.name))}` : '';
  const what = v.kind === 'case' ? `load case${named}`
    : v.kind === 'combination' ? `combination${named}`
    : v.kind === 'envelope' ? `the envelope of the ${v.count} combinations: absolute maxima, not a state in equilibrium`
    : `the ${v.count} load cases added together without factors: not a load case, a combination or a design state`;
  return `These figures are of ${what}. Model revision ${v.modelRevision}.`;
}

/** The same for the artifact a review reads. */
export function artifactView(v: ViewedResults | null = viewedResults()): ArtifactView | null {
  if (!v) return null;
  return { kind: v.kind, name: v.name === null ? null : promptLabel(v.name), count: v.count, modelRevision: v.modelRevision, note: viewedLine(v) };
}

/** The vertical reaction of each solved load case, for a sum that hides them. */
export function verticalByCase(max = 12): Array<{ name: string; fz: number }> {
  const out: Array<{ name: string; fz: number }> = [];
  const loaded = loadedCases();
  for (const [id, r] of solvedCases()) {
    const fz = (r.reactions as Array<{ fz?: number; rz?: number }>).reduce((sum, x) => sum + (x.fz ?? x.rz ?? 0), 0);
    if (loaded.has(id) || Math.abs(fz) > 0.05) out.push({ name: promptLabel(caseName(id) ?? `case ${id}`), fz });
  }
  return out.slice(0, max);
}

/** Shows the results a figure was read from, when they are still there. */
export function showViewed(v: ViewedResults): boolean {
  if (v.modelRevision !== modelStore.modelVersion) return false;
  if (v.kind === 'envelope') resultsStore.activeView = 'envelope';
  else if (v.kind === 'combination' && v.id !== null && solvedCombos().has(v.id)) { resultsStore.activeComboId = v.id; resultsStore.activeView = 'combo'; }
  else if (v.kind === 'case' && v.id !== null && solvedCases().has(v.id)) resultsStore.activeCaseId = v.id;
  else if (v.kind === 'sum') { resultsStore.activeCaseId = null; resultsStore.activeView = 'single'; }
  else return false;
  return true;
}
