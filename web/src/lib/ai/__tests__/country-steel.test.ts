import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { setWorkingCountry } from '../../store/working-country';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { placeGenerated } from '../generated-place';
import { correctSteelRun, correctionSaid } from '../steel-run';
import { steelCoverage } from '../../review/senior-review';
import { combinationsHold } from '../../store/combination-gaps.svelte';

const SHEET = { AR: 'cirsoc301-2018', US: 'aisc360-22', EU: 'en1993-1-1', BR: 'nbr8800-2024', IN: 'is800-2007', CO: 'nsr10-f2', PE: 'e090-2006', CL: 'nch427-2016', MX: 'ntc-acero-2023', BD: 'bnbc2020-steel', EC: 'nec15-steel', TR: 'cythye-2018', ID: 'sni1729-2020', ES: 'ce2021-steel', IT: 'ntc2018-steel' } as const;
const GRADE = { AR: 'iram-f24', US: 'astm-a36', EU: 'en-s275', BR: 'nbr-mr250', IN: 'is-e250', CO: 'astm-a36', PE: 'astm-a36', CL: 'astm-a36', MX: 'astm-a36', BD: 'astm-a36', EC: 'astm-a36', TR: 'en-s275', ID: 'astm-a36', ES: 'en-s275', IT: 'en-s275' } as const;

/** Whose code asks for more on a loaded roof than the four combinations a project opens with give. */
const OTHERWISE = new Set<string>(['EU', 'BR', 'IN', 'PE', 'MX', 'ES', 'IT']);

beforeAll(async () => { await initSolver(); }, 60_000);
afterAll(() => setWorkingCountry('AR'));

describe('a truss the AI drafted, corrected by the steel sheet of each country', { timeout: 60_000 }, () => {
  it.each(Object.keys(SHEET) as Array<keyof typeof SHEET>)('%s', async (country) => {
    uiStore.analysisMode = 'pro';
    setWorkingCountry(country);
    modelStore.clear(); historyStore.clear(); resultsStore.clear();
    const o = outcomeFromToolCall('create_roof_truss', { span_m: 12, interpretation: 'x' }, undefined, true);
    if (o?.kind !== 'generated') throw new Error(`answered ${o?.kind}`);
    placeGenerated(o.spec, '2026-12-25T00:00:00Z');
    expect([...new Set([...modelStore.elements.values()].map((e) => modelStore.materials.get(e.materialId)!.gradeId))]).toEqual([GRADE[country]]);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const run = await correctSteelRun(steelSheets, () => true);
    if (run.kind !== 'done') throw new Error(`the run ended ${run.kind}`);
    const { sheet, stopped } = run.value;
    expect(sheet.code).toBe(SHEET[country]);
    expect(sheet.counts.fail).toBe(0);
    const pending = steelCoverage(sheet).pending;
    expect(pending + sheet.counts.ok).toBe(modelStore.elements.size);
    expect(correctionSaid(stopped, pending).key).toBe(pending ? 'ai.steel.fix.verifiedPending' : combinationsHold() ? 'ai.steel.fix.held' : 'ai.steel.fix.verified');
    expect(!!combinationsHold(), 'its code combines gravity otherwise').toBe(OTHERWISE.has(country));
  });
});
