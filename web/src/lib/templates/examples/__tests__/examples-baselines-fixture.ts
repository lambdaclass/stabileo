/**
 * The PRO examples written as model code (`examples-baselines-*.test.ts`), solved as the gallery loads them, against baselines.
 * The generated buildings are held in `building-examples-*.test.ts`; an example with plates here is
 * meshed as an analysis meshes it before it is solved.
 *
 * Each is loaded through its catalogue card (so with the combinations the card builds), solved
 * with every combination, and its maxima and statics are held to `baselines/<id>.json`. The
 * statics must also close, each component within 1e-6 of what is applied (1 kN, 1 kN·m at
 * least) or 1e-9 of the largest of its kind in the same case, the roundoff a component with
 * nothing applied gathers beside 10⁵ kN: a larger residual is a load or a reaction the model
 * lost. Forces close always. Moments close in the undeformed geometry only for a linear result
 * without shells: a second-order equilibrium holds in the deformed one (P·Δ), a case solved on the
 * reference cases' state included, and the shells'
 * drilling stabilisation carries a small share of the moment about their normals to ground (M14
 * in the engine's list).
 * `STABILEO_UPDATE_BASELINES=1` re-records after a deliberate change.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { setLocale } from '../../../i18n';
import { fileURLToPath } from 'node:url';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import '../../../store';
import { initSolver } from '../../../engine/wasm-solver';
import { publishCombinations3D } from '../../../store/active-results';
import { currentWorkbookSheets } from '../../../store/project-workbook';
import { PRO_EXAMPLES } from '../../../data/pro-examples';
import { expectBaseline } from '../../__tests__/result-baseline';
import { CODE_EXAMPLES, GENERATED_BUILDING_FILES } from '../index';
import { meshBeforeAnalysis } from '../../../store/mesh-policy.svelte';
import { physicalPlates, preparePlatesForAnalysis } from '../../../store/physical-plates';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';

const BASELINES = fileURLToPath(new URL('../baselines/', import.meta.url));

export const BASELINE_PARTS = 4;

export const baselineExamples = Object.keys(CODE_EXAMPLES).filter((id) => !(id in (GENERATED_BUILDING_FILES ?? {})));

export const baselinePart = (part: number): string[] => baselineExamples.filter((_, i) => i % BASELINE_PARTS === part - 1);

export function checkBaselines(ids: string[]): void {
  // The baselines carry the case and combination names in Spanish, the language the examples are
  // written in; an example opens with its names in the app's language (`example-names.ts`).
  beforeAll(async () => { await initSolver(); setLocale('es'); });
  afterAll(() => setLocale('en'));
  beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

  describe.each(ids)('%s', (id) => {
    it('solves every combination, closes its statics and matches its baseline', async () => {
      await PRO_EXAMPLES.find((e) => e.id === id)!.load();
      if (physicalPlates().length) {
        const policy = meshBeforeAnalysis.value;
        meshBeforeAnalysis.value = true;
        try { expect(preparePlatesForAnalysis().ok, 'its plates mesh').toBe(true); } finally { meshBeforeAnalysis.value = policy; }
        syncDefinedLoadsForAnalysis();
      }
      const r = modelStore.solveCombinations3D(true, false, true);
      if (!r || typeof r === 'string') throw new Error(`${id}: ${String(r)}`);
      expect(r.perCombo.size, 'every combination solved').toBe(modelStore.combinations.length);
      publishCombinations3D(r);
      const statics = currentWorkbookSheets(5, { model: false }).find((s) => s.name === 'Statics')!.rows;
      const [head, ...rows] = statics;
      const at = (k: string) => head!.indexOf(k);
      const shells = modelStore.quads.size + modelStore.plates.size > 0;
      const secondOrder = modelStore.analysis?.perCombination === 'pdelta';
      const references = new Set(modelStore.analysis?.referenceCases ?? []);
      const onReference = new Set(references.size ? modelStore.loadCases.filter((c) => !references.has(c.id)).map((c) => c.name) : []);
      const largest = new Map<string, number>();
      const kindOf = (row: (typeof rows)[number]) => `${row[at('sourceName')]}:${String(row[at('component')]).startsWith('m') ? 'm' : 'f'}`;
      for (const row of rows) largest.set(kindOf(row), Math.max(largest.get(kindOf(row)) ?? 0, Math.abs(row[at('applied')] as number)));
      for (const row of rows) {
        const moment = String(row[at('component')]).startsWith('m');
        if (moment && (shells || (secondOrder && (row[at('source')] === 'combination' || onReference.has(String(row[at('sourceName')])))))) continue;
        const applied = Math.abs(row[at('applied')] as number), residual = Math.abs(row[at('residual')] as number);
        const tolerance = Math.max(1e-6 * Math.max(1, applied), 1e-9 * largest.get(kindOf(row))!);
        expect(residual, `${row[at('sourceName')]} ${row[at('component')]}`).toBeLessThanOrEqual(tolerance);
      }
      expectBaseline(BASELINES, id);
    }, 600_000);
  });
}
