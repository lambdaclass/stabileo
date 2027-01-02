import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as methods from '../../engine/combination-methods';
import { initSolver } from '../../engine/wasm-solver';
import '../index';
import { publishCombinations3D } from '../active-results';
import { historyStore } from '../history.svelte';
import { modelStore } from '../model.svelte';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, designSets, setAdopted, setRcOption, setSheetCode, setTorsionMode, type SheetRows } from '../rc-sheets.svelte';
import { clearSheets } from '../rc-sheets-view.svelte';
import { swayParts } from '../rc-sheets-sway';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';

vi.mock('../../engine/combination-methods', async (original) => {
  const real = await original<typeof methods>();
  return { ...real, superposed: vi.fn(real.superposed) };
});
const summed = vi.mocked(methods.superposed);

type Solved = Parameters<typeof publishCombinations3D>[0];
function solve(): Solved {
  const all = modelStore.solveCombinations3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  return all as Solved;
}

let concrete = 0, beams: number[] = [], dead = 0, wind = 0;

function frame() {
  concrete = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const rect = (name: string, b: number, h: number) => modelStore.addSection({ name, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 0.2 * b ** 3 * h, b, h, shape: 'rect' } as never);
  const col = rect('40×40', 0.4, 0.4), bm = rect('25×50', 0.25, 0.5), xs = [0, 5, 10.5];
  const base = xs.map((x) => modelStore.addNode(x, 0, 0)), top = xs.map((x) => modelStore.addNode(x, 0, 3.2));
  const cols = base.map((b, i) => modelStore.addElement(b, top[i]!, 'frame'));
  beams = [0, 1].map((i) => modelStore.addElement(top[i]!, top[i + 1]!, 'frame'));
  for (const [ids, sec] of [[cols, col], [beams, bm]] as const) for (const id of ids) { modelStore.updateElementSection(id, sec); modelStore.updateElementMaterial(id, concrete); }
  for (const b of base) modelStore.addSupport(b, 'fixed3d');
  const of = (type: string) => modelStore.model.loadCases.find((c) => c.type === type)!.id;
  dead = of('D'); wind = modelStore.addLoadCase('Wind', 'W');
  const quake = modelStore.addLoadCase('Quake', 'E'), live = of('L');
  for (const b of beams) {
    modelStore.addDistributedLoad3D(b, 0, 0, -32, -32, undefined, undefined, dead);
    modelStore.addDistributedLoad3D(b, 0, 0, -14, -14, undefined, undefined, live);
  }
  modelStore.addNodalLoad3D(top[0]!, 45, 0, 0, 0, 0, 0, wind);
  modelStore.addNodalLoad3D(top[0]!, 60, 12, 0, 0, 0, 0, quake);
  modelStore.addCombination('1.2D + 1.6L', [{ caseId: dead, factor: 1.2 }, { caseId: live, factor: 1.6 }]);
  modelStore.addCombination('1.2D + L + 1.6W', [{ caseId: dead, factor: 1.2 }, { caseId: live, factor: 1 }, { caseId: wind, factor: 1.6 }]);
  modelStore.addCombination('0.9D + E', [{ caseId: dead, factor: 0.9 }, { caseId: quake, factor: 1 }]);
  recognizePhysicalElements();
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); clearSheets();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  frame();
});

describe('a project edited step by step', () => {
  it('shows after each edit the rows it shows when everything is designed anew', () => {
    let held = solve();
    publishCombinations3D(held);
    const same = (): SheetRows => {
      const rows = buildSheetRows();
      publishCombinations3D(solve());
      const anew = buildSheetRows();
      publishCombinations3D(held);
      expect(rows.beam.length).toBe(2);
      expect(rows.column.length).toBe(3);
      expect(rows).toStrictEqual(anew);
      return rows;
    };
    const first = same();
    const [beam, other] = first.beam, line = first.line[0]!, column = first.column[1]!;
    const edits: Array<[string, () => void]> = [
      ['the bars of a line', () => setAdopted(line.key, { ...line.proposed, bottom: { ...line.proposed.bottom, count: line.proposed.bottom.count + 2 } } as never)],
      ['its proposal back', () => setAdopted(line.key, null)],
      ['the bars of a beam', () => setAdopted(beam!.key, { ...beam!.proposed, stirrups: { ...beam!.proposed.stirrups, spacing: 0.1 } })],
      ['the bars of the other beam too', () => setAdopted(other!.key, { ...other!.proposed, stirrups: { ...other!.proposed.stirrups, legs: 4 } })],
      ['the bars of a column', () => setAdopted(column.key, { ...column.proposed, tieSpacing: 0.1 } as never)],
      ['torsion kept whole', () => setTorsionMode('equilibrium')],
      ['moments at the faces', () => setRcOption('faces', true)],
      ['moments at the axes', () => setRcOption('faces', false)],
      ['the concrete', () => { modelStore.updateMaterial(concrete, { fc: 25, fy: 25 }); held = solve(); publishCombinations3D(held); }],
      ['the loads', () => { modelStore.addDistributedLoad3D(beams[0]!, 0, 0, -18, -18, undefined, undefined, dead); modelStore.addNodalLoad3D(3, 20, 0, 0, 0, 0, 0, wind); held = solve(); publishCombinations3D(held); }],
      ['the code, to ACI 318-19', () => setSheetCode('aci318-19')],
      ['the code, to Eurocode 2', () => setSheetCode('en1992-1-1')],
      ['the code, back', () => setSheetCode('cirsoc201-2025')],
      ['every bar back to its proposal', () => { for (const k of [beam!.key, other!.key, column.key]) setAdopted(k, null); }],
    ];
    const seen = [JSON.stringify(first)];
    for (const [what, edit] of edits) {
      edit();
      const rows = JSON.stringify(same());
      if (what !== 'torsion kept whole') expect(rows, what).not.toBe(seen.at(-1));
      seen.push(rows);
    }
  }, 120_000);
});

describe('the wind, earthquake and first-order states of a combination', () => {
  it('are those of its cases, summed once and only when they are read', () => {
    const held = solve();
    publishCombinations3D(held);
    summed.mockClear();
    const { sets } = designSets();
    expect(summed).not.toHaveBeenCalled();
    expect(sets.map((s) => s.name)).toEqual(['1.2D + 1.6L', '1.2D + L + 1.6W', '0.9D + E']);
    for (const set of sets) {
      const factors = modelStore.combinations.find((c) => c.name === set.name)!.factors;
      const parts = swayParts(factors, set.result);
      summed.mockClear();
      const read = () => ({ lateral: set.lateral, quake: set.quake, firstOrder: set.firstOrder });
      expect(read()).toEqual({ lateral: parts.lateral, quake: parts.quake, firstOrder: parts.firstOrder });
      const made = summed.mock.calls.length;
      expect({ ...set }).toEqual({ ...set, ...read() });
      expect(read().lateral).toBe(set.lateral);
      expect(summed.mock.calls.length).toBe(made);
    }
    expect(sets.map((s) => [!!s.lateral, !!s.quake])).toEqual([[false, false], [true, false], [true, true]]);
  });

  it('are not summed again when only bars change', () => {
    publishCombinations3D(solve());
    const first = buildSheetRows();
    expect(first.column[0]!.demand.cases.some((c) => c.sway)).toBe(true);
    summed.mockClear();
    setAdopted(first.beam[0]!.key, first.beam[0]!.proposed);
    const after = buildSheetRows();
    expect(summed).not.toHaveBeenCalled();
    expect(after.column.map((r) => r.demand)).toEqual(first.column.map((r) => r.demand));
  });
});
