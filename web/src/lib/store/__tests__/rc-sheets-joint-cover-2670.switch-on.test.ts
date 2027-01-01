import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { setSeismicBasis } from '../inpres103-settings';
import { buildSheetRows, setRcOption, setSheetCode } from '../rc-sheets.svelte';
import { designData, patchDesignData } from '../design-data';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

/** Two storeys of a two-span 30×60 beam on three 40×40 columns, 3 m high, fixed at their feet, under 45 kN/m dead and 15 kN/m live, 1,2 D + 1,6 L. */
function solvedFrame() {
  const conc = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const bm = modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.3 * 0.6 ** 3 / 12, iz: 0.6 * 0.3 ** 3 / 12, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const base = [0, 5, 10].map((x) => modelStore.addNode(x, 0, 0));
  const top = [0, 5, 10].map((x) => modelStore.addNode(x, 0, 3));
  const roof = [0, 5, 10].map((x) => modelStore.addNode(x, 0, 6));
  const cols = [...base.map((b, i) => modelStore.addElement(b, top[i]!, 'frame')), ...top.map((t, i) => modelStore.addElement(t, roof[i]!, 'frame'))];
  const beams = [top, roof].flatMap((r) => [modelStore.addElement(r[0]!, r[1]!, 'frame'), modelStore.addElement(r[1]!, r[2]!, 'frame')]);
  for (const c of cols) { modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc); }
  for (const b of beams) { modelStore.updateElementSection(b, bm); modelStore.updateElementMaterial(b, conc); }
  for (const b of base) modelStore.addSupport(b, 'fixed3d');
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
  const L = modelStore.model.loadCases.find((c) => c.type === 'L')!.id;
  for (const b of beams) { modelStore.addDistributedLoad3D(b, 0, 0, -45, -45, undefined, undefined, D); modelStore.addDistributedLoad3D(b, 0, 0, -15, -15, undefined, undefined, L); }
  modelStore.addCombination('1.2D + 1.6L', [{ caseId: D, factor: 1.2 }, { caseId: L, factor: 1.6 }]);
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}


const jointLines = () => buildSheetRows().column.flatMap((r) => r.verifications.filter((v) => v.label === 'rcSheets.v.seisJoint' || v.label === 'rcSheets.v.seisScwb').map((v) => [r.name, v.label, v.ok, v.demand, v.capacity, v.ratio]));

describe('#2670 c61: the joints of a seismic frame read each member\'s own cover', () => {
  it('a cover set on every column element weighs in the joints as that kind cover would', () => {
    solvedFrame();
    setSheetCode('cirsoc201-2025');
    setRcOption('seismic', true); setSeismicBasis('aci');
    const base = jointLines();
    expect(base.length).toBeGreaterThan(0);
    const columns = [...modelStore.elements.values()].filter((e) => modelStore.nodes.get(e.nodeI)!.x === modelStore.nodes.get(e.nodeJ)!.x).map((e) => e.id);
    expect(columns.length).toBe(6);
    const kindCover = { ...designData().covers, column: 0.07 };
    patchDesignData({ covers: kindCover } as never);
    const byKind = jointLines();
    expect(byKind).not.toEqual(base);
    patchDesignData({ covers: { ...kindCover, column: designData().covers.column === 0.07 ? 0.03 : designData().covers.column } } as never);
    patchDesignData({ coverByElement: Object.fromEntries(columns.map((id) => [String(id), 0.07])) } as never);
    expect(designData().covers.column).not.toBe(0.07);
    expect(jointLines()).toEqual(byKind);
  });

  it('a cover set on every beam element weighs in the joints as that kind cover would', () => {
    solvedFrame();
    setSheetCode('cirsoc201-2025');
    setRcOption('seismic', true); setSeismicBasis('aci');
    const base = jointLines();
    const beams = [...modelStore.elements.values()].filter((e) => modelStore.nodes.get(e.nodeI)!.z === modelStore.nodes.get(e.nodeJ)!.z).map((e) => e.id);
    expect(beams.length).toBe(4);
    const before = designData().covers;
    patchDesignData({ covers: { ...before, beam: 0.07 } } as never);
    const byKind = jointLines();
    expect(byKind).not.toEqual(base);
    patchDesignData({ covers: before } as never);
    patchDesignData({ coverByElement: Object.fromEntries(beams.map((id) => [String(id), 0.07])) } as never);
    expect(jointLines()).toEqual(byKind);
  });
});
