/**
 * Sizing the steel by the code checks, pass by pass and in sight: solve, propose for each section
 * the lightest catalogue profile that passes CIRSOC 301 and its deflection rule
 * (`proposeFor`, the optimiser's own search), write the ones that change, and solve again, until
 * no section changes. Each pass is reported as it ends, so what converged is seen converging.
 *
 * It yields to the page between sections: a pass over a shed is seconds of checks.
 */
import { modelStore } from '../store/model.svelte';
import { runGlobalSolve } from '../engine/live-calc';
import { proposeFor, sectionGroups, writeProfile } from '../store/steel-optimise.svelte';
import { tp } from '../i18n';

export interface SizingChange { from: string; to: string; members: number }

export interface SizingPass {
  pass: number;
  changed: SizingChange[];
  /** Sections no catalogue profile of their family passes, with the best ratio found. */
  unresolved: Array<{ name: string; members: number; ratio: number | null; elementIds: number[] }>;
  kg: number;
}

export interface SizingRun { passes: SizingPass[]; converged: boolean; failed?: string }

export const MAX_SIZING_PASSES = 6;

const yieldToPage = () => new Promise<void>((r) => setTimeout(r, 0));

/** Steel weight of the model's members, kg. */
export function steelWeightKg(): number {
  let kg = 0;
  for (const e of modelStore.elements.values()) {
    const sec = modelStore.sections.get(e.sectionId), mat = modelStore.materials.get(e.materialId);
    if (!sec?.a || !mat?.fy || mat.fy <= 80) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    if (!a || !b) continue;
    kg += (sec.a * (mat.rho ?? 77) * 1000) / 9.80665 * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
  }
  return kg;
}

export async function autoSizeSteel(onPass: (p: SizingPass) => void, maxPasses = MAX_SIZING_PASSES): Promise<SizingRun> {
  const passes: SizingPass[] = [];
  for (let pass = 1; pass <= maxPasses; pass++) {
    const solved = await runGlobalSolve();
    if (!solved || (solved as { ok?: boolean }).ok === false) return { passes, converged: false, failed: tp('sizing.solveFailed', {}) };
    const picks: Array<{ sectionId: number; elementIds: number[]; to: import('../data/steel-profiles').SteelProfile; from: string }> = [];
    const unresolved: SizingPass['unresolved'] = [];
    for (const g of sectionGroups()) {
      await yieldToPage();
      const r = proposeFor(g, { deflection: true });
      if (!r) continue;
      if (!r.result.chosen) {
        unresolved.push({ name: g.profile.name, members: g.elementIds.length, ratio: r.result.best?.ratio ?? null, elementIds: g.elementIds });
        continue;
      }
      if (r.changes) picks.push({ sectionId: g.sectionId, elementIds: g.elementIds, to: r.result.chosen.profile, from: g.profile.name });
    }
    if (picks.length) modelStore.batch(() => { for (const p of picks) writeProfile(p.sectionId, p.elementIds, p.to, true); });
    const report: SizingPass = { pass, changed: picks.map((p) => ({ from: p.from, to: p.to.name, members: p.elementIds.length })), unresolved, kg: steelWeightKg() };
    passes.push(report);
    onPass(report);
    if (!picks.length) return { passes, converged: true };
  }
  // The last pass changed sections: the results on hand are of the ones before it.
  await runGlobalSolve();
  return { passes, converged: false };
}
