/** A name in the axes chosen never spells another one: sheets, files and reports know a load by its name. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { generateShareURL, loadFromURLHash } from '../../utils/url-sharing';
import { designSets } from '../../store/rc-sheets.svelte';
import { currentWorkbookSheets } from '../../store/project-workbook';
import { unnamedFingerprint } from '../../store/design-fingerprint';
import { applyWorkbook } from '../../excel-import/apply';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { axesStore } from '../axes.svelte';
import { allChoices, makeFrame, type AxesChoice } from '../frame';
import { caseNames, caseNameShown, combinationNames, combinationNameShown, markGeneratedCases, namedCases, namedCombinations } from '../case-names';

const WAYS = ['+X', '−X', '+Y', '−Y', '+Z', '−Z'];
const Y_UP: AxesChoice = { up: '+Y', right: '+Z', hand: 'right' };
const origin = { code: 'cirsoc101', edition: '2025', rule: '2.3.2', purpose: 'strength' } as never;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; axesStore.reset(); modelStore.clear({ newProject: true }); });
afterEach(() => { axesStore.reset(); modelStore.clear(); resultsStore.clear(); vi.unstubAllGlobals(); });

/** A column with the winds Stabileo names and, under the same words, those a person typed: the six there can be. */
function project(byHand = WAYS): { generated: number[]; typed: number[] } {
  modelStore.model.loadCases = []; modelStore.model.combinations = [];
  const m = modelStore.addMaterial({ name: 'C', e: 30000, nu: 0.2, rho: 25 }), s = modelStore.addSection({ name: '30x30', a: 0.09, iy: 6.75e-4, iz: 6.75e-4, j: 1.1e-3, b: 0.3, h: 0.3 });
  const a = modelStore.addNode(1, 2, 0), b = modelStore.addNode(1, 2, 4), e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, m); modelStore.updateElementSection(e, s); modelStore.addSupport(a, 'fixed3d');
  const generated: number[] = [], typed: number[] = [];
  WAYS.slice(0, 4).forEach((w, i) => generated.push(modelStore.addLoadCase(`Viento ${w}`, 'W', { axisNamed: true })) && modelStore.addNodalLoad3D(b, 1 + i, 2, -3, 0, 0, 0, generated.at(-1)!));
  byHand.forEach((w, i) => typed.push(modelStore.addLoadCase(`Viento ${w}`, 'W')) && modelStore.addNodalLoad3D(b, 10 + i, 20, -30, 0, 0, 0, typed.at(-1)!));
  for (const id of generated) modelStore.addCombination(`U1: 1.2 ${modelStore.model.loadCases.find((c) => c.id === id)!.name}`, [{ caseId: id, factor: 1.2 }], origin);
  for (const id of typed) modelStore.addCombination(`U1: 1.2 ${modelStore.model.loadCases.find((c) => c.id === id)!.name}`, [{ caseId: id, factor: 0.5 }]);
  return { generated, typed };
}

/** What two names of the model that differ go by: as many as there were. */
const many = (names: Iterable<string>) => new Set(names).size;

describe('two names that differ in the model', () => {
  it('differ in the 48 axes, and those a person typed stay as typed', () => {
    const { generated, typed } = project(), { loadCases, combinations } = modelStore.model;
    const kept = [many(loadCases.map((c) => c.name)), many(combinations.map((c) => c.name))];
    for (const c of loadCases) if (typed.includes(c.id)) expect(caseNames().get(c.id)).toBe(c.name);
    let numbered = 0;
    for (const choice of allChoices()) {
      axesStore.choice = choice;
      const cases = caseNames(), combos = combinationNames();
      if (makeFrame(choice).identity) expect([many(cases.values()), many(combos.values())]).toEqual(kept);
      else for (const id of generated) {
        const own = loadCases.find((c) => c.id === id)!, same = loadCases.filter((c) => c.id !== id && c.name !== own.name && cases.get(c.id) === cases.get(id));
        expect(same.map((c) => c.name), `${JSON.stringify(choice)} ${own.name}`).toEqual([]);
        if (cases.get(id)!.endsWith(` (#${id})`)) numbered++;
      }
      for (const a of combinations) for (const b of combinations) if (a.name !== b.name) expect(combos.get(a.id), `${JSON.stringify(choice)} ${a.name} | ${b.name}`).not.toBe(combos.get(b.id));
      for (const c of loadCases) if (typed.includes(c.id)) expect(cases.get(c.id)).toBe(c.name);
      for (const c of combinations) if (!c.origin) expect(combos.get(c.id)).toBe(c.name);
    }
    expect(numbered).toBeGreaterThan(0);
  });

  it('go by one name wherever they are written, a whole list or a part of it', () => {
    project();
    for (const choice of allChoices()) {
      axesStore.choice = choice;
      const { loadCases, combinations } = modelStore.model, cases = caseNames(), combos = combinationNames();
      expect(loadCases.map(caseNameShown)).toEqual([...cases.values()]);
      expect(combinations.map(combinationNameShown)).toEqual([...combos.values()]);
      expect(namedCases(loadCases.slice(0, 3)).map((c) => c.name)).toEqual([...cases.values()].slice(0, 3));
      expect(namedCombinations(combinations.slice(0, 3)).map((c) => c.name)).toEqual([...combos.values()].slice(0, 3));
    }
  });

  it('known wrong result: reach the sheets as two, each with its own results, whatever the axes', async () => {
    const { generated } = project();
    modelStore.model.loadCases = modelStore.model.loadCases.filter((c) => generated.includes(c.id) || c.name === 'Viento +Z');
    const left = new Set(modelStore.model.loadCases.map((c) => c.id));
    modelStore.model.combinations = modelStore.model.combinations.filter((c) => c.factors.every((f) => left.has(f.caseId)));
    modelStore.model.loads = modelStore.model.loads.filter((l) => left.has(l.data.caseId!));
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const base = designSets().sets.map((s) => s.result);
    expect(base).toHaveLength(5);
    for (const choice of allChoices()) {
      axesStore.choice = choice;
      const { sets } = designSets();
      expect(many(sets.map((s) => s.name)), JSON.stringify(choice)).toBe(5);
      expect(sets.map((s) => s.result)).toEqual(base);
    }
  });
});

describe('a name the user typed over one of Stabileo\'s', () => {
  it('stays as typed when the axes change, and the design does not go stale for it', () => {
    const { generated } = project();
    const lc = () => modelStore.model.loadCases.find((c) => c.id === generated[0])!;
    lc().generated = true;
    const before = unnamedFingerprint();
    modelStore.updateLoadCase(lc().id, 'Viento de la calle X');
    expect(unnamedFingerprint()).toBe(before);
    markGeneratedCases();
    expect(lc()).toMatchObject({ name: 'Viento de la calle X', nameTyped: true });
    for (const choice of allChoices()) { axesStore.choice = choice; expect(caseNameShown(lc())).toBe('Viento de la calle X'); }
  });
  it('is still theirs after undoing and redoing, and in a file or a link opened again', () => {
    const { generated } = project();
    const lc = () => modelStore.model.loadCases.find((c) => c.id === generated[0])!;
    lc().generated = true;
    const before = structuredClone(modelStore.snapshot());
    modelStore.updateLoadCase(lc().id, 'Viento de la calle X');
    const after = structuredClone(modelStore.snapshot());
    modelStore.restore(before);
    expect(lc()).toMatchObject({ name: 'Viento +X', axisNamed: true });
    expect(lc().nameTyped).toBeUndefined();
    modelStore.restore(after);
    vi.stubGlobal('location', { hash: '', origin: 'https://stabileo.com', pathname: '/demo' });
    vi.stubGlobal('history', { replaceState: () => {} });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    const link = generateShareURL()!.url, file = JSON.parse(JSON.stringify(modelStore.snapshot()));
    const opened = [() => modelStore.restore(file), () => { vi.stubGlobal('location', { hash: link.slice(link.indexOf('#')), origin: 'https://stabileo.com', pathname: '/demo' }); expect(loadFromURLHash()).toBe('data'); }];
    for (const open of opened) {
      axesStore.reset(); modelStore.clear({ newProject: true });
      open();
      const typed = modelStore.model.loadCases.find((c) => c.name === 'Viento de la calle X')!;
      markGeneratedCases();
      axesStore.choice = Y_UP;
      expect(caseNameShown(typed)).toBe('Viento de la calle X');
    }
  });
});

describe('a workbook', () => {
  const sheets = () => Object.fromEntries(currentWorkbookSheets(2, { design: false }).map((s) => [s.name, [...s.rows].map((r) => [...r])])) as Record<string, unknown[][]>;
  const names = () => ({
    cases: modelStore.model.loadCases.map((c) => [c.name, !!c.axisNamed]), combinations: modelStore.model.combinations.map((c) => [c.name, !!(c.origin || c.axisNamed)]),
  });

  it('reads back the names it shows, and they go on following the axes, from the 48', () => {
    project(['+Z', '−Z']);
    const was = names();
    const files = allChoices().map((choice) => { axesStore.choice = choice; return { choice, sheets: sheets(), shown: [...combinationNames().values()] }; });
    for (const f of files) {
      axesStore.reset(); modelStore.clear();
      expect(applyWorkbook(f.sheets).problems, JSON.stringify(f.choice)).toEqual([]);
      expect(names(), JSON.stringify(f.choice)).toEqual(was);
      axesStore.choice = f.choice;
      expect([...combinationNames().values()]).toEqual(f.shown);
    }
  });

  it('takes a name changed in it as typed', () => {
    project();
    axesStore.choice = Y_UP;
    const file = sheets(), cases = file.LoadCases!, combos = file.Combinations!;
    cases[1]![1] = 'Viento norte +X'; combos[1]![0] = 'Mía +X';
    axesStore.reset(); modelStore.clear(); applyWorkbook(file);
    expect(modelStore.model.loadCases[0]).toEqual({ id: expect.any(Number), name: 'Viento norte +X', type: 'W' });
    expect(modelStore.model.combinations[0]).toMatchObject({ name: 'Mía +X' });
    expect(modelStore.model.combinations[0]!.axisNamed).toBeUndefined();
    axesStore.choice = Y_UP;
    expect(caseNameShown(modelStore.model.loadCases[0]!)).toBe('Viento norte +X');
  });

  it('has no column more when Stabileo named nothing by an axis', () => {
    modelStore.clear({ newProject: true });
    modelStore.addNode(0, 0, 0);
    expect(sheets().LoadCases![0]).toEqual(['id', 'name', 'type', 'alternatives']);
    expect(sheets().Combinations![0]).toEqual(['combination', 'case', 'factor', 'id']);
  });
});
