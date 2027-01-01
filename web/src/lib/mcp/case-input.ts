import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { buildSolverInput3D } from '../engine/solver-service';
import type { SolverInput3D } from '../engine/types-3d';
import { selfWeightPlan } from './answers';
import { ToolRefusal } from './refusal';

/** What the engine is given for one load case alone, its self-weight included when that case carries it; `null`, the structure without loads. */
export function caseInput(caseId: number | null, selfWeight: boolean): SolverInput3D {
  if (uiStore.axisConvention3D === 'leftHand') throw new ToolRefusal('The project uses left-hand local axes, which this output does not write.', 'Every other tool answers in those axes; set the project to right-hand axes in the app to use this one.');
  const loads = caseId === null ? [] : modelStore.loads.filter((l) => ((l.data as { caseId?: number }).caseId ?? 1) === caseId);
  const plan = selfWeightPlan(selfWeight).analysis;
  const weights = caseId === null ? [] : (plan?.selfWeight ?? []).filter((w) => w.caseId === caseId);
  const { selfWeight: _stated, ...rest } = plan ?? {};
  const analysis = weights.length ? { ...rest, selfWeight: weights } : rest;
  const groups = new Map([...modelStore.model.groups].filter(([, g]) => (g.kind !== 'floorLoad' && g.kind !== 'curveLoad') || (g.data as { caseId?: number } | undefined)?.caseId === caseId));
  const input = buildSolverInput3D({ ...(modelStore.model as object), loads, groups, analysis } as never, false, false, { expandMemberOffsets: false });
  if (!input) throw new ToolRefusal('The model has nothing to solve.');
  return input;
}
