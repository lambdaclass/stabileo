import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { readdirSync } from 'node:fs';
import { settleReports, yieldToEventLoop } from '../../../__tests__/worker-yield';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../wasm-solver';
import { publishCombinations3D } from '../../store/active-results';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { runGlobalSolve } from '../live-calc';
import { CODE_EXAMPLES } from '../../templates/examples';
import { INTENTIONALLY_UNSOLVABLE } from '../../templates/fixture-index';
import { reviewModelSanity, type SanityReport } from '../model-sanity';
import { setLocale } from '../../i18n';

// Without workers the app falls back to solving here: one macrotask between combinations.
vi.mock('../solver-pool', async (original) => ({
  ...await original<typeof import('../solver-pool')>(),
  pdelta3DInWorker: async () => { await yieldToEventLoop(); throw new Error('no workers under test'); },
}));

/** The hooks every model-sanity file runs under. */
export function sanitySetup(): void {
  beforeAll(async () => { await initSolver(); });
  afterAll(() => setLocale('en'));
  beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });
}

/** Solve the open model as the app does: every case and combination, or a single solve. */
export function solve(): void {
  const r = modelStore.solveCombinations3D(uiStore.includeSelfWeight, false, true);
  if (r && typeof r !== 'string') { publishCombinations3D(r); return; }
  const s = modelStore.solve3D(uiStore.includeSelfWeight, false, true);
  if (s && typeof s !== 'string') resultsStore.setResults3D(s);
}

export function review(): SanityReport | null {
  const perCase = resultsStore.perCase3D;
  const out = reviewModelSanity({
    model: { ...(modelStore.model as any), loads: modelStore.loads as any, loadCases: modelStore.model.loadCases },
    perCase,
    single: perCase.size === 0 ? resultsStore.results3D : null,
    modal: resultsStore.modalResult3D,
    includeSelfWeight: uiStore.includeSelfWeight,
    leftHand: false,
  });
  // No structure to review: the model's own checks say why. Only a model with no members may get here.
  if (!out) { expect(modelStore.elements.size + modelStore.quads.size + modelStore.plates.size).toBe(0); return null; }
  return out.report;
}

export const codes = (r: SanityReport | null) => (r?.findings ?? []).map((f) => f.code);
export const summary = (r: SanityReport | null) => (r?.findings ?? []).map((f) => `${f.severity} ${f.code}: ${f.message}`).join('\n');

/*
 * Warnings the examples raise, each one examined and kept because it is true of the model:
 * the review is right to say it, and the example is right to be as it is. A new warning on an
 * example fails here until it is examined and justified the same way.
 *
 * The multi-span sheds and the aircraft hangar read as buildings to the review: their braced bottom-chord plane (and
 * the runway beams on their brackets) sit as floors over columns. A steel shed's roof weighs well
 * under a building's 4 kN/m², so the weight band does not hold for them and the low weight is right.
 *
 * The bridge abutment's live case carries the live surcharge's sideways push on the wall, which
 * AASHTO LRFD 3.11.6.4 counts as live load (LS) beside the bearings' vertical reactions. The
 * machine foundation's live case is the machine's unbalanced force, a machinery live load (ASCE 7
 * 4.6) that pushes sideways as much as down.
 *
 * The timber frame house is a light-frame building: studs, joists and a tiled roof weigh about a
 * third of a concrete floor, so its gravity cases fall below the band concrete and steel buildings set.
 */
const JUSTIFIED_WARNINGS: Record<string, string[]> = {
  'pro-two-crane-shed': ['weight_per_area_low'],
  'pro-four-span-shed': ['weight_per_area_low'],
  'pro-aircraft-hangar': ['weight_per_area_low'],
  'pro-bridge-abutment': ['gravity_case_horizontal'],
  'pro-machine-foundation': ['gravity_case_horizontal'],
  'pro-timber-frame-house': ['weight_per_area_low'],
};

/*
 * Examples whose linear results are absurd, and which the review therefore reports as errors.
 * None: an example that is not a valid structure under its own loads is fixed, not pinned here.
 */
const KNOWN_ERRORS: Record<string, string[]> = {};

export const fixtures = readdirSync('src/lib/templates/fixtures')
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace('.json', ''))
  .filter((f) => !INTENTIONALLY_UNSOLVABLE.has(f));

export function expectOnly(id: string, r: SanityReport | null): void {
  const of = (sev: string) => (r?.findings ?? []).filter((f) => f.severity === sev).map((f) => f.code).sort();
  expect(of('error'), summary(r)).toEqual((KNOWN_ERRORS[id] ?? []).slice().sort());
  expect(of('warning'), summary(r)).toEqual((JUSTIFIED_WARNINGS[id] ?? []).slice().sort());
}

/* In one file the examples outran a CI shard's 45 minutes: a steel building takes over 10 minutes on CI. */
const PARTS = 6;
const HEAVY = [['pro-steel-chevron'], ['pro-steel-eccentric'], ['pro-steel-moment-frames'], ['pro-composite-beams'], ['pro-steel-building-slabs'], ['pro-rc-steel-columns']];

/** Their second order is solved and held to its baseline in `building-examples-*.test.ts`; the review reads the cases, which are linear. */
const SECOND_ORDER_ELSEWHERE = new Set(['pro-steel-building-slabs', 'pro-rc-steel-columns']);

export function examplePart(k: number): string[] {
  const heavy = new Set(HEAVY.flat());
  const light = Object.keys(CODE_EXAMPLES).filter((id) => !heavy.has(id));
  return [...HEAVY[k]!.filter((id) => id in CODE_EXAMPLES), ...light.filter((_, i) => i % PARTS === k)];
}

export const EXAMPLE_PARTS = PARTS;

export function checkExamples(ids: string[]): void {
  describe('repository examples: no errors but the known-broken, every warning justified', () => {
    it.each(ids)('PRO example %s', async (id) => {
      await yieldToEventLoop();
      await galleryExample(id).load();
      if (SECOND_ORDER_ELSEWHERE.has(id)) modelStore.setAnalysis({ perCombination: 'linear' });
      await settleReports();
      const outcome = await runGlobalSolve();
      await yieldToEventLoop();
      expect(outcome, outcome.ok ? undefined : outcome.error).toMatchObject({ ok: true, combinationsLeftOut: null });
      expectOnly(id, review());
    }, 1_800_000);
  });
}
