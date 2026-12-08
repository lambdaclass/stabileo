/**
 * Sizing the steel by the code checks, pass by pass and in sight: solve, propose for each section
 * the lightest catalogue profile that passes CIRSOC 301 and its deflection rule
 * (`lightestPassing`, the optimiser's own search, in the solver pool), write the ones that change, and solve again, until
 * no section changes. Each pass is reported as it ends, so what converged is seen converging.
 *
 * It yields to the page between sections: a pass over a shed is seconds of checks.
 */
import { modelStore } from '../store/model.svelte';
import { runGlobalSolve } from '../engine/live-calc';
import { sectionGroups, steelJobFor, writeProfile } from '../store/steel-optimise.svelte';
import { poolAvailable, steelSearchesInWorkers } from '../engine/solver-pool';
import { deflectionChecks } from '../store/serviceability';
import { runSteelSearch, type SteelSearchJob } from '../engine/steel/steel-search-job';
import type { CandidateVerdict, OptimiseResult } from '../engine/steel/profile-optimise';
import { tp } from '../i18n';

export interface SizingChange { from: string; to: string; members: number }

export interface SizingPass {
  pass: number;
  changed: SizingChange[];
  /** Sections no catalogue profile of their family passes, with the best ratio found. */
  unresolved: Array<{ name: string; members: number; ratio: number | null; elementIds: number[] }>;
  kg: number;
}

export interface SizingRun {
  passes: SizingPass[];
  converged: boolean;
  failed?: string;
  /** The highest certified utilization of the sections it ended with, when it converged. */
  worst?: number;
}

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

export interface SizingHistory { had: Map<number, Set<string>>; settled: Set<number> }

/**
 * Whether a section takes the profile its search proposes. Back to a profile it had, it is swinging
 * between two whose stiffness moves its own forces: it keeps the heavier and is settled. A settled
 * section never goes lighter again, and always goes heavier when its forces ask.
 */
export function takesProfile(h: SizingHistory, sectionId: number, from: { name: string; weight: number }, to: { name: string; weight: number }): boolean {
  const lighter = to.weight <= from.weight;
  if (h.settled.has(sectionId) && lighter) return false;
  const seen = h.had.get(sectionId) ?? h.had.set(sectionId, new Set([from.name])).get(sectionId)!;
  if (seen.has(to.name)) {
    h.settled.add(sectionId);
    if (lighter) return false;
  }
  seen.add(to.name);
  return true;
}

/** Where a pass is: the section it reads, of how many, and whether it is the certification. */
export interface SizingProgress { pass: number; done: number; total: number; name: string; certifying: boolean }

/**
 * The jobs in the solver pool, side by side, each told as it ends; here one after another, the page
 * drawing in between, where there are no workers (tests, a browser without them). Null jobs answer null.
 */
export async function runJobs(jobs: Array<SteelSearchJob | null>, onEach: (k: number) => void): Promise<unknown[]> {
  const live = jobs.map((j, k) => ({ j, k })).filter((x): x is { j: SteelSearchJob; k: number } => x.j !== null);
  const out: unknown[] = jobs.map(() => null);
  if (poolAvailable()) {
    try {
      const results = await steelSearchesInWorkers(live.map((x) => x.j), (i) => onEach(live[i]!.k));
      live.forEach((x, i) => { out[x.k] = results[i]; });
      jobs.forEach((j, k) => { if (!j) onEach(k); });
      return out;
    } catch (error) {
      console.warn('sizing: the solver pool could not run the searches, running them here', error);
    }
  }
  for (const [k, j] of jobs.entries()) {
    await yieldToPage();
    out[k] = j ? runSteelSearch(j) : null;
    onEach(k);
  }
  return out;
}

/**
 * The passes search with the screened check, about three times faster, and the sections they end
 * with are then certified by the full one; a section the certification fails is searched again
 * with it, and the passes go on. Converged means certified.
 */
export async function autoSizeSteel(onPass: (p: SizingPass) => void, maxPasses = MAX_SIZING_PASSES, onGroup?: (p: SizingProgress) => void): Promise<SizingRun> {
  const passes: SizingPass[] = [];
  let certifyAll = false;
  const history: SizingHistory = { had: new Map(), settled: new Set() };
  for (let pass = 1; pass <= maxPasses; pass++) {
    const solved = await runGlobalSolve();
    if (!solved || (solved as { ok?: boolean }).ok === false) return { passes, converged: false, failed: tp('sizing.solveFailed', {}) };
    const picks: Array<{ sectionId: number; elementIds: number[]; to: import('../data/steel-profiles').SteelProfile; from: string }> = [];
    const unresolved: SizingPass['unresolved'] = [];
    const groups = sectionGroups();
    // Each group's members are read off the model here; the searches run side by side in the pool.
    // One deflection check for the pass, each group reading its own members off it.
    const deflections = deflectionChecks(groups.flatMap((g) => g.elementIds));
    const jobs = groups.map((g) => steelJobFor(g, { deflection: true }, { search: true, screenOnly: !certifyAll }, deflections));
    let done = 0;
    const results = await runJobs(jobs, (k) => {
      done++;
      onGroup?.({ pass, done, total: groups.length, name: groups[k]!.profile.name, certifying: false });
    }) as Array<OptimiseResult | null>;
    for (const [k, g] of groups.entries()) {
      const r = results[k];
      if (!r) continue;
      if (!r.chosen) {
        unresolved.push({ name: g.profile.name, members: g.elementIds.length, ratio: r.best?.ratio ?? null, elementIds: g.elementIds });
        continue;
      }
      const to = r.chosen.profile;
      const changes = g.elementIds.some((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.name !== to.name);
      if (changes && takesProfile(history, g.sectionId, g.profile, to)) picks.push({ sectionId: g.sectionId, elementIds: g.elementIds, to, from: g.profile.name });
    }
    if (picks.length) modelStore.batch(() => { for (const p of picks) writeProfile(p.sectionId, p.elementIds, p.to, true); });
    const report: SizingPass = { pass, changed: picks.map((p) => ({ from: p.from, to: p.to.name, members: p.elementIds.length })), unresolved, kg: steelWeightKg() };
    passes.push(report);
    onPass(report);
    if (picks.length) continue;
    // Nothing changes: certify each section as it stands, after a screened pass and after a full one.
    const held = sectionGroups();
    const heldDeflections = deflectionChecks(held.flatMap((g) => g.elementIds));
    let checked = 0;
    const verdicts = await runJobs(held.map((g) => steelJobFor(g, { deflection: true }, { search: false }, heldDeflections)), (k) => {
      checked++;
      onGroup?.({ pass, done: checked, total: held.length, name: held[k]!.profile.name, certifying: true });
    }) as Array<CandidateVerdict | null>;
    const uncertified = held.some((g, k) => {
      const v = verdicts[k];
      return !!v && !v.passes && !unresolved.some((u) => u.elementIds[0] === g.elementIds[0]);
    });
    const worst = Math.max(0, ...verdicts.map((v) => v?.ratio ?? 0));
    if (!uncertified) return { passes, converged: true, worst };
    // A full search found nothing to change and the certification still fails: no profile of its own
    // family passes it, and another pass would find the same.
    if (certifyAll) return { passes, converged: false, worst };
    certifyAll = true;
  }
  // The last pass changed sections: the results on hand are of the ones before it.
  await runGlobalSolve();
  return { passes, converged: false };
}
