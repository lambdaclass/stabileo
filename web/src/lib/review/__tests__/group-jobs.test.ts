import { describe, it, expect, beforeAll } from 'vitest';
import { parseShed } from '../../ai/capabilities/parametric';
import { placeGenerated } from '../../ai/generated-place';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { sectionGroups, steelJobFor } from '../../store/steel-optimise.svelte';
import { runSteelSearch } from '../../engine/steel/steel-search-job';
import { joinVerdicts, searchGroups, stretches, verdictGroups } from '../group-jobs';
import type { CandidateVerdict, OptimiseResult } from '../../engine/steel/profile-optimise';

beforeAll(async () => { await initSolver(); });

describe('a section group in stretches', () => {
  it('splits only past the stretch, into as many as the pool runs and none empty', () => {
    expect(stretches([1, 2, 3], 8, 10)).toEqual([[1, 2, 3]]);
    const s = stretches(Array.from({ length: 50 }, (_, i) => i), 4, 10);
    expect(s.length).toBeLessThanOrEqual(4);
    expect(s.flat()).toEqual(Array.from({ length: 50 }, (_, i) => i));
    expect(s.every((p) => p.length > 0)).toBe(true);
  });

  it('joins verdicts on the worst ratio, passing where every stretch passes', () => {
    const v = (ratio: number, passes: boolean, elementId: number) => ({ profile: { name: 'x' }, ratio, passes, elementId }) as unknown as CandidateVerdict;
    expect(joinVerdicts([v(0.5, true, 1), v(0.9, true, 2)])).toMatchObject({ ratio: 0.9, passes: true, elementId: 2 });
    expect(joinVerdicts([v(0.5, true, 1), v(1.2, false, 2)])).toMatchObject({ ratio: 1.2, passes: false });
    expect(joinVerdicts([v(0.5, true, 1), null])).toBeNull();
  });

  it('finds over stretches the profile the whole group search finds, and checks the same', { timeout: 300_000 }, async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    const { spec } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const groups = sectionGroups().filter((g) => g.elementIds.length >= 12);
    expect(groups.length).toBeGreaterThan(1);
    const split = await searchGroups(groups, { deflection: true }, { screenOnly: true, stretch: 6 });
    const whole = groups.map((g) => runSteelSearch(steelJobFor(g, { deflection: true }, { search: true, screenOnly: true })!) as OptimiseResult | null);
    expect(split.map((r) => r?.chosen?.profile.name ?? null)).toEqual(whole.map((r) => r?.chosen?.profile.name ?? null));
    const v1 = await verdictGroups(groups, {}, { screen: true, stretch: 6 });
    const v2 = groups.map((g) => runSteelSearch(steelJobFor(g, {}, { search: false, screen: true })!) as CandidateVerdict | null);
    expect(v1.map((v) => v && [v.passes, +v.ratio.toFixed(9)])).toEqual(v2.map((v) => v && [v.passes, +v.ratio.toFixed(9)]));
  });
});
