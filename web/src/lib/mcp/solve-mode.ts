/**
 * Which of the app's two 3D solves a model takes. PRO's reads what Basic's leaves out: rigid
 * diaphragms and the other constraints, connectors, plates, the project's own self-weight rules and its
 * response-spectrum cases. A model with none of them is solved as Basic does, and the two give the same.
 */
import { modelStore } from '../store/model.svelte';
import { isStandingPlaneModel } from '../store/materialize-space';
import { dynamicInput } from '../store/dynamic-input';
import type { SpectralCaseDef } from '../engine/spectral-case';
import { physicalPlates } from '../store/physical-plates';
import { uiStore } from '../store/ui.svelte';
import { ToolRefusal } from './refusal';

export function needsProSolve(): boolean {
  const m = modelStore.model;
  return m.analysis?.selfWeight !== undefined || !!m.constraints?.length || !!m.connectors?.size
    || !!m.plates?.size || !!m.quads?.size || physicalPlates().length > 0 || m.loadCases.some((c) => !!c.spectral);
}

/** Sets the mode the loaded model is solved in, its load cases shown so its combinations are solved. Coordinates are read as written, z up: a model all at z = 0 is a plan, not an elevation. */
export function setSolveMode(): void {
  uiStore.analysisMode = needsProSolve() ? 'pro' : '3d';
  uiStore.useNative3DPresentation();
  uiStore.loadCasesEnabled = true;
}

/** A project drawn in the plane, whose y is a height, written in space coordinates as the app shows and solves it. */
export function standUpPlaneProject(): void {
  if (!isStandingPlaneModel(modelStore.model as never)) return;
  uiStore.useUpright2DIn3DPresentation();
  modelStore.ensureSpaceCoordinates();
}

/** A project saved in Basic: its self-weight is Basic's switch, and a rule left by a visit to PRO is not read. */
export function dropRuleOfBasicProject(): void {
  if (uiStore.analysisMode === 'pro' || modelStore.model.analysis?.selfWeight === undefined) return;
  const { selfWeight: _left, ...rest } = modelStore.model.analysis;
  modelStore.model.analysis = Object.keys(rest).length ? rest : undefined;
}

/** A model PRO's solve takes states its self-weight; one that does not yet gets Basic's rule, as it was being solved with. */
export function stateSelfWeight(): void {
  if (!needsProSolve() || modelStore.model.analysis?.selfWeight !== undefined) return;
  const spectral = new Set(modelStore.model.loadCases.filter((c) => c.spectral).map((c) => c.id));
  modelStore.adoptAnalysis({ selfWeight: (modelStore.solveAnalysis(false, uiStore.includeSelfWeight)?.selfWeight ?? []).filter((w) => !spectral.has(w.caseId)) });
}

/** Whether the model's response-spectrum cases are computed here: each on a spectrum the project carries, in a model without constraints. */
export function spectralComputed(): boolean {
  const m = modelStore.model;
  const cases = m.loadCases.filter((c) => !!c.spectral);
  const carried = new Set((m.dynamics?.spectra ?? []).map((s) => s.id));
  return cases.length > 0 && !m.constraints?.length
    && cases.every((c) => { const s = (c.spectral as SpectralCaseDef).source; return s.kind === 'user' && carried.has(s.spectrumId); });
}

/** What the response-spectrum cases leave out of the mass, said when there is any. */
export function massLeftOut(): string[] {
  const stated = !!modelStore.model.massSource;
  if (!stated) return ['The model states no mass source, so its response-spectrum cases take the members\' own weight as the only mass. If the structure carries anything else, the seismic forces here are too low: state it with set_project_rules mass_source.'];
  const { report } = dynamicInput();
  return report.excludedNodalKN > 0
    ? [`The response-spectrum cases do not count ${Number(report.excludedNodalKN.toPrecision(6))} kN of loads on nodes as mass: a point load has no member to carry its mass. If it is real mass, the seismic forces here are too low: give it in node_masses (set_project_rules mass_source), or put that load on the members.`]
    : [];
}

/** Runs `solve` with the response-spectrum cases this server does not compute, and what takes them, left out of the model. */
export async function leavingOutSpectral<T>(solve: () => Promise<T>): Promise<T> {
  const m = modelStore.model;
  const out = new Set(spectralComputed() ? [] : m.loadCases.filter((c) => c.spectral).map((c) => c.id));
  if (!out.size) return solve();
  const kept = { loadCases: m.loadCases, loads: m.loads, combinations: m.combinations };
  if (kept.loadCases.every((c) => out.has(c.id))) throw new ToolRefusal('Every load case of the model is a response-spectrum case, which is not computed here: nothing is left to solve.');
  m.loadCases = kept.loadCases.filter((c) => !out.has(c.id));
  m.loads = kept.loads.filter((l) => !out.has((l.data as { caseId?: number }).caseId ?? 1));
  m.combinations = kept.combinations.filter((c) => !c.factors.some((f) => f.factor !== 0 && out.has(f.caseId)));
  try { return await solve(); } finally { Object.assign(m, kept); }
}
