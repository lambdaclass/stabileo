/**
 * A support moved by hand past the end of the beam it carries leaves a gap: no bar anchors in it,
 * and the line says so instead of counting the support's width from the node.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows } from '../rc-sheets.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

/** A 5 m beam of 20 × 50 between two 40 × 40 columns, each moved `out` m away from the span. */
function line(out: number, roundTo = (v: number) => v) {
  const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const bm = modelStore.addSection({ name: '20×50', a: 0.1, iy: 0.2 * 0.5 ** 3 / 12, iz: 0.5 * 0.2 ** 3 / 12, j: 0.002, b: 0.2, h: 0.5, shape: 'rect' } as never);
  const frame = (a: number, b: number, s: number) => { const e = modelStore.addElement(a, b, 'frame'); modelStore.updateElementSection(e, s); modelStore.updateElementMaterial(e, conc); return e; };
  const tops = [0, 5].map((x) => {
    const foot = modelStore.addNode(x, 0, 0), top = modelStore.addNode(x, 0, 3);
    modelStore.addSupport(foot, 'fixed3d');
    const at = { x: roundTo(x === 0 ? -out : out), y: 0, z: 0 };
    modelStore.setElementOffset(frame(foot, top, col), out ? { frame: 'global', i: at, j: at } : null);
    return top;
  });
  const beam = frame(tops[0]!, tops[1]!, bm), dead = modelStore.model.loadCases[0]!.id;
  modelStore.addDistributedLoad3D(beam, 0, 0, -60, -60, undefined, undefined, dead);
  modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }]);
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  return buildSheetRows().line[0]!;
}

describe('a column past the end of the beam', () => {
  it('anchors the beam up to its near face on the node, and not one step further', () => {
    for (const out of [0, 0.1, 0.2]) { modelStore.clear(); expect(line(out).status, `${out}`).toBe('ok'); }
    for (const out of [0.21, 0.25, 0.3, 0.5]) {
      modelStore.clear();
      const l = line(out);
      expect(l.status, `${out}`).toBe('fail');
      expect(Math.min(...l.bars.map((b) => b.from)), `${out}`).toBeGreaterThanOrEqual(-1e-9);
    }
  }, 120_000);

  it('is on the node within the rounding a fixed point is written with', () => {
    expect(line(0.2000004, (v) => Math.round(v * 1e6) / 1e6).status).toBe('ok');
  }, 120_000);
});
