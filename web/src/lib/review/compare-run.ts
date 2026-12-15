/**
 * Shed options side by side, each as it would be built: placed with its loads, sized by CIRSOC 301
 * and weighed. The model on the canvas and its undo history are put back when it ends; each option
 * keeps its sized model, for the person to take the one they choose.
 */
import { modelStore } from '../store/model.svelte';
import { tabManager } from '../store/tabs.svelte';
import { historyStore, type ModelSnapshot } from '../store/history.svelte';
import { uiStore } from '../store/ui.svelte';
import { showGravityCases } from '../store/gravity-cases-view';
import { runGlobalSolve } from '../engine/live-calc';
import { placeGenerated } from '../ai/generated-place';
import { autoSizeSteel, steelWeightKg, type SizingProgress } from './auto-size';
import { deflectionChecks } from '../store/serviceability';
import { plainDeepCopy } from '../utils/plain-deep-copy';
import type { CompareSpec } from '../ai/capabilities/compare';

export interface OptionResult {
  label: string;
  summary: string;
  kg: number;
  /** Steel per square metre of plan. */
  perM2: number | null;
  /** The highest certified utilization, when the sizing converged. */
  worst: number | null;
  /** The largest deflection as L/n, and the limit it is read against. */
  deflection: { n: number; limit: number } | null;
  converged: boolean;
  /** Sections no profile of their family passes. */
  unresolved: string[];
  /** The option sized, as the canvas would hold it. */
  snapshot: ModelSnapshot;
}

/** What the chat shows of an option: everything but its model. */
export type OptionRow = Omit<OptionResult, 'snapshot'>;

export interface CompareProgress { option: number; total: number; label: string; sizing: SizingProgress | null }

function planArea(): number | null {
  const nodes = [...modelStore.nodes.values()];
  if (!nodes.length) return null;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  return area > 1 ? area : null;
}

function worstDeflection(): OptionResult['deflection'] {
  try {
    const rows = [...deflectionChecks().rows.values()];
    if (!rows.length) return null;
    const w = rows.reduce((a, b) => (b.check.ratio > a.check.ratio ? b : a));
    return w.check.deltaTotal > 0 ? { n: Math.round(w.check.limitLength / w.check.deltaTotal), limit: w.check.limitDivisor } : null;
  } catch {
    return null;
  }
}

export async function runComparison(spec: CompareSpec, onProgress: (p: CompareProgress) => void, onOption?: (r: OptionResult) => void): Promise<OptionResult[]> {
  const saved = plainDeepCopy(modelStore.snapshot()) as ModelSnapshot;
  const stacks = historyStore.getStacks();
  // Placing an option shows its gravity cases: the canvas's own choice comes back with its model.
  const visible = uiStore.visibleLoadCases3D;
  const hadModel = modelStore.elements.size > 0;
  const out: OptionResult[] = [];
  const release = tabManager.holdActiveTab();
  try {
    for (const [k, o] of spec.options.entries()) {
      onProgress({ option: k + 1, total: spec.options.length, label: o.label, sizing: null });
      placeGenerated(o.spec, new Date().toISOString());
      const run = await autoSizeSteel(() => {}, undefined, (g) => onProgress({ option: k + 1, total: spec.options.length, label: o.label, sizing: g }));
      const kg = steelWeightKg();
      const area = planArea();
      const last = run.passes.at(-1);
      out.push({
        label: o.label, summary: o.summary, kg, perM2: area ? kg / area : null,
        worst: run.converged && run.worst !== undefined ? run.worst : null,
        deflection: worstDeflection(),
        converged: run.converged && !run.failed,
        unresolved: (last?.unresolved ?? []).map((u) => u.name),
        snapshot: plainDeepCopy(modelStore.snapshot()) as ModelSnapshot,
      });
      onOption?.(out.at(-1)!);
    }
  } finally {
    modelStore.restore(saved);
    historyStore.setStacks(stacks.undo, stacks.redo, stacks.undoKinds, stacks.redoKinds);
    uiStore.visibleLoadCases3D = visible;
    release();
    if (hadModel) await runGlobalSolve();
  }
  return out;
}

/** The lightest option whose every section passes: the one to recommend. */
export function lightestSound(results: readonly OptionResult[]): number {
  let best = -1;
  results.forEach((r, k) => {
    if (!r.converged || r.unresolved.length) return;
    if (best < 0 || r.kg < results[best]!.kg) best = k;
  });
  return best;
}

/** Take an option onto the canvas, in one undo step, and solve it. */
export async function takeOption(r: OptionResult): Promise<void> {
  modelStore.batch(() => modelStore.restore(plainDeepCopy(r.snapshot) as ModelSnapshot));
  showGravityCases();
  await runGlobalSolve();
}
