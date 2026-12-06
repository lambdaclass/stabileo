import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { ensurePhysicalModel } from '../plates-from-shells';
import { preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { certificateStore } from '../certificate.svelte';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { backgroundChecks } from '../background-checks';

backgroundChecks.set(true);

const missingCheck = (r: { verifications: Array<{ label: string; ok: boolean; demand?: string }> }) => r.verifications.find((v) => v.label === 'rcSheets.v.forcesMissing');

describe('slabs and walls whose shells one combination has no results for', () => {
  let named = '', unread = '';

  beforeAll(async () => {
    await wasmSolver.initSolver();
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
    await galleryExample('pro-edificio-7p').load();
    ensurePhysicalModel();
    meshBeforeAnalysis.value = true;
    preparePlatesForAnalysis();
    syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
    resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
    const r = modelStore.solveCombinations3D(false, false, true) as { perCombo: Map<number, AnalysisResults3D> };
    const [id, last] = [...r.perCombo].at(-1)!;
    named = modelStore.model.combinations.find((c) => c.id === id)!.name;
    r.perCombo.set(id, { ...last, quadStresses: (last.quadStresses ?? []).filter((_, i) => i % 2 === 0), plateStresses: (last.plateStresses ?? []).filter((_, i) => i % 2 === 0) });
    const [id2, before] = [...r.perCombo].at(-2)!;
    unread = modelStore.model.combinations.find((c) => c.id === id2)!.name;
    const noGlobal = <T,>(list: T[] | undefined) => (list ?? []).map((x, i) => (i % 2 ? { ...x, envelope: {} } : x));
    r.perCombo.set(id2, { ...before, quadStresses: noGlobal(before.quadStresses), plateStresses: noGlobal(before.plateStresses) } as never);
    publishCombinations3D(r as never);
    while (certificateStore.computing) await new Promise((r) => setTimeout(r, 50));
    setSheetCode('cirsoc201-2025');
  }, 600_000);

  it('fail, naming that combination, instead of reading its forces as zero', () => {
    const rows = buildSheetRows();
    const read = [...rows.slab, ...rows.wall];
    expect(rows.slab.length).toBeGreaterThan(0);
    expect(rows.wall.length).toBeGreaterThan(0);
    for (const row of read) {
      const v = missingCheck(row)!;
      expect(v.ok).toBe(false);
      expect(v.demand).toContain(named);
      expect(v.demand, 'a shell with results but no forces in global axes is not read').toContain(unread);
      expect(row.status).toBe('fail');
    }
  }, 120_000);
});
