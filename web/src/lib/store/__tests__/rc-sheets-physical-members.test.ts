import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { render } from 'svelte/server';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { physicalGroups } from '../physical';
import { sheetsHavePhysical } from '../rc-sheets.svelte';
import { clearSheets, designSheets, sheetsRun } from '../rc-sheets-view.svelte';
import { reinforcementSheets } from '../../features';
import ProRcSheetsTab from '../../../components/pro/rc-sheets/ProRcSheetsTab.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); clearSheets();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

function solvedPortal() {
  const conc = modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const bm = modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.3 * 0.6 ** 3 / 12, iz: 0.6 * 0.3 ** 3 / 12, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const base = [0, 5].map((x) => modelStore.addNode(x, 0, 0));
  const top = [0, 5].map((x) => modelStore.addNode(x, 0, 3));
  const cols = base.map((b, i) => modelStore.addElement(b, top[i]!, 'frame'));
  const beam = modelStore.addElement(top[0]!, top[1]!, 'frame');
  for (const c of cols) { modelStore.updateElementSection(c, col); modelStore.updateElementMaterial(c, conc); }
  modelStore.updateElementSection(beam, bm); modelStore.updateElementMaterial(beam, conc);
  for (const b of base) modelStore.addSupport(b, 'fixed3d');
  const D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
  modelStore.addDistributedLoad3D(beam, 0, 0, -30, -30, undefined, undefined, D);
  modelStore.addCombination('1.4D', [{ caseId: D, factor: 1.4 }]);
  const all = modelStore.solve3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  resultsStore.setResults3D(all);
  const b = modelStore.solveCombinations3D(false, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  publishCombinations3D(b);
  return { cols, beam };
}

describe.runIf(reinforcementSheets())('the sheets on a frame nobody read as physical members', () => {
  it('the panel offers to design it, not that the model has no physical members', () => {
    solvedPortal();
    const html = render(ProRcSheetsTab).body;
    expect(html).toContain('data-testid="rc-design"');
    expect(html).not.toContain('todavía no los tiene');
    expect(html).not.toContain('the model has none yet');
  });

  it('designing reads the beam and the columns off the bars and designs them', async () => {
    const { cols, beam } = solvedPortal();
    expect(physicalGroups()).toEqual([]);
    await designSheets();
    expect(resultsStore.results3D).not.toBeNull();
    const kinds = physicalGroups().map((g) => [g.physical.kind, [...(g.members.elements ?? [])].sort((a, b) => a - b)]);
    expect(kinds).toEqual(expect.arrayContaining([['beam', [beam]], ['column', [cols[0]]], ['column', [cols[1]]]]));
    expect(kinds).toHaveLength(3);
    const rows = sheetsRun.rows!;
    expect(rows.beam.length).toBeGreaterThan(0);
    expect(rows.column).toHaveLength(2);
    expect(sheetsHavePhysical()).toBe(true);
  });

  it('a model with no bar or shell to read still says it has no physical members', () => {
    modelStore.addNode(0, 0, 0); modelStore.addNode(1, 0, 0);
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [] } as never);
    const html = render(ProRcSheetsTab).body;
    expect(html).not.toContain('data-testid="rc-design"');
  });
});
