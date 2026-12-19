import { describe, it, expect, beforeAll } from 'vitest';
import { parseShed } from '../../../ai/capabilities/parametric';
import { placeGenerated } from '../../../ai/generated-place';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store';
import '../../../store/index';
import { initSolver } from '../../wasm-solver';
import { runGlobalSolve } from '../../live-calc';
import { sectionGroups, steelJobFor } from '../../../store/steel-optimise.svelte';
import { runSteelSearch } from '../steel-search-job';

beforeAll(async () => { await initSolver(); });

describe('a sizing search as a pool worker runs it', () => {
  it('crosses to the worker as plain data and finds there what it finds here', { timeout: 300_000 }, async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    const { spec } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, site: { place: 'Neuquén', wind_speed_m_s: 48, exposure: 'C', seismic_zone: 2 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const jobs = sectionGroups().map((g) => steelJobFor(g, { deflection: true }, { search: true, screenOnly: true })).filter((j) => j !== null);
    expect(jobs.length).toBeGreaterThan(3);
    for (const job of jobs) {
      const there = runSteelSearch(structuredClone(job!));
      const here = runSteelSearch(job!);
      expect(JSON.stringify(there)).toBe(JSON.stringify(here));
    }
  });
});
