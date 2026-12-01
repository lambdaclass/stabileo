import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { ensurePhysicalModel } from '../plates-from-shells';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements, physicalGroups } from '../physical';
import { buildSheetRows } from '../rc-sheets.svelte';

beforeAll(async () => { await wasmSolver.initSolver(); });

const ldhOf = (rows: ReturnType<typeof buildSheetRows>, level: string) => new Map(rows.slabPlan.find((p) => p.level === level)!.anchorage.map((a) => [a.dia, a.ldh]));

async function solved(weaken?: string): Promise<ReturnType<typeof buildSheetRows>> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('pro-edificio-7p');
  ensurePhysicalModel();
  syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  if (weaken) {
    const g = physicalGroups().find((x) => x.id === Number(weaken.split(':')[1]))!;
    const quads = (g.members.quads ?? []).map((q) => modelStore.quads.get(q)!);
    expect(quads.length).toBeGreaterThan(0);
    const { id: _id, ...same } = modelStore.materials.get(quads[0]!.materialId)!;
    const weak = modelStore.addMaterial({ ...same, name: 'H-15', fc: 15 } as never);
    for (const q of quads) q.materialId = weak;
  }
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  return buildSheetRows();
}

describe('#2670 a level slab plan on panels of different concrete', () => {
  it('hooks its bars for the weakest panel of the level, whichever panel that is', async () => {
    const base = await solved();
    const plan = base.slabPlan.find((p) => p.panels.length >= 2)!;
    const panels = base.slab.filter((r) => (r.level ?? '') === plan.level).slice(0, 2).map((r) => ({ key: r.key, name: r.name }));
    expect(panels).toHaveLength(2);
    const ld0 = ldhOf(base, plan.level);
    expect(ld0.size).toBeGreaterThan(0);
    for (const r of panels) {
      const rows = await solved(r.key);
      expect(rows.slab.find((x) => x.key === r.key)!.steps.length).toBeGreaterThan(0);
      const ld = ldhOf(rows, plan.level);
      const both = [...ld0].filter(([dia]) => ld.has(dia));
      expect(both.length).toBeGreaterThan(0);
      for (const [dia, l] of both) expect(ld.get(dia)!, `${r.name} Ø${dia}`).toBeGreaterThanOrEqual(l - 1e-9);
      expect(both.some(([dia, l]) => ld.get(dia)! > l + 1e-6), `${r.name}: ${JSON.stringify(both.map(([dia, l]) => [dia, l, ld.get(dia)]))}`).toBe(true);
    }
  }, 600000);
});
