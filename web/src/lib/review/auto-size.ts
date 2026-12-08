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
import { certifyGroup, proposeFor, sectionGroups, writeProfile } from '../store/steel-optimise.svelte';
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

/**
 * The passes search with the screened check, about three times faster, and the sections they end
 * with are then certified by the full one; a section the certification fails is searched again
 * with it, and the passes go on.
 */
/** Where a pass is: the section it reads, of how many, and whether it is the certification. */
export interface SizingProgress { pass: number; done: number; total: number; name: string; certifying: boolean }

export async function autoSizeSteel(onPass: (p: SizingPass) => void, maxPasses = MAX_SIZING_PASSES, onGroup?: (p: SizingProgress) => void): Promise<SizingRun> {
  const passes: SizingPass[] = [];
  let certifyAll = false;
  // The profiles each section has had. A section whose stiffness moves its own forces can swing
  // between two profiles pass after pass: back to one it had, it keeps the heavier and stays.
  const had = new Map<number, Set<string>>();
  const settled = new Set<number>();
  for (let pass = 1; pass <= maxPasses; pass++) {
    const solved = await runGlobalSolve();
    if (!solved || (solved as { ok?: boolean }).ok === false) return { passes, converged: false, failed: tp('sizing.solveFailed', {}) };
    const picks: Array<{ sectionId: number; elementIds: number[]; to: import('../data/steel-profiles').SteelProfile; from: string }> = [];
    const unresolved: SizingPass['unresolved'] = [];
    const groups = sectionGroups();
    for (const [k, g] of groups.entries()) {
      onGroup?.({ pass, done: k + 1, total: groups.length, name: g.profile.name, certifying: false });
      await yieldToPage();
      const r = proposeFor(g, { deflection: true }, { screenOnly: !certifyAll });
      if (!r) continue;
      if (!r.result.chosen) {
        unresolved.push({ name: g.profile.name, members: g.elementIds.length, ratio: r.result.best?.ratio ?? null, elementIds: g.elementIds });
        continue;
      }
      if (!r.changes || settled.has(g.sectionId)) continue;
      const seen = had.get(g.sectionId) ?? had.set(g.sectionId, new Set([g.profile.name])).get(g.sectionId)!;
      const to = r.result.chosen.profile;
      if (seen.has(to.name)) {
        settled.add(g.sectionId);
        if (to.weight <= g.profile.weight) continue;
      }
      seen.add(to.name);
      picks.push({ sectionId: g.sectionId, elementIds: g.elementIds, to, from: g.profile.name });
    }
    if (picks.length) modelStore.batch(() => { for (const p of picks) writeProfile(p.sectionId, p.elementIds, p.to, true); });
    const report: SizingPass = { pass, changed: picks.map((p) => ({ from: p.from, to: p.to.name, members: p.elementIds.length })), unresolved, kg: steelWeightKg() };
    passes.push(report);
    onPass(report);
    if (picks.length) continue;
    if (certifyAll) return { passes, converged: true };
    // Nothing changes on the screened check: certify each section as it stands.
    let uncertified = false;
    const held = sectionGroups();
    for (const [k, g] of held.entries()) {
      onGroup?.({ pass, done: k + 1, total: held.length, name: g.profile.name, certifying: true });
      await yieldToPage();
      const v = certifyGroup(g, { deflection: true });
      if (v && !v.passes && !unresolved.some((u) => u.elementIds[0] === g.elementIds[0])) { uncertified = true; break; }
    }
    if (!uncertified) return { passes, converged: true };
    certifyAll = true;
  }
  // The last pass changed sections: the results on hand are of the ones before it.
  await runGlobalSolve();
  return { passes, converged: false };
}
