/**
 * A settlement happens once: not in every case, and not Σ factors times in a combination.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { resultsStore } from '../../store';
import { figureCaption } from '../../export/figure';
import { t } from '../../i18n';
import { initSolver } from '../wasm-solver';
import { SETTLEMENT_CASE_ID } from '../settlement-case';

const L = 6, SETTLE = -0.01;
let mid = 0, tip = 0, dead = 0, live = 0, combo = 0;

/** A two-span continuous beam along X whose middle support settles 10 mm. */
function beam() {
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0);
  mid = modelStore.addNode(L, 0, 0);
  const c = modelStore.addNode(2 * L, 0, 0);
  tip = c;
  const e1 = modelStore.addElement(a, mid, 'frame');
  const e2 = modelStore.addElement(mid, c, 'frame');
  const pin = { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } };
  const roller = { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } };
  modelStore.addSupport(a, 'custom3d', undefined, pin);
  modelStore.addSupport(mid, 'custom3d', undefined, { ...roller, dz: SETTLE });
  modelStore.addSupport(c, 'custom3d', undefined, roller);
  for (const x of [...modelStore.combinations]) modelStore.removeCombination(x.id);
  dead = modelStore.addLoadCase('D', 'D');
  live = modelStore.addLoadCase('L', 'L');
  for (const e of [e1, e2]) modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, undefined, undefined, dead);
  modelStore.addDistributedLoad3D(e1, 0, 0, -5, -5, undefined, undefined, live);
  combo = modelStore.addCombination('1.2D + 1.6L', [{ caseId: dead, factor: 1.2 }, { caseId: live, factor: 1.6 }]);
}

const uz = (r: { displacements: Array<{ nodeId: number; uz: number }> }, n: number) => r.displacements.find((d) => d.nodeId === n)!.uz;
const rz = (r: { reactions: Array<{ nodeId: number; fz: number }> }, n: number) => r.reactions.find((d) => d.nodeId === n)?.fz ?? 0;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { uiStore.analysisMode = '3d'; });

describe('an imposed settlement in a combination', () => {
  for (const [name, solve] of [
    ['sequential', () => modelStore.solveCombinations3D(false, false, true)],
    ['parallel', () => modelStore.solveCombinations3DParallel(false, false, true)],
  ] as const) {
    it(`is applied once, whatever the factors (${name})`, async () => {
      beam();
      const r = await solve();
      if (!r || typeof r === 'string') throw new Error(String(r));
      // Each load case is solved on the structure without it: the middle support stays put.
      expect(uz(r.perCase.get(dead)!, mid)).toBeCloseTo(0, 12);
      expect(uz(r.perCase.get(live)!, mid)).toBeCloseTo(0, 12);
      // The settlement case holds it, alone.
      const s = r.perCase.get(SETTLEMENT_CASE_ID)!;
      expect(uz(s, mid)).toBeCloseTo(SETTLE, 12);
      // The combination moves the support by the settlement — not by 2.8 times it.
      const c = r.perCombo.get(combo)!;
      expect(uz(c, mid)).toBeCloseTo(SETTLE, 12);
      // And it is exactly the factored cases plus the settlement, once.
      for (const n of [mid, tip]) {
        expect(rz(c, n)).toBeCloseTo(1.2 * rz(r.perCase.get(dead)!, n) + 1.6 * rz(r.perCase.get(live)!, n) + rz(s, n), 8);
      }
      // A settlement on a continuous beam, with no load, is self-equilibrated.
      const sum = [...s.reactions].reduce((t, x) => t + x.fz, 0);
      expect(Math.abs(sum)).toBeLessThan(1e-8);
    });
  }
});

describe('an imposed settlement in a 2D combination', () => {
  beforeEach(() => { uiStore.analysisMode = '2d'; });

  it('is applied once too', () => {
    modelStore.clear();
    const a = modelStore.addNode(0, 0), m = modelStore.addNode(L, 0), c = modelStore.addNode(2 * L, 0);
    const e1 = modelStore.addElement(a, m, 'frame'), e2 = modelStore.addElement(m, c, 'frame');
    modelStore.addSupport(a, 'pinned');
    modelStore.addSupport(m, 'rollerX', undefined, { dz: SETTLE });
    modelStore.addSupport(c, 'rollerX');
    for (const x of [...modelStore.combinations]) modelStore.removeCombination(x.id);
    const d = modelStore.addLoadCase('D', 'D'), l = modelStore.addLoadCase('L', 'L');
    for (const e of [e1, e2]) modelStore.addDistributedLoad(e, -10, -10, undefined, undefined, d);
    modelStore.addDistributedLoad(e1, -5, -5, undefined, undefined, l);
    const k = modelStore.addCombination('1.2D + 1.6L', [{ caseId: d, factor: 1.2 }, { caseId: l, factor: 1.6 }]);
    const r = modelStore.solveCombinations(false);
    if (!r || typeof r === 'string') throw new Error(String(r));
    // Not 2.8 × 10 mm at the settled support.
    expect(uz(r.perCombo.get(k)! as never, m)).toBeCloseTo(SETTLE, 9);
    resultsStore.setCombinationResults(r.perCase, r.perCombo, r.envelope ?? null);
    resultsStore.activeCaseId = SETTLEMENT_CASE_ID;
    expect(resultsStore.results).not.toBeNull();
    expect(figureCaption()).toContain(t('svc.settlementCase'));
  });
});

describe('the 2D settlement case', () => {
  beforeEach(() => { uiStore.analysisMode = '2d'; });

  it('is solved on the same structure as the load cases: a sliding joint included', async () => {
    const { validateAndSolve2D } = await import('../solver-service');
    modelStore.clear();
    const a = modelStore.addNode(0, 0), m = modelStore.addNode(L, 0), c = modelStore.addNode(2 * L, 0);
    const e1 = modelStore.addElement(a, m, 'frame'), e2 = modelStore.addElement(m, c, 'frame');
    // The first span slides vertically where it meets the settled support.
    modelStore.updateElement(e1, { releaseJ: { mz: false, slide: 'z', slideAxis: 'global' } } as never);
    modelStore.addSupport(a, 'fixed');
    modelStore.addSupport(m, 'rollerX', undefined, { dz: SETTLE });
    modelStore.addSupport(c, 'rollerX');
    for (const x of [...modelStore.combinations]) modelStore.removeCombination(x.id);
    const d = modelStore.addLoadCase('D', 'D');
    modelStore.addDistributedLoad(e2, -10, -10, undefined, undefined, d);
    modelStore.addCombination('1.2D', [{ caseId: d, factor: 1.2 }]);
    const r = modelStore.solveCombinations(false);
    if (!r || typeof r === 'string') throw new Error(String(r));
    const alone = validateAndSolve2D({ ...modelStore.model, loads: [] } as never, false);
    if (!alone || typeof alone === 'string') throw new Error(String(alone));
    const ry = (x: { reactions: Array<{ nodeId: number; rz?: number; rx?: number; my?: number }> }, n: number) => x.reactions.find((q) => q.nodeId === n);
    expect(ry(r.perCase.get(SETTLEMENT_CASE_ID)! as never, a)).toEqual(ry(alone as never, a));
  });
});

describe('a settlement in the Advanced multi-case solve', () => {
  it('is applied once, as in the combination solve', async () => {
    const { buildSolverInput3D } = await import('../solver-service');
    const { solveMultiCase3D, solve3D } = await import('../wasm-solver');
    const { addSettlementToMultiCase3D, withoutSettlement } = await import('../settlement-case');
    uiStore.analysisMode = 'pro';
    beam();
    const input = buildSolverInput3D({ ...modelStore.model, supports: withoutSettlement(modelStore.supports) } as never, false, false)!;
    const loadsOf = (id: number) => buildSolverInput3D({ ...modelStore.model, loads: modelStore.model.loads.filter((l) => (l.data as { caseId?: number }).caseId === id) } as never, false, false)!.loads;
    const combos = [{ name: '1.2D + 1.6L', factors: { D: 1.2, L: 1.6 } }];
    const r = solveMultiCase3D({ solver: input, loadCases: [{ name: 'D', loads: loadsOf(dead) }, { name: 'L', loads: loadsOf(live) }], combinations: combos });
    const settle = solve3D({ ...buildSolverInput3D(modelStore.model as never, false, false)!, loads: [] });
    if (typeof settle === 'string') throw new Error(settle);
    const out = addSettlementToMultiCase3D(r, settle, combos, 'Settlement', new Map());
    expect(out.caseResults.map((c: { name: string }) => c.name)).toEqual(['D', 'L', 'Settlement']);
    expect(uz(out.combinationResults[0].results, mid)).toBeCloseTo(SETTLE, 9);
  });
});

describe.each(['sequential', 'parallel'])('the %s combination publication', route => {
  it.each(['solveEach', 'pdelta', 'linear'] as const)('judges the separate settlement result by its use in %s', async method => {
    const { resultsStore } = await import('../../store');
    beam();
    if (method === 'solveEach') {
      const support = [...modelStore.supports.values()].find(s => s.nodeId === tip)!;
      modelStore.updateSupport(support.id, { uplift: true });
      modelStore.adoptAnalysis({ combinationMethod: 'solveEach' });
    }
    let magnitude: number | undefined;
    if (method === 'pdelta') {
      modelStore.adoptAnalysis({ perCombination: 'pdelta' });
      magnitude = modelStore.addCombination('ABS', [{ caseId: dead, factor: 1 }]);
      modelStore.updateCombination(magnitude, { method: 'abs' });
    }
    const b = route === 'parallel'
      ? await modelStore.solveCombinations3DParallel(false, false, true)
      : modelStore.solveCombinations3D(false, false, true);
    if (!b || typeof b === 'string') throw new Error(String(b));
    const own = b.perCombo.get(combo)!;
    expect(uz(own, mid)).toBeCloseTo(SETTLE, 9);
    if (method === 'solveEach') expect(own.nonlinear?.converged).toBe(true);
    if (method === 'pdelta') expect(own.secondOrder?.converged).toBe(true);
    const settlement = b.perCase.get(SETTLEMENT_CASE_ID)!;
    expect(uz(settlement, mid)).toBeCloseTo(SETTLE, 9);
    if (magnitude !== undefined) expect(b.perCombo.has(magnitude)).toBe(true);
    const cases = new Map(b.perCase).set(SETTLEMENT_CASE_ID, {
      ...settlement, structuredDiagnostics: [{ code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE' }],
    });
    resultsStore.setCombinationResults3D(cases, b.perCombo, b.envelope);
    resultsStore.activeComboId = combo;
    resultsStore.activeView = 'combo';
    if (method === 'linear') expect(resultsStore.results3D).toBeNull();
    else expect(resultsStore.results3D?.displacements.find(d => d.nodeId === mid)?.uz).toBeCloseTo(SETTLE, 9);
    if (magnitude !== undefined) {
      resultsStore.activeComboId = magnitude;
      expect(resultsStore.results3D).toBeNull();
      expect(resultsStore.displaySets3D.combos.has(magnitude)).toBe(false);
    }
  });
});
