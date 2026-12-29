import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { patchSeismic, seismicSettings } from '../seismic-design.svelte';
import { buildSheetRows, setRcOption, setSheetCode } from '../rc-sheets.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

function frame() {
  const conc = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const cs = modelStore.addSection({ name: 'C', a: 0.25, iy: 0.5 ** 4 / 12, iz: 0.5 ** 4 / 12, j: 0.1406 * 0.5 ** 4, b: 0.5, h: 0.5, shape: 'rect' } as never);
  const bm = modelStore.addSection({ name: '30×70', a: 0.21, iy: 0.3 * 0.7 ** 3 / 12, iz: 0.7 * 0.3 ** 3 / 12, j: 0.005, b: 0.3, h: 0.7, shape: 'rect' } as never);
  const node = [0, 3, 6].map((z) => [0, 6].map((x) => modelStore.addNode(x, 0, z)));
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id, E = modelStore.addLoadCase('E', 'E');
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 2; i++) { const c = modelStore.addElement(node[k]![i]!, node[k + 1]![i]!, 'frame'); modelStore.updateElementSection(c, cs); modelStore.updateElementMaterial(c, conc); }
    const b = modelStore.addElement(node[k + 1]![0]!, node[k + 1]![1]!, 'frame');
    modelStore.updateElementSection(b, bm); modelStore.updateElementMaterial(b, conc);
    modelStore.addDistributedLoad3D(b, 0, 0, -20, -20, undefined, undefined, D);
    modelStore.addNodalLoad3D(node[k + 1]![0]!, 60 * (k + 1), 0, 0, 0, 0, 0, E);
  }
  for (const n of node[0]!) modelStore.addSupport(n, 'fixed3d');
  modelStore.addCombination('D + E', [{ caseId: D, factor: 1.2 }, { caseId: E, factor: 1 }]);
  modelStore.addCombination('1.4D', [{ caseId: D, factor: 1.4 }]);
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  setSheetCode('cirsoc201-2025');
}

const cases = () => Object.fromEntries(buildSheetRows().column.flatMap((r) => r.demand.cases.map((c) => [`${r.demand.key}|${c.combo}`, c] as const)));
const mark = (levels: number[]) => patchSeismic({ softStoreys: { levels, moment: { column: 1.5, beam: 1.2, wall: 1 }, shear: { column: 1.8, beam: 1.3, wall: 1 } } });

describe('a storey declared soft, in the concrete sheets', () => {
  it('multiplies its columns by their factors in the earthquake combination and nothing else', () => {
    frame();
    const before = cases();
    mark([3]);
    const after = cases();
    const keys = Object.keys(before);
    expect(keys.length).toBe(8);
    for (const k of keys) {
      const a = before[k]!, b = after[k]!, low = /:0\|/.test(k), quake = k.endsWith('D + E');
      const fm = low && quake ? 1.5 : 1, fv = low && quake ? 1.8 : 1;
      expect(b.pu, k).toBeCloseTo(a.pu, 6);
      expect(b.mxTop, k).toBeCloseTo(a.mxTop * fm, 6);
      expect(b.mxBot, k).toBeCloseTo(a.mxBot * fm, 6);
      expect(b.vx, k).toBeCloseTo(a.vx! * fv, 6);
      if (b.sway && quake) expect(b.sway.mxTop, k).toBeCloseTo(a.sway!.mxTop * fm, 6);
    }
    expect(Math.abs(before[keys.find((k) => /:0\|D \+ E/.test(k))!]!.mxBot)).toBeGreaterThan(20);
  });

  it('multiplies the beams of its floor and leaves the other floor as it was', () => {
    frame();
    const read = () => new Map(buildSheetRows().beam.map((r) => [r.level, r.demand]));
    const before = read();
    mark([3]);
    const after = read();
    const levels = [...before.keys()];
    expect(levels).toHaveLength(2);
    const grew = levels.filter((l) => after.get(l)!.vu.value > before.get(l)!.vu.value + 1e-6);
    expect(grew).toHaveLength(1);
    const other = levels.find((l) => l !== grew[0])!;
    expect(after.get(other)!.vu.value).toBeCloseTo(before.get(other)!.vu.value, 9);
    const ends = (d: ReturnType<typeof read>) => [d.get(grew[0]!)!.start.neg.value, d.get(grew[0]!)!.end.neg.value];
    expect(Math.max(...ends(after))).toBeGreaterThan(Math.max(...ends(before)) * 1.1);
  });

  it('raises the shear with the earthquake amplified under E.060 21 by the same factor', () => {
    frame();
    setSheetCode('e060-2009'); setRcOption('seismic', true);
    const read = () => { const r = buildSheetRows(); return { column: r.column.map((x) => x.demand), beam: r.beam.map((x) => x.demand) }; };
    const before = read();
    mark([3]);
    const after = read(), low = before.column.findIndex((d) => /:0$/.test(d.key));
    expect(before.column[low]!.amplifiedShear!.x).toBeGreaterThan(10);
    before.column.forEach((d, i) => expect(after.column[i]!.amplifiedShear!.x, d.key).toBeCloseTo(d.amplifiedShear!.x * (/:0$/.test(d.key) ? 1.8 : 1), 6));
    expect(before.beam.map((d, i) => +(after.beam[i]!.amplifiedShear! / d.amplifiedShear!).toFixed(6)).sort()).toEqual([1, 1.3]);
  });

  it('reads as before once the storey is unmarked', () => {
    frame();
    const before = JSON.stringify(cases());
    mark([3]); cases();
    patchSeismic({ softStoreys: { ...seismicSettings().softStoreys, levels: [] } });
    expect(JSON.stringify(cases())).toBe(before);
  });
});
