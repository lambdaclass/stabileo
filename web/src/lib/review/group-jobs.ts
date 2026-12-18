/**
 * Section groups searched and checked in the solver pool, a large group split into stretches of
 * members that run side by side.
 *
 * A search over stretches finds what it finds over the whole group: each stretch's lightest passing
 * profile has every lighter one failing that stretch, so the group's lightest passing is at least
 * the heaviest of them, and is exactly it when that one passes every stretch, which is confirmed.
 * Where it does not (a heavier profile of the family failing where a lighter one passed), the group
 * is searched whole, as before.
 */
import { candidates, type CandidateVerdict, type OptimiseResult } from '../engine/steel/profile-optimise';
import { poolAvailable, poolWidth, steelSearchesInWorkers } from '../engine/solver-pool';
import { runSteelSearch, type SteelSearchJob } from '../engine/steel/steel-search-job';
import { steelJobFor, type OptimiseSettings, type SectionGroup } from '../store/steel-optimise.svelte';
import type { ServiceabilityRun } from '../store/serviceability';
import type { SteelProfile } from '../data/steel-profiles';

/** Members a stretch holds at most: past this a group is split. */
export const STRETCH = 120;

const yieldToPage = () => new Promise<void>((r) => setTimeout(r, 0));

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

/** A group's members in stretches, as many as the pool runs at once and none over `STRETCH`. */
export function stretches(ids: readonly number[], width = poolWidth(), most = STRETCH): number[][] {
  if (ids.length <= most) return [[...ids]];
  const n = Math.min(Math.max(2, width), Math.ceil(ids.length / most) + 1);
  const size = Math.ceil(ids.length / n);
  const out: number[][] = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}

/** One verdict out of its stretches': the worst ratio, passing only where every stretch passes. */
export function joinVerdicts(parts: ReadonlyArray<CandidateVerdict | null>): CandidateVerdict | null {
  if (!parts.length || parts.some((p) => !p)) return null;
  const vs = parts as CandidateVerdict[];
  const worst = vs.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  const refusal = vs.find((v) => v.memberRefusal)?.memberRefusal;
  const deflections = vs.map((v) => v.deflectionRatio).filter((d): d is number => d !== undefined);
  return {
    ...worst, passes: vs.every((v) => v.passes),
    ...(deflections.length ? { deflectionRatio: Math.max(...deflections) } : {}),
    ...(refusal ? { memberRefusal: refusal } : {}),
  };
}

type Progress = (group: number) => void;

/** Each group's own profile checked, as the verification reads it (`screen` false) or screened. */
export async function verdictGroups(groups: readonly SectionGroup[], settings: OptimiseSettings, opts: { screen: boolean; deflections?: ServiceabilityRun; onEach?: Progress; stretch?: number }): Promise<Array<CandidateVerdict | null>> {
  const parts = groups.map((g) => stretches(g.elementIds, undefined, opts.stretch));
  const owner = parts.flatMap((p, k) => p.map(() => k));
  const jobs = parts.flatMap((p, k) => p.map((ids) => safe(() => steelJobFor({ ...groups[k]!, elementIds: ids }, settings, { search: false, screen: opts.screen }, opts.deflections))));
  const left = parts.map((p) => p.length);
  const results = await runJobs(jobs, (j) => { const k = owner[j]!; if (--left[k]! === 0) opts.onEach?.(k); }) as Array<CandidateVerdict | null>;
  return parts.map((_, k) => joinVerdicts(results.filter((_, j) => owner[j] === k)));
}

/** Each group's lightest passing profile of its family, as `lightestPassing` finds it on the whole group. */
export async function searchGroups(groups: readonly SectionGroup[], settings: OptimiseSettings, opts: { screenOnly: boolean; deflections?: ServiceabilityRun; onEach?: Progress; stretch?: number }): Promise<Array<OptimiseResult | null>> {
  const parts = groups.map((g) => stretches(g.elementIds, undefined, opts.stretch));
  const owner = parts.flatMap((p, k) => p.map(() => k));
  const job = (g: SectionGroup, ids: number[]) => safe(() => steelJobFor({ ...g, elementIds: ids }, settings, { search: true, screenOnly: opts.screenOnly }, opts.deflections));
  const left = parts.map((p) => p.length);
  const found = await runJobs(parts.flatMap((p, k) => p.map((ids) => job(groups[k]!, ids))), (j) => { const k = owner[j]!; if (--left[k]! === 0) opts.onEach?.(k); }) as Array<OptimiseResult | null>;
  const byGroup = parts.map((_, k) => found.filter((_, j) => owner[j] === k));
  const out: Array<OptimiseResult | null> = byGroup.map((rs) => (rs.length === 1 ? rs[0]! : null));

  // A split group: the heaviest of its stretches' picks, confirmed on every stretch.
  const pending: Array<{ k: number; pick: SteelProfile }> = [];
  byGroup.forEach((rs, k) => {
    if (rs.length === 1) return;
    if (rs.some((r) => !r)) return;
    const all = rs as OptimiseResult[];
    const tried = all.reduce((s, r) => s + r.tried, 0), pruned = all.reduce((s, r) => s + r.pruned, 0);
    if (all.some((r) => !r.chosen)) {
      const best = all.map((r) => r.best).filter((b): b is CandidateVerdict => !!b).reduce<CandidateVerdict | null>((a, b) => (!a || b.ratio > a.ratio ? b : a), null);
      out[k] = { chosen: null, best, tried, pruned };
      return;
    }
    const order = candidates(settings.families?.length ? { families: settings.families } : {}, groups[k]!.profile.family as never).map((p) => p.name);
    const pick = all.map((r) => r.chosen!.profile).reduce((a, b) => (order.indexOf(b.name) > order.indexOf(a.name) ? b : a));
    pending.push({ k, pick });
    out[k] = { chosen: null, best: null, tried, pruned };
  });
  if (!pending.length) return out;
  const confirmed = await verdictGroups(pending.map(({ k, pick }) => ({ ...groups[k]!, profile: pick })), settings, { screen: opts.screenOnly, deflections: opts.deflections, ...(opts.stretch ? { stretch: opts.stretch } : {}) });
  const whole: number[] = [];
  pending.forEach(({ k }, i) => {
    const v = confirmed[i];
    if (v?.passes) out[k] = { ...out[k]!, chosen: v, best: v };
    else whole.push(k);
  });
  if (!whole.length) return out;
  // A profile heavier than a stretch's pick failed it: the whole group, searched as one.
  const again = await runJobs(whole.map((k) => safe(() => steelJobFor(groups[k]!, settings, { search: true, screenOnly: opts.screenOnly }, opts.deflections))), () => {}) as Array<OptimiseResult | null>;
  whole.forEach((k, i) => { out[k] = again[i] ?? null; });
  return out;
}

function safe(make: () => SteelSearchJob | null): SteelSearchJob | null {
  try { return make(); } catch { return null; }
}
