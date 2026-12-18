/**
 * Sizing the steel by the code checks, pass by pass and in sight: solve, propose for each section
 * the lightest catalogue profile that passes CIRSOC 301 and its deflection rule
 * (`lightestPassing`, the optimiser's own search, in the solver pool), write the ones that change, and solve again, until
 * no section changes. Each pass is reported as it ends, so what converged is seen converging.
 *
 * It yields to the page between sections: a pass over a shed is seconds of checks.
 */
import { modelStore } from '../store/model.svelte';
import { tabManager } from '../store/tabs.svelte';
import { runGlobalSolve } from '../engine/live-calc';
import { sectionGroups, writeProfile } from '../store/steel-optimise.svelte';
import { searchGroups, verdictGroups } from './group-jobs';
import { deflectionChecks } from '../store/serviceability';
import { tp } from '../i18n';
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';
import { familyByWeight, type OptimiseResult } from '../engine/steel/profile-optimise';
import type { SectionGroup } from '../store/steel-optimise.svelte';
import type { ServiceabilityRun } from '../store/serviceability';

export interface SizingChange { from: string; to: string; members: number }

export interface SizingSplit { name: string; moved: number; of: number; why: 'beyond' | 'lighter' }

export interface SizingPass {
  pass: number;
  changed: SizingChange[];
  /** Members no profile of their family passes, moved to a section of their own so the rest are sized without them. */
  split: SizingSplit[];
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

export const MAX_SIZING_PASSES = 12;

/** Where a section no profile of its family passes looks next: stiffer rolled shapes a shop builds the same member with. */
const WIDER: Partial<Record<ProfileFamily, ProfileFamily[]>> = {
  L: ['UPN', 'IPE', 'HEA', 'HEB'],
  UPN: ['IPE', 'HEA', 'HEB'],
  UPE: ['IPE', 'HEA', 'HEB'],
  IPN: ['IPE', 'HEA', 'HEB'],
  IPE: ['HEA', 'HEB', 'HEM'],
  HEA: ['HEB', 'HEM'],
  HEB: ['HEM'],
};

export const widerFamilies = (family: string): ProfileFamily[] => WIDER[family as ProfileFamily] ?? [];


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
 * The passes search with the screened check, about three times faster, and the sections they end
 * with are then certified by the full one; a section the certification fails is searched again
 * with it, and the passes go on. Converged means certified.
 */
export async function autoSizeSteel(onPass: (p: SizingPass) => void, maxPasses = MAX_SIZING_PASSES, onGroup?: (p: SizingProgress) => void): Promise<SizingRun> {
  const release = tabManager.holdActiveTab();
  try {
    return await sizingPasses(onPass, maxPasses, onGroup);
  } finally {
    release();
  }
}

async function sizingPasses(onPass: (p: SizingPass) => void, maxPasses: number, onGroup?: (p: SizingProgress) => void): Promise<SizingRun> {
  const passes: SizingPass[] = [];
  let certifyAll = false;
  const history: SizingHistory = { had: new Map(), settled: new Set() };
  const examined = new Set<number>();
  for (let pass = 1; pass <= maxPasses; pass++) {
    const solved = await runGlobalSolve();
    if (!solved || (solved as { ok?: boolean }).ok === false) return { passes, converged: false, failed: tp('sizing.solveFailed', {}) };
    const picks: Array<{ sectionId: number; elementIds: number[]; to: SteelProfile; from: string }> = [];
    const split: SizingSplit[] = [];
    const unresolved: SizingPass['unresolved'] = [];
    const groups = sectionGroups();
    // Each group's members are read off the model here; the searches run side by side in the pool.
    // One deflection check for the pass, each group reading its own members off it.
    const deflections = deflectionChecks(groups.flatMap((g) => g.elementIds));
    let done = 0;
    const results = await searchGroups(groups, { deflection: true }, { screenOnly: !certifyAll, deflections, onEach: (k) => {
      done++;
      onGroup?.({ pass, done, total: groups.length, name: groups[k]!.profile.name, certifying: false });
    } });
    for (const [k, g] of groups.entries()) {
      const r = results[k];
      if (!r) continue;
      if (!r.chosen) {
        const outcome = await beyondFamily(g, r, !certifyAll, deflections);
        if ('moved' in outcome) {
          const twin = splitOff(g.sectionId, outcome.moved);
          if (twin !== null) examined.add(twin);
          split.push({ name: g.profile.name, moved: outcome.moved.length, of: g.elementIds.length, why: 'beyond' });
          continue;
        }
        if (!outcome.chosen) {
          unresolved.push({ name: g.profile.name, members: g.elementIds.length, ratio: outcome.best?.ratio ?? r.best?.ratio ?? null, elementIds: g.elementIds });
          continue;
        }
        if (takesProfile(history, g.sectionId, g.profile, outcome.chosen.profile)) picks.push({ sectionId: g.sectionId, elementIds: g.elementIds, to: outcome.chosen.profile, from: g.profile.name });
        continue;
      }
      const to = r.chosen.profile;
      const changes = g.elementIds.some((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.name !== to.name);
      if (changes && takesProfile(history, g.sectionId, g.profile, to)) picks.push({ sectionId: g.sectionId, elementIds: g.elementIds, to, from: g.profile.name });
    }
    // Read on this pass's results, so before any split of it changes the model.
    if (!split.length && (pass === 2 || !picks.length)) {
      const settled = groups.filter((g) => !picks.some((p) => p.sectionId === g.sectionId));
      for (const s of await lighterMembers(settled, examined, !certifyAll, deflections, unresolved).catch(() => [])) {
        const twin = splitOff(s.g.sectionId, s.moved);
        if (twin === null) continue;
        examined.add(twin);
        // Welded ends draw moment by stiffness: sized down from the heavy profile, it would lose one size a pass.
        const lightest = familyByWeight(s.g.profile.family as ProfileFamily)[0];
        if (lightest) writeProfile(twin, s.moved, lightest, true);
        split.push({ name: s.g.profile.name, moved: s.moved.length, of: s.g.elementIds.length, why: 'lighter' });
      }
    }
    if (picks.length) modelStore.batch(() => { for (const p of picks) writeProfile(p.sectionId, p.elementIds, p.to, true); });
    const report: SizingPass = { pass, changed: picks.map((p) => ({ from: p.from, to: p.to.name, members: p.elementIds.length })), split, unresolved, kg: steelWeightKg() };
    passes.push(report);
    onPass(report);
    if (picks.length || split.length) continue;
    // Nothing changes: certify each section as it stands, after a screened pass and after a full one.
    const held = sectionGroups();
    const heldDeflections = deflectionChecks(held.flatMap((g) => g.elementIds));
    let checked = 0;
    const verdicts = await verdictGroups(held, { deflection: true }, { screen: false, deflections: heldDeflections, onEach: (k) => {
      checked++;
      onGroup?.({ pass, done: checked, total: held.length, name: held[k]!.profile.name, certifying: true });
    } });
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

/**
 * A group its family cannot pass. The members its family's best still fails, when they are not all
 * of them, go to a section of their own: a few members must not size the many. A group failing whole
 * is searched in the stiffer families (`WIDER`); what none passes asks for a change of scheme.
 */
async function beyondFamily(g: SectionGroup, r: OptimiseResult, screenOnly: boolean, deflections: ServiceabilityRun): Promise<{ moved: number[] } | Pick<OptimiseResult, 'chosen' | 'best'>> {
  if (r.best && g.elementIds.length > 1) {
    const best = r.best.profile;
    const each = await verdictGroups(g.elementIds.map((id) => ({ ...g, profile: best, elementIds: [id] })), { deflection: true }, { screen: screenOnly, deflections });
    const moved = g.elementIds.filter((_, k) => each[k] && !each[k]!.passes && !each[k]!.memberRefusal);
    if (moved.length && moved.length < g.elementIds.length) return { moved };
  }
  const families = widerFamilies(g.profile.family);
  if (!families.length) return { chosen: null, best: r.best };
  const [wider] = await searchGroups([g], { deflection: true, families }, { screenOnly, deflections });
  return wider ?? { chosen: null, best: r.best };
}

/** The members moved to a copy of their section, which the next pass sizes on its own. */
function splitOff(sectionId: number, ids: readonly number[]): number | null {
  const sec = modelStore.sections.get(sectionId);
  if (!sec) return null;
  const { id: _, ...copy } = JSON.parse(JSON.stringify(sec)) as typeof sec;
  let twin: number | null = null;
  modelStore.batch(() => {
    twin = modelStore.addSection(copy);
    for (const id of ids) modelStore.updateElementSection(id, twin!);
  });
  return twin;
}

/** A member this far under the ratio its group's most demanded ones set is sized by them for nothing. */
const LIGHT = 0.35;
const DEMANDED = 0.6;
const FEWEST_MOVED = 4;

/**
 * Once the passes settle, each section looked at once: when most of its members work far below the
 * few that set its profile, those go to a section of their own, which the next pass makes lighter.
 */
async function lighterMembers(groups: readonly SectionGroup[], examined: Set<number>, screen: boolean, deflections: ServiceabilityRun, unresolved: SizingPass['unresolved']): Promise<Array<{ g: SectionGroup; moved: number[] }>> {
  const looked = groups.filter((g) => !examined.has(g.sectionId) && g.elementIds.length >= 2 * FEWEST_MOVED && !unresolved.some((u) => u.elementIds[0] === g.elementIds[0]));
  for (const g of looked) examined.add(g.sectionId);
  const out: Array<{ g: SectionGroup; moved: number[] }> = [];
  for (const g of looked) {
    const each = await verdictGroups(g.elementIds.map((id) => ({ ...g, elementIds: [id] })), { deflection: true }, { screen, deflections });
    const ratios = each.map((v) => (v && !v.memberRefusal ? v.ratio : null));
    if (ratios.some((r) => r === null)) continue;
    const top = Math.max(...(ratios as number[]));
    const moved = g.elementIds.filter((_, k) => ratios[k]! < LIGHT);
    if (top >= DEMANDED && moved.length >= FEWEST_MOVED && moved.length < g.elementIds.length) out.push({ g, moved });
  }
  return out;
}
