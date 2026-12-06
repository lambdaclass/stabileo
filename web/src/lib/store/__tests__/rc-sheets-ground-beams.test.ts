import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { buildSheetRows } from '../rc-sheets.svelte';
import { designData } from '../design-data';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../../model/building/draw-on-plan';
import type { Level } from '../../model/grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); modelStore.setGrid({ axes: [], levels }); });

describe('beams cast against the ground', () => {
  it('take the foundations’ cover, and a tie beam up the building keeps the beams’', () => {
    const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
    for (const x of [0, 5]) placeColumnOnPlan({ footprint: footprintAt({ x, y: 0 }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: conc, fixBase: true });
    const beam = (typology: string, level: Level, y = 0) => placeBeamOnPlan({ a: { x: 0, y }, b: { x: 5, y }, width: 0.25, height: 0.5, level, materialId: conc, typology });
    beam('foundation', levels[0]!);
    beam('tie', levels[1]!);
    const caseId = modelStore.model.loadCases[0]!.id;
    for (const e of modelStore.elements.values()) if (modelStore.nodes.get(e.nodeI)!.z === modelStore.nodes.get(e.nodeJ)!.z) modelStore.addDistributedLoad3D(e.id, 0, 0, -10, -10, undefined, undefined, caseId, { frame: 'global' });
    modelStore.addCombination('1.4D', [{ caseId, factor: 1.4 }]);
    const r = modelStore.solve3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults3D(r as never);
    publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
    const dd = designData();
    const lines = buildSheetRows().line;
    expect(dd.covers.footing).toBeGreaterThan(dd.covers.beam);
    expect(Object.fromEntries(lines.map((l) => [l.name, l.cover]))).toEqual({ V1: dd.covers.footing, V2: dd.covers.beam });
  });
});
