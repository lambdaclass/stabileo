import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FAMILY_STACKS } from '../../../codes/families/stacks';
import { initSolver } from '../../../engine/wasm-solver';
import { t } from '../../../i18n';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { designData } from '../../../store/design-data';
import { fireChecks } from '../../../store/fire';
import { materialCheckState } from '../../../store/material-check.svelte';
import { otherSheetsWorkbook, sheetElements } from '../../../store/other-sheets.svelte';
import { regulationsStore } from '../../../store/regulations.svelte';
import { steelSheets } from '../../../store/steel-sheets.svelte';
import { parseAppCall } from '../../capabilities/app-tool';
import { commandDocs, runApp } from '..';

const host = { draft: false, apply: async () => ({ ok: true }), discard: () => {} };
const run = async (command: string, settings?: unknown) => (await runApp(parseAppCall({ steps: [settings ? { command, settings } : command] }, commandDocs()), host, () => true)).done[0]!;

/** A timber post, a steel beam and a hollow steel post, solved under a load at the corner. */
function portal() {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  regulationsStore.requestStack(FAMILY_STACKS.brazil); regulationsStore.applyPending('loadRegulation');
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const wood = modelStore.addMaterial({ name: 'Eucalipto', e: 14500, nu: 0.3, rho: 7.5 } as never);
  const steel = modelStore.addMaterial({ name: 'F-36', e: 200000, nu: 0.3, rho: 78.5, fy: 355, fu: 500 } as never);
  const rect = modelStore.addSection({ name: 'T 20x30', a: 0.06, iz: 2e-4, iy: 4.5e-4, j: 4.7e-4, b: 0.2, h: 0.3, shape: 'rect' } as never);
  const ibeam = modelStore.addSection({ name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, shape: 'I' } as never);
  const tube = modelStore.addSection({ name: 'RHS 200x8', a: 0.006144, iz: 3.78e-5, iy: 3.78e-5, j: 6e-5, b: 0.2, h: 0.2, t: 0.008, shape: 'RHS' } as never);
  const n = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!));
  const ids = ([[0, 1, wood, rect], [1, 2, steel, ibeam], [3, 2, steel, tube]] as const).map(([i, j, m, s]) => {
    const e = modelStore.addElement(n[i]!, n[j]!, 'frame');
    modelStore.updateElementMaterial(e, m); modelStore.updateElementSection(e, s);
    return e;
  });
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addNodalLoad3D(n[1]!, 5, 0, -30, 0, 0, 0);
  modelStore.addDistributedLoad3D(ids[1]!, 0, 0, -10, -10);
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  return { wood, post: ids[0]!, beam: ids[1]!, tube: ids[2]!, corner: n[2]! };
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('the assistant works the design sheets', () => {
  it('gives timber its class and reads its sheet, keeping the solve and never turning the Design stage on', async () => {
    const { wood, post } = portal();
    const on = uiStore.designInPro;
    expect(await run('set_timber', { material: wood, class: 'nbr7190-t3-d40', humidity: 2 })).toMatchObject({ ok: true, data: { code: expect.stringMatching(/^nbr/) } });
    historyStore.undo();
    expect((modelStore.materials.get(wood) as { timber?: unknown }).timber).toBeUndefined();
    expect(designData().timber?.humidity).toBeUndefined();
    historyStore.redo();
    expect((modelStore.materials.get(wood) as { timber?: unknown }).timber).toMatchObject({ class: 'nbr7190-t3-d40' });
    expect(designData().timber?.humidity).toBe(2);
    expect(resultsStore.results3D).not.toBeNull();
    const read = await run('check_sheet', { sheet: 'timber' });
    expect(read).toMatchObject({ ok: true, data: { sheet: 'timber', elements: 1 } });
    const ratio = materialCheckState.results.get(post)!.utilization!;
    expect(ratio).toBeGreaterThan(0);
    expect((read.data!.worst as Array<{ ratio: number }>)[0]!.ratio).toBeCloseTo(ratio, 6);
    expect(otherSheetsWorkbook().map((s) => s.name)).toContain(t('mat.timber.title'));
    expect(uiStore.designInPro).toBe(on);
  });

  it('gives a beam the bars over its supports, and refuses a joint half described', async () => {
    const { beam } = portal();
    const joint = { kind: 'endPlate', ha: 0.2, betaVm: 0.85, loading: 'uniform' }, hogging = { as: 8e-4, d: 0.0125, y: 0.09, studs: 10, joint };
    const spec = { fc: 25, bEff: 1.2, tc: 0.1, studs: { count: 10, d: 0.019, fu: 415 }, hogging };
    expect(await run('set_composite', { where: { ids: [beam] }, as: 'beam', with: spec })).toMatchObject({ ok: true });
    expect((modelStore.elements.get(beam) as { composite?: unknown }).composite).toEqual({ kind: 'beam', ...spec });
    await run('check_sheet', { sheet: 'composite' });
    expect(sheetElements('composite')[0]!.rows.map((r) => r.titleKey)).toEqual(expect.arrayContaining(['check.composite.hoggingStuds', 'check.composite.jointMoment']));
    expect(await run('set_composite', { where: { ids: [beam] }, as: 'beam', with: { ...spec, hogging: { ...hogging, joint: { kind: 'endPlate' } } } })).toMatchObject({ ok: false });
  });

  it('checks fatigue: asks what a detail needs, then reads it', async () => {
    const { beam } = portal();
    expect(await run('check_fatigue', { detail: '3.1' })).toMatchObject({ ok: false });
    expect(await run('check_fatigue', { where: { ids: [beam] }, detail: '2.3' })).toMatchObject({ ok: false });
    expect(await run('check_fatigue', { cases: [999] })).toMatchObject({ ok: false });
    const read = await run('check_fatigue', { where: { ids: [beam] }, detail: '3.1', cycles: 1e6 });
    expect(read).toMatchObject({ ok: true, data: { cycles: 1e6, pieces: 1, missing: 1 } });
    expect((read.data!.worst as object[])[0]).toMatchObject({ members: [beam], detail: '3.1', missing: 'cases' });
    expect(read.data!.testing).toBeTruthy();
    historyStore.undo();
    expect((await run('check_fatigue', {})).data).toMatchObject({ pieces: 0 });
    expect(resultsStore.results3D).not.toBeNull();
  });

  it('makes a tube composite, and one undo takes it back with the solve kept', async () => {
    const { tube, wood } = portal();
    expect(await run('set_composite', { where: { ids: [tube] }, as: 'filled', with: { fc: 30 } })).toMatchObject({ ok: true, data: { members: 1 } });
    expect((await run('check_sheet', { sheet: 'composite' })).data).toMatchObject({ elements: 1 });
    expect(sheetElements('composite')[0]!.rows[0]!.code).toMatch(/^nbr/);
    historyStore.undo();
    expect((modelStore.elements.get(tube) as { composite?: unknown }).composite).toBeUndefined();
    expect(resultsStore.results3D).not.toBeNull();
    expect(await run('set_composite', { where: { material: 'Eucalipto' }, as: 'filled', with: { fc: 30 } })).toMatchObject({ ok: false });
    expect(modelStore.materials.has(wood)).toBe(true);
  });

  it('stores the values given under NBR 7190 as characteristic ones', async () => {
    const { wood } = portal();
    expect(await run('set_timber', { material: wood, values: { fb: 30, ft: 18, fc: 23, fv: 4, e: 14500 }, kind: 'glulam' })).toMatchObject({ ok: true });
    expect((modelStore.materials.get(wood) as { timber?: unknown }).timber).toMatchObject({ fb: 30, kind: 'glulam', basis: 'characteristic' });
  });

  it('counts a member its sheet does not cover among the ones not verified', async () => {
    const { wood } = portal();
    modelStore.setMaterialDesign(wood, { timber: { kind: 'sawn', fb: 10, ft: 6, fc: 8, fv: 1, e: 10000 } } as never);
    const read = await run('check_sheet', { sheet: 'timber' });
    expect(read.data).toMatchObject({ elements: 1, verify: 0, fail: 0, notVerified: 1 });
    expect((read.data!.worst as Array<{ missing?: string }>)[0]!.missing).toBeTruthy();
  });

  it('says what an entry takes when it is wrong, and refuses members that are not there', async () => {
    const { beam } = portal();
    const wrong = await run('set_element', { kind: 'openings', entry: { elementId: beam } }).catch((e: Error) => ({ ok: false, error: e.message }));
    expect(wrong).toMatchObject({ ok: false, error: expect.stringContaining('needs') });
    expect(await run('set_element', { kind: 'openings', entry: { elementId: 999, x: 1, lo: 0.3, ho: 0.1 } })).toMatchObject({ ok: false });
    expect(designData().specialElements?.openings ?? []).toEqual([]);
    const made = await run('set_element', { kind: 'corbels', entry: { name: 'M1', bw: 0.3, h: 0.5, d: 0.45, av: 0.2, vu: 150 } });
    expect(made).toMatchObject({ ok: true, data: { id: 'ai-corbels-1' } });
    expect((await run('check_sheet', { sheet: 'elements' })).data).toMatchObject({ elements: 1 });
    expect(await run('set_element', { kind: 'corbels', id: 'ai-corbels-1', remove: true })).toMatchObject({ ok: true });
    expect(designData().specialElements!.corbels).toEqual([]);
    const corbel = { kind: 'corbels', entry: { name: 'M', bw: 0.3, h: 0.5, d: 0.45, av: 0.2, vu: 150 } };
    await run('set_element', corbel); await run('set_element', corbel);
    await run('set_element', { kind: 'corbels', id: 'ai-corbels-1', remove: true });
    await run('set_element', corbel);
    expect(designData().specialElements!.corbels!.map((c) => c.id)).toEqual(['ai-corbels-2', 'ai-corbels-3']);
  });

  it('asks for the solve before reading a sheet', async () => {
    portal();
    resultsStore.clear();
    expect(await run('check_sheet', { sheet: 'timber' })).toMatchObject({ ok: false, error: t('ai.app.needsResults') });
    expect(await run('design_joints')).toMatchObject({ ok: false, error: t('ai.app.needsResults') });
  });

  it('designs steel for fire at the ratio of the steel sheet in force, whatever its code', async () => {
    const { beam } = portal();
    await steelSheets.verify();
    expect(steelSheets.code).toBe('nbr8800-2024');
    expect(await run('set_fire', { rMinutes: 60, exposure: 3, method: 'contour' })).toMatchObject({ ok: true });
    const steel = fireChecks().filter((c) => c.family === 'steel');
    expect(steel.map((c) => c.elementId)).toContain(beam);
    expect((await run('check_sheet', { sheet: 'fire' })).data!.elements).toBeGreaterThan(0);
    const eta = (c: { data: Array<[string, string]> }) => c.data.find(([k]) => k === 'ηfi')![1], mu = (c: { data: Array<[string, string]> }) => c.data.find(([k]) => k === 'μ0')![1];
    modelStore.updateSection(modelStore.elements.get(beam)!.sectionId, { iy: 1e-9 } as never);
    expect(steelSheets.outOfDate).toBe(true);
    for (const c of fireChecks().filter((x) => x.family === 'steel')) expect(mu(c as never)).toBe(eta(c as never));
  });

  it('marks the soft storeys the concrete sheets amplify', async () => {
    portal();
    expect(await run('set_soft_storeys', { levels: [3], factor: 1.7 })).toMatchObject({ ok: true });
    expect(designData().seismic).toMatchObject({ softStoreys: { levels: [3], shear: { column: 1.7, beam: 1.7, wall: 1.7 } } });
  });
});
