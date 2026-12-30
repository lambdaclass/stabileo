/**
 * The other materials inside the design: a timber column (its material carries reference values),
 * an aluminium beam (a catalogued EN AW grade) and a composite filled column, solved and checked
 * by `runMaterialChecks`; the CIRSOC 301 check leaves all three alone; the desk lists them with
 * their families; the memoria carries them with the cautious vocabulary.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { publishUnfactored } from './unfactored-fixture';
import { initSolver } from '../../engine/wasm-solver';
import { materialCheckState, materialCheckSteps, otherFamilyOf, runMaterialChecks, type ChecksDone } from '../material-check.svelte';
import * as otherCodes from '../../engine/design/other-codes/run';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { historyStore } from '../history.svelte';
import { solveForDesign } from '../design-resize';
import { failingApart } from '../steel-sheets-failing.svelte';
import { runSteelVerification } from '../../engine/verification-service';
import { deskMembers } from '../design-desk';
import { regulationsStore } from '../regulations.svelte';
import { patchDesignData } from '../design-data';
import { memoriaInput } from '../memoria-inputs';
import { familySummary } from '../../report/memoria/render';
import { serializeProject, deserializeProject } from '../file';

describe('other materials in the design', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  function model() {
    modelStore.clear();
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    const timber = modelStore.addMaterial({ name: 'Pino', e: 10000, nu: 0.3, rho: 5, timber: { fb: 10, ft: 6, fc: 8, fv: 1, e: 10000, kind: 'sawn' } } as never);
    const alu = modelStore.addMaterial({ name: '6061-T6', e: 70000, nu: 0.3, rho: 27, fy: 240, gradeId: 'alu-6061-t6' } as never);
    const steel = modelStore.addMaterial({ name: 'F-36', e: 200000, nu: 0.3, rho: 78.5, fy: 355 } as never);
    const rect = modelStore.addSection({ name: 'T 15x30', a: 0.045, iz: 8.4375e-5, iy: 3.375e-4, j: 2.6e-4, b: 0.15, h: 0.3, shape: 'rect' } as never);
    const rhsA = modelStore.addSection({ name: 'RHS 100x150x6', a: 0.00286, iz: 3.9e-6, iy: 7.6e-6, j: 7.8e-6, b: 0.1, h: 0.15, t: 0.006, shape: 'RHS' } as never);
    const rhsS = modelStore.addSection({ name: 'RHS 200x8', a: 0.006144, iz: 3.78e-5, iy: 3.78e-5, j: 6e-5, b: 0.2, h: 0.2, t: 0.008, shape: 'RHS' } as never);
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(4, 0, 3), d = modelStore.addNode(4, 0, 0);
    const col = modelStore.addElement(a, b, 'frame'), beam = modelStore.addElement(b, c, 'frame'), comp = modelStore.addElement(d, c, 'frame');
    modelStore.updateElementMaterial(col, timber); modelStore.updateElementSection(col, rect);
    modelStore.updateElementMaterial(beam, alu); modelStore.updateElementSection(beam, rhsA);
    modelStore.updateElementMaterial(comp, steel); modelStore.updateElementSection(comp, rhsS);
    modelStore.updateElement(comp, { composite: { kind: 'filled', fc: 30 } } as never);
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(d, 'fixed3d');
    modelStore.addNodalLoad3D(b, 2, 0, -15, 0, 0, 0);
    const r = modelStore.solve3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    publishUnfactored(r);
    return { col, beam, comp };
  }

  it('each member gets its own checker, and the CIRSOC 301 check leaves them alone', () => {
    const { col, beam, comp } = model();
    expect(otherFamilyOf(modelStore.elements.get(col)!, modelStore.sections.get(modelStore.elements.get(col)!.sectionId), modelStore.materials.get(modelStore.elements.get(col)!.materialId) as never)).toBe('timber');
    const out = runMaterialChecks();
    expect(out).toEqual({ checked: 3 });
    const res = materialCheckState.results;
    expect(res.get(col)!.family).toBe('timber');
    expect(res.get(col)!.code).toBe('cirsoc-601');
    expect(res.get(beam)!.family).toBe('aluminium');
    expect(res.get(comp)!.family).toBe('composite');
    for (const r of res.values()) {
      expect(r.rows.length).toBeGreaterThan(0);
      expect(r.rows.filter((x) => !x.clause || !x.formula)).toEqual([]);
    }
    const checked = runSteelVerification(resultsStore.results3D!, { elements: modelStore.elements, nodes: modelStore.nodes, sections: modelStore.sections, materials: modelStore.materials, supports: modelStore.supports } as never).map((v) => v.elementId);
    expect(checked).not.toContain(beam);
    expect(checked).not.toContain(comp);
    expect(checked).not.toContain(col);
  });

  it('the desk lists them by family; the memoria states them without «satisfies»', () => {
    const { col, comp } = model();
    runMaterialChecks();
    const rows = deskMembers();
    expect(rows.find((r) => r.id === col)!.material).toBe('timber');
    expect(rows.find((r) => r.id === comp)!.material).toBe('composite');
    const m = memoriaInput((k) => k, 'en');
    const timber = m.elements.filter((e) => e.family === 'timber');
    expect(timber).toHaveLength(1);
    const html = familySummary(timber, { tr: (k) => k, msg: (x) => x.key, fmt: (v, d) => v.toFixed(d) }, 'timber');
    expect(html).toMatch(/memo\.state\.steel(Ok|Fail)/);
    expect(html).not.toContain('memo.state.ok');
    expect(m.scope.some((s) => s.code === 'cirsoc-601')).toBe(true);
  });

  it('the composite definition and the timber values travel with the project, and keep the solve', () => {
    const { col, comp } = model();
    const solved = !!resultsStore.results3D;
    modelStore.setElementDesign(comp, { composite: { kind: 'encased', fc: 25, b: 0.4, h: 0.4 } });
    expect(!!resultsStore.results3D).toBe(solved);
    const text = serializeProject();
    modelStore.clear();
    expect(deserializeProject(text)).toBe(true);
    expect((modelStore.elements.get(comp) as { composite?: { kind: string } }).composite?.kind).toBe('encased');
    const mat = modelStore.materials.get(modelStore.elements.get(col)!.materialId) as { timber?: { fb: number } };
    expect(mat.timber?.fb).toBe(10);
  });

  describe('timber by the project’s code', () => {
    const run = (material: Record<string, unknown>, adapter: string, humidity?: 1 | 2 | 3 | 4) => {
      const { col } = model();
      useTimber(adapter);
      const id = modelStore.addMaterial({ name: 'x', e: 11000, nu: 0.3, rho: 4.2, ...material } as never);
      modelStore.updateElementMaterial(col, id);
      const r = modelStore.solve3D(false, false, true);
      if (!r || typeof r === 'string') throw new Error(String(r));
      publishUnfactored(r);
      patchDesignData({ timber: { wet: false, ...(humidity ? { humidity } : {}) } });
      runMaterialChecks();
      return materialCheckState.results.get(col)!;
    };
    const useTimber = (id: string) => { regulationsStore.requestChange('timber', id); regulationsStore.applyPending('designRegulation'); };
    const worst = (r: { rows: ReadonlyArray<{ ratio: number | null; titleKey?: string }> }) => r.rows.find((x) => x.titleKey === 'check.timber.compressionBending')!.ratio!;
    afterEach(() => { useTimber('cirsoc601-2016'); patchDesignData({ timber: undefined }); });

    it('a catalogued class is checked by NBR 7190-1, and wetter timber reads worse', () => {
      const dry = run({ gradeId: 'nbr7190-t3-c24' }, 'nbr7190-2022', 1), wet = run({ gradeId: 'nbr7190-t3-c24' }, 'nbr7190-2022', 4);
      expect(dry.code).toBe('nbr-7190');
      expect(dry.rows.every((x) => x.code === 'nbr-7190' && x.edition === '2022')).toBe(true);
      expect(worst(dry)).toBeGreaterThan(0);
      expect(worst(wet)).toBeGreaterThan(worst(dry));
      expect(memoriaInput((k) => k, 'en').scope.some((x) => x.code === 'nbr-7190')).toBe(true);
    });

    it.each([
      ['a grade of another standard', { gradeId: 'en338-c24' }, 'cirsoc601-2016'],
      ['a grade of another standard', { gradeId: 'en338-c24' }, 'nbr7190-2022'],
      ['the CIRSOC reference values', { timber: { fb: 10, ft: 6, fc: 8, fv: 1, e: 10000, kind: 'sawn' } }, 'nbr7190-2022'],
      ['the characteristic values of NBR', { gradeId: 'nbr7190-t2-d40' }, 'cirsoc601-2016'],
    ])('%s is not read as the values of the other code (%o, %s)', (_n, material, adapter) => {
      const r = run(material, adapter);
      expect(r.rows).toHaveLength(1);
      expect(r.rows[0]).toMatchObject({ status: 'unsupported', ratio: null, titleKey: 'check.timber.class' });
    });
  });

  it('a composite member that fails is counted at the foot of the steel sheets', () => {
    const { comp } = model(), failing = () => failingApart([]).find((f) => f.tab === 'composite')!.fail;
    runMaterialChecks();
    expect(materialCheckState.results.get(comp)!.status).not.toBe('fail');
    expect(failing()).toBe(0);
    modelStore.updateElement(comp, { composite: { ...(modelStore.elements.get(comp) as { composite?: object }).composite, fc: 0.01 } } as never);
    modelStore.updateMaterial(modelStore.elements.get(comp)!.materialId, { fy: 1 });
    resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
    runMaterialChecks();
    expect(materialCheckState.results.get(comp)!.status).toBe('fail');
    expect(failing()).toBe(1);
  });

  it('a composite column follows the steel code: NBR 8800 Annex M when the project binds it', () => {
    const useSteel = (id: string) => { regulationsStore.requestChange('steel', id); regulationsStore.applyPending('designRegulation'); };
    const before = regulationsStore.roles.steel.adapterId!;
    const { comp } = model();
    runMaterialChecks();
    expect(materialCheckState.results.get(comp)!.code).toBe('aisc-360');
    try {
      useSteel('nbr8800-2024');
      runMaterialChecks();
      const r = materialCheckState.results.get(comp)!;
      expect(r.code).toBe('nbr-8800');
      expect(r.rows.every((x) => x.code === 'nbr-8800' && x.edition === '2024')).toBe(true);
      expect(r.rows.find((x) => x.titleKey === 'check.composite.contribution')!.ratio).toBeGreaterThan(0);
      expect(memoriaInput((k) => k, 'en').scope.find((x) => x.feature === 'mat.scope.composite')).toMatchObject({ code: 'nbr-8800', limitation: 'mat.scope.compositeNbr.limit' });
    } finally { useSteel(before); }
  });

  it('checked a member a step it gives what checking them at once gives, and the results stay as they were until the last step', () => {
    model();
    runMaterialChecks();
    const whole = JSON.stringify([...materialCheckState.results]), before = materialCheckState.results;
    const steps = materialCheckSteps(1), seen: ChecksDone[] = [];
    for (let r = steps.next(); !r.done; r = steps.next()) { seen.push(r.value); expect(materialCheckState.results).toBe(before); }
    expect(seen).toEqual([{ done: 0, total: 3 }, { done: 1, total: 3 }, { done: 2, total: 3 }]);
    expect(materialCheckState.results).not.toBe(before);
    expect(JSON.stringify([...materialCheckState.results])).toBe(whole);
  });

  it('the cold-formed members of a shed checked a few a step read as they do checked together', async () => {
    modelStore.clear(); historyStore.clear();
    await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
    expect(solveForDesign()).toBe(true);
    expect(runMaterialChecks()).toEqual({ checked: 45 });
    const byId = () => JSON.stringify([...materialCheckState.results].sort((p, q) => p[0] - q[0]));
    const whole = byId();
    expect(whole).toContain('"family":"coldFormed"');
    const steps = materialCheckSteps(7), seen: number[] = [];
    for (let r = steps.next(); !r.done; r = steps.next()) seen.push(r.value.done);
    expect(seen).toEqual([0, 7, 14, 21, 28, 35, 42]);
    expect(byId()).toBe(whole);
  }, 120_000);

  it('reads the forces of the members of the other materials only, and of none where the model has no such member', () => {
    const { col, beam, comp } = model();
    const steel = [...modelStore.materials.values()].find((m) => m.name === 'F-36')!.id, tube = [...modelStore.sections.values()].find((x) => x.name === 'RHS 200x8')!.id;
    const strut = modelStore.addElement(modelStore.elements.get(col)!.nodeJ, modelStore.elements.get(comp)!.nodeI, 'frame');
    modelStore.updateElementMaterial(strut, steel); modelStore.updateElementSection(strut, tube);
    publishUnfactored(modelStore.solve3D(false, false, true) as never);
    const read = vi.spyOn(otherCodes, 'memberContexts');
    try {
      expect(runMaterialChecks()).toEqual({ checked: 3 });
      expect(read.mock.calls.map((c) => [...c[3]!])).toEqual([[col, beam, comp]]);
      read.mockClear();
      for (const id of [col, beam, comp]) modelStore.removeElement(id);
      publishUnfactored(modelStore.solve3D(false, false, true) as never);
      expect(runMaterialChecks()).toEqual({ checked: 0 });
      expect(read).not.toHaveBeenCalled();
    } finally { read.mockRestore(); }
  });
});
