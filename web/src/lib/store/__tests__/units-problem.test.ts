/**
 * One physical problem is one model, whatever units it is typed in: the closed forms hold with the
 * numbers a person reads, and nothing a project is shown in reaches what it stores or computes.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';

vi.hoisted(() => {
  const kept = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
    getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, String(v)); }, removeItem: (k: string) => { kept.delete(k); },
    clear: () => kept.clear(), key: (i: number) => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  } });
});

import { historyStore, modelStore, resultsStore, tabManager, uiStore } from '..';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { axesStore } from '../../axes/axes.svelte';
import { globalAxes } from '../../features';
import { projectSetup } from '../project-setup.svelte';
import { verificationStore } from '../verification.svelte';
import { buildSheet } from '../../steel-sheets/sheet';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { deserializeProject, serializeProject } from '../file';
import { fromQ, toQ, unitQ } from '../display-units.svelte';
import { unitInputCommit, unitInputText } from '../../utils/unit-input';
import { systemOf, UNIT_OPTIONS, UNIT_SYSTEMS, type UnitChoice } from '../../utils/unit-choice';
import { UNIT_QUANTITIES } from '../../utils/units';
import { allChoices, DEFAULT_AXES, sameChoice, type AxesChoice } from '../../axes/frame';
import { anyChoice, OTHER_CHOICES, worth } from '../../utils/__tests__/reference-units';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  uiStore.analysisMode = '3d';
  while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs[1]!.id);
  modelStore.clear({ newProject: true }); projectSetup.startNew(); historyStore.clear(); tabManager.init();
});

const CHOICES: readonly UnitChoice[] = [
  ...UNIT_SYSTEMS.map((system) => ({ system })),
  ...UNIT_OPTIONS.length.flatMap((length) => UNIT_OPTIONS.force.map((force) => ({ system: 'SI', length, force }) as UnitChoice)),
];

/** Typed as a person does, in the units on screen, with every digit they have. */
const typed = (shown: number, q: Parameters<typeof fromQ>[1]) => fromQ(Number(String(shown)), q);

/** A cantilever of length L with q along it, typed in the units on screen, and what the app shows of its answer. */
function cantilever(L: number, q: number, E: number, I: number): { reaction: number; moment: number; sag: number } {
  modelStore.clear();
  const inertia = typed(I, 'inertia'), load = typed(q, 'distributedLoad');
  const m = modelStore.addMaterial({ name: 'm', e: typed(E, 'stress'), nu: 0.3, rho: 0 }), s = modelStore.addSection({ name: 's', a: 1, iz: inertia, iy: inertia, j: inertia });
  const i = modelStore.addNode(0, 0, 0), j = modelStore.addNode(typed(L, 'length'), 0, 0), e = modelStore.addElement(i, j, 'frame');
  modelStore.updateElement(e, { materialId: m, sectionId: s });
  modelStore.addDistributedLoad3D(e, 0, 0, -load, -load, undefined, undefined, 1, { frame: 'global' });
  modelStore.addSupport(i, 'fixed3d');
  const r = modelStore.solve3D(false) as AnalysisResults3D;
  if (!r || typeof r === 'string') throw new Error(String(r));
  const base = r.reactions.find((x) => x.nodeId === i)!, tip = r.displacements.find((x) => x.nodeId === j)!;
  return { reaction: toQ(Math.abs(base.fz), 'force'), moment: toQ(Math.abs(base.my), 'moment'), sag: toQ(Math.abs(tip.uz), 'displacement') };
}

describe('the same physical problem', () => {
  it('a textbook one in feet and kips: 20 ft with 1 kip/ft is 20 kip and 200 kip·ft at the base', () => {
    projectSetup.setSystem('Imperial');
    const r = cantilever(20, 1, 29000, 800);
    expect(r.reaction).toBeCloseTo(20, 9);
    expect(r.moment).toBeCloseTo(200, 8);
    // w·L⁴ / 8EI in inches and kips: (1/12)·240⁴ / (8·29000·800).
    expect(r.sag).toBeCloseTo(((1 / 12) * 240 ** 4) / (8 * 29000 * 800), 8);
  });

  it('and in kgf and metres: 4 m with 250 kgf/m is 1000 kgf and 2000 kgf·m, kept as 2.4516625 kN/m', () => {
    projectSetup.setUnits({ system: 'SI', force: 'kgf' });
    const r = cantilever(4, 250, 2.1e6, 8000);
    expect(modelStore.loads.map((l) => (l.data as { qZI: number }).qZI)).toEqual([-2.4516625]);
    expect(r.reaction).toBeCloseTo(1000, 7);
    expect(r.moment).toBeCloseTo(2000, 7);
  });

  it('has the closed form\'s answer in the units shown, for any choice of them', () => {
    const num = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
    fc.assert(fc.property(anyChoice(), num(1, 12), num(0.5, 80), num(1e4, 2.1e5), num(1e-6, 1e-2), (c, L, q, E, I) => {
      projectSetup.setUnits(c);
      const shown = (v: number, of: Parameters<typeof toQ>[1]) => Number(toQ(v, of).toPrecision(4));
      const l = shown(L, 'length'), w = shown(q, 'distributedLoad'), e = shown(E, 'stress'), i = shown(I, 'inertia');
      const [m, load, mod, inertia] = [l * worth(unitQ('length')), w * worth(unitQ('distributedLoad')), e * worth(unitQ('stress')), i * worth(unitQ('inertia'))];
      const r = cantilever(l, w, e, i), said = JSON.stringify(c);
      const near = (got: number, want: number) => expect(Math.abs(got / want - 1), said).toBeLessThan(1e-9);
      near(r.reaction, (load * m) / worth(unitQ('force')));
      near(r.moment, (load * m ** 2) / 2 / worth(unitQ('moment')));
      near(r.sag, (load * m ** 4) / (8 * mod * inertia) / worth(unitQ('displacement')));
    }), { seed: 20261230, numRuns: 150 });
  });

  it('typed in any units is the same model to the last figures of a double', () => {
    projectSetup.setSystem('SI');
    const kept = () => { const l = modelStore.loads[0]!.data as { qZI: number }, m = [...modelStore.materials.values()].at(-1)!, s = [...modelStore.sections.values()].at(-1)!; return [[...modelStore.nodes.values()][1]!.x, l.qZI, m.e, s.iz]; };
    cantilever(6.096, 14.5939, 199948, 33298 * 1e-8);
    const want = kept();
    for (const c of CHOICES) {
      const si = [6.096, 14.5939, 199948, 33298 * 1e-8] as const, of = ['length', 'distributedLoad', 'stress', 'inertia'] as const;
      projectSetup.setUnits(c);
      cantilever(...(si.map((v, k) => toQ(v, of[k]!)) as [number, number, number, number]));
      kept().forEach((v, k) => expect(Math.abs(v / want[k]! - 1), `${of[k]} in ${JSON.stringify(c)}`).toBeLessThan(4 * Number.EPSILON));
    }
  });
});

describe('the checks of a steel beam', () => {
  /** An IPE 300 on fixed ends, its material, span and loads typed in the units on screen. */
  function checked(code: 'aisc360-22' | 'en1993-1-1') {
    modelStore.clear(); resultsStore.clear(); verificationStore.clear();
    const p = profileByName('IPE 300')!, near = (v: number, q: Parameters<typeof toQ>[1]) => typed(toQ(v, q), q);
    const m = modelStore.addMaterial({ name: 'A992', e: near(200000, 'stress'), nu: 0.3, rho: near(78.5, 'density'), fy: near(345, 'stress'), fu: near(450, 'stress') } as never);
    const s = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
    const a = modelStore.addNode(0, 0, near(3, 'length')), b = modelStore.addNode(near(6.7, 'length'), 0, near(3, 'length')), e = modelStore.addElement(a, b, 'frame');
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'fixed3d'); modelStore.updateElement(e, { materialId: m, sectionId: s });
    const q = near(17.3, 'distributedLoad');
    modelStore.addDistributedLoad3D(e, 0, 0, -q, -q, undefined, undefined, 1); modelStore.addNodalLoad3D(b, near(-40, 'force'), 0, 0, 0, 0, 0, 1);
    const r = modelStore.solveCombinations3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
    return buildSheet(code).pieces.flatMap((x) => x.members).find((x) => x.elementId === e)!.rows.map((x) => [x.titleKey, x.status, x.clause, x.ratio, x.demand, x.capacity] as const);
  }

  it.each(['aisc360-22', 'en1993-1-1'] as const)('%s: the same rows, statuses and ratios whatever units the beam was typed in', (code) => {
    uiStore.analysisMode = 'pro';
    projectSetup.setSystem('SI');
    const si = checked(code);
    expect(si.filter((r) => typeof r[3] === 'number' && r[3] > 0.01).length).toBeGreaterThan(2);
    for (const c of OTHER_CHOICES) {
      projectSetup.setUnits(c);
      const own = checked(code);
      expect(own.map((r) => r.slice(0, 3)), JSON.stringify(c)).toEqual(si.map((r) => r.slice(0, 3)));
      own.forEach((r, i) => ([3, 4, 5] as const).forEach((k) => {
        const want = si[i]![k], got = r[k];
        if (typeof want !== 'number') { expect(got).toBe(want); return; }
        expect(Math.abs((got as number) - want), `${r[0]} in ${JSON.stringify(c)}: ${got} for ${want}`).toBeLessThanOrEqual(1e-10 * Math.max(1e-3, Math.abs(want)));
      }));
    }
  });
});

describe('what a project is shown in', () => {
  it('goes through every pair of units, any single one and every axes, and back, with no figure of the model, its results or its file moved', async () => {
    cantilever(6.1, 14.59, 2e5, 33300);
    modelStore.addNodalLoad3D(2, 1 / 3, -2 / 7, 0.1 + 0.2, 1e-9, 0, 0, 1);
    expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
    const file = () => { const { setup: _s, timestamp: _t, ...rest } = JSON.parse(serializeProject()) as Record<string, unknown>; return JSON.stringify(rest); };
    const state = () => [JSON.stringify(modelStore.snapshot()), JSON.stringify(resultsStore.results3D), file()];
    const before = state(), version = modelStore.modelVersion, undo = historyStore.undoCount;
    const singles = Object.entries(UNIT_OPTIONS).flatMap(([k, us]) => us.map((u) => ({ system: 'SI', per: { [k]: u } }) as UnitChoice));
    for (const c of [...CHOICES, ...singles]) {
      projectSetup.setUnits({ ...c, decimals: { force: 2 } });
      const x = [...modelStore.nodes.values()][1]!.x;
      for (const q of UNIT_QUANTITIES) expect(unitInputCommit(unitInputText(x, q, uiStore.unitSystem), x, q, uiStore.unitSystem), `${q} in ${uiStore.unitSystem}`).toBeNull();
      expect(JSON.stringify(modelStore.snapshot())).toBe(before[0]);
    }
    for (const a of allChoices()) projectSetup.setAxes(a);
    expect(state()).toEqual(before);
    projectSetup.setUnits({ system: 'SI' });
    projectSetup.setAxes(DEFAULT_AXES);
    expect(state()).toEqual(before);
    expect([modelStore.modelVersion, historyStore.undoCount]).toEqual([version, undo]);
  });

  it('two projects never touch each other, whatever is typed, changed, solved, undone, saved and reopened in each', async () => {
    interface Known { loads: number[]; undo: number[][]; units: UnitChoice; axes: AxesChoice; span: number; solved: boolean }
    const step = fc.oneof(
      { weight: 4, arbitrary: fc.record({ do: fc.constant('load' as const), q: fc.integer({ min: 1, max: 400 }) }) },
      { weight: 2, arbitrary: fc.record({ do: fc.constant('units' as const), c: anyChoice() }) },
      { weight: 2, arbitrary: fc.record({ do: fc.constant('axes' as const), a: fc.constantFrom(...allChoices()) }) },
      { weight: 4, arbitrary: fc.record({ do: fc.constantFrom('switch' as const, 'solve' as const, 'undo' as const, 'reopen' as const) }) },
    );
    let solved = 0, reopened = 0;
    await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 8, maxLength: 24 }), async (steps) => {
      while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs[1]!.id);
      const known = new Map<string, Known>();
      const begin = (span: number) => {
        modelStore.clear({ newProject: true }); projectSetup.startNew();
        const i = modelStore.addNode(0, 0, 0), j = modelStore.addNode(span, 0, 0);
        modelStore.addElement(i, j, 'frame'); modelStore.addSupport(i, 'fixed3d'); historyStore.clear();
        known.set(tabManager.activeTabId!, { loads: [], undo: [], units: { system: 'SI' }, axes: DEFAULT_AXES, span, solved: false });
      };
      begin(3); tabManager.createTab(); begin(5);
      const here = () => known.get(tabManager.activeTabId!)!;
      /** A tab keeps no results: coming back to one that had them solves it again. */
      const goTo = async (id: string) => { tabManager.switchTab(id); if (here().solved) expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true }); };
      const check = () => {
        const k = here();
        expect(uiStore.unitSystem).toBe(systemOf(k.units));
        expect(sameChoice(projectSetup.axes ?? DEFAULT_AXES, k.axes)).toBe(true);
        expect(sameChoice(axesStore.choice, globalAxes() ? k.axes : DEFAULT_AXES)).toBe(true);
        expect(modelStore.loads.map((l) => -(l.data as { qZI: number }).qZI)).toEqual(k.loads);
        expect(Math.max(...[...modelStore.nodes.values()].map((n) => n.x))).toBe(k.span);
        if (!k.solved) return;
        const base = Math.abs(resultsStore.results3D!.reactions[0]!.fz), want = k.loads.reduce((a, q) => a + q, 0) * k.span;
        expect(Math.abs(toQ(base, 'force') * worth(unitQ('force')) - want)).toBeLessThan(1e-9 * want);
      };
      for (const s of steps) {
        const k = here();
        if (s.do === 'load') {
          const q = fromQ(s.q, 'distributedLoad');
          expect(Math.abs(q / (s.q * worth(unitQ('distributedLoad'))) - 1)).toBeLessThan(1e-14);
          modelStore.addDistributedLoad3D(1, 0, 0, -q, -q, undefined, undefined, 1, { frame: 'global' });
          k.undo.push(k.loads); k.loads = [...k.loads, q]; k.solved = false;
        }
        if (s.do === 'units') { projectSetup.setUnits(s.c); k.units = s.c; }
        if (s.do === 'axes') { projectSetup.setAxes(s.a); k.axes = s.a; }
        if (s.do === 'switch') await goTo(tabManager.tabs.find((x) => x.id !== tabManager.activeTabId)!.id);
        if (s.do === 'solve' && k.loads.length) { expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true }); k.solved = true; solved++; }
        if (s.do === 'undo' && k.undo.length) { historyStore.undo(); k.loads = k.undo.pop()!; k.solved = false; }
        if (s.do === 'reopen') { const text = serializeProject(); expect(deserializeProject(text)).toBeTruthy(); k.undo = []; k.solved = false; reopened++; }
        check();
      }
      for (const { id } of [...tabManager.tabs]) { await goTo(id); check(); }
    }), { seed: 20261230, numRuns: 60 });
    expect(solved).toBeGreaterThan(30);
    expect(reopened).toBeGreaterThan(30);
  }, 120_000);
});
