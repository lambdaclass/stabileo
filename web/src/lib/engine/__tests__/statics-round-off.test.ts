import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, NO_RELEASE } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../wasm-solver';
import { publishCombinations3D } from '../../store/active-results';
import { staticsRows } from '../../store/statics-rows';
import { staticsCheck } from '../statics-check';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { postAnalysisLines } from '../post-analysis';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

describe('round-off is not a residual', () => {
  it('a dome symmetric about the origin and a prestress that applies nothing balance, cases and combinations', async () => {
    await PRO_EXAMPLES.find((e) => e.id === 'pro-geiger-dome')!.load();
    const r = modelStore.solveCombinations3D(true, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    publishCombinations3D(r);
    const rows = staticsRows()!;
    expect(rows.cases.length).toBe(modelStore.loadCases.length);
    expect(rows.combos.length).toBe(modelStore.combinations.length);
    for (const row of [...rows.cases, ...rows.combos]) expect(row.worstRelative, row.caseName).toBeLessThan(1e-6);
  }, 120_000);

  it('the cases of a cable roof solved on its reference state close their forces and say their moments are not checked', async () => {
    await PRO_EXAMPLES.find((e) => e.id === 'pro-hanging-roof')!.load();
    const r = modelStore.solveCombinations3D(true, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    publishCombinations3D(r);
    const references = new Set(modelStore.analysis!.referenceCases);
    const rows = staticsRows()!.cases;
    expect(rows.filter((x) => x.forcesOnly).map((x) => x.caseId).sort()).toEqual(modelStore.loadCases.filter((c) => !references.has(c.id)).map((c) => c.id).sort());
    for (const row of rows) expect(row.worstRelative, row.caseName).toBeLessThan(1e-6);
    const lines = postAnalysisLines({ diagnostics: [], statics: rows, pdelta: null, mechanism: null, design: null } as never, (k: string) => k);
    expect(lines.find((l) => l.text === 'post.forcesOnly')?.severity).toBe('info');
    expect(lines.filter((l) => l.severity === 'error' || l.severity === 'warning')).toEqual([]);
  }, 300_000);

  it('a reaction that a case applying nothing does not account for still reads as unbalanced', () => {
    modelStore.restore({
      nodes: [[1, { id: 1, x: -10, y: 0, z: 0 }], [2, { id: 2, x: 10, y: 0, z: 0 }]],
      materials: [[1, { id: 1, name: 'S', e: 200000, nu: 0.3, rho: 78.5 }]],
      sections: [[1, { id: 1, name: 'B', a: 0.01, iy: 1e-4, iz: 1e-4, j: 1e-5 }]],
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: { ...NO_RELEASE }, releaseJ: { ...NO_RELEASE } }]],
      supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 2, type: 'fixed3d' }]],
      loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, fx: 0, fy: 0, fz: -1000, mx: 0, my: 0, mz: 0, caseId: 1 } }],
      loadCases: [{ id: 1, type: 'D', name: 'D' }, { id: 2, type: 'L', name: 'L' }],
      combinations: [],
      nextId: { node: 3, material: 2, section: 2, element: 2, support: 3, load: 2 },
    } as never);
    const zero = { fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 };
    const rows = staticsCheck({
      model: { nodes: modelStore.nodes, elements: modelStore.elements, supports: modelStore.supports, loads: modelStore.loads, materials: modelStore.materials, sections: modelStore.sections, quads: modelStore.quads, plates: modelStore.plates } as never,
      reactionsByCase: new Map([[1, [{ nodeId: 2, ...zero, fz: 1000 }]], [2, [{ nodeId: 1, ...zero, fz: 0.5 }, { nodeId: 2, ...zero, fz: 1e-10 }]]]),
      includeSelfWeight: false,
    });
    expect(rows.find((x) => x.caseId === 1)!.worstRelative).toBeLessThan(1e-6);
    expect(rows.find((x) => x.caseId === 2)!.worstRelative).toBeGreaterThan(0.5);
  });
});
