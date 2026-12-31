import '../../../store/index';
import { modelStore } from '../../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../../store/history.svelte';
import { resultsStore } from '../../../store/results.svelte';
import { uiStore } from '../../../store/ui.svelte';
import { computeDiagramValueAt } from '../../../engine/diagrams';
import { normalizeSnapshotReleases } from '../../build-model';
import { to2D, type DrawPlane } from '../../../geometry/plane-projection';
import { outcomeFromToolCall } from '../../capabilities/build-model';
import type { Statics } from '../__reference__/provider-answers';

export function emptyPlane(plane: DrawPlane = 'xy'): void {
  uiStore.analysisMode = '2d';
  uiStore.analysisPlane2D = plane;
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
}

/** The model a provider's answer leaves on the canvas, by the path the chat takes. */
export function place(name: string, input: Record<string, unknown>): ModelSnapshot {
  const outcome = outcomeFromToolCall(name, { interpretation: 'test', ...input });
  if (outcome?.kind !== 'snapshot') throw new Error(`not a model: ${outcome?.kind}`);
  modelStore.restore(normalizeSnapshotReleases(outcome.snapshot) as unknown as ModelSnapshot);
  return modelStore.snapshot() as unknown as ModelSnapshot;
}

let solves = 0;
export const solvesRun = () => solves;

/** What the engine gives for the model on the canvas: the reactions at its supports from left to right and its largest moment. */
export function solvedStatics(): Statics {
  solves++;
  const r = modelStore.solve(false, uiStore.drawPlane2D);
  if (!r || typeof r === 'string') throw new Error(`not solved: ${r}`);
  const across = (nodeId: number) => { const n = modelStore.nodes.get(nodeId)!; return to2D(uiStore.drawPlane2D, n.x, n.y, n.z ?? 0).x; };
  const up = [...r.reactions].sort((a, b) => across(a.nodeId) - across(b.nodeId)).map((x) => x.rz);
  let moment = 0;
  for (const ef of r.elementForces) for (let k = 0; k <= 200; k++) moment = Math.max(moment, Math.abs(computeDiagramValueAt('moment', k / 200, ef)));
  return { up, moment };
}
