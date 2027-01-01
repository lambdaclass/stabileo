import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FAMILY_STACKS } from '../../codes/families/stacks';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { t } from '../../i18n';
import { runReview } from '../../ai/flow/review-run';
import { checksContext } from '../../ai/review-risk';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { materialCheckState } from '../../store/material-check.svelte';
import { patchFire } from '../../store/fire';
import { proposeAllJoints, jointsReport } from '../../store/joint-typology';
import { regulationsStore } from '../../store/regulations.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { nbr7190Class, nbr7190Reference } from '../../engine/codes/brazil/nbr7190/classes';
import { otherSheetItems } from '../other-sheets-review';
import { isOtherSheetItem, isSheetItem, reviewFindings } from '../senior-review';

/** A timber post of `side` m under 30 kN, a steel beam and a steel post, with Brazil's codes, solved as the app does. */
async function portal(side: number, timber = true) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); steelSheets.clear();
  regulationsStore.requestStack(FAMILY_STACKS.brazil); regulationsStore.applyPending('loadRegulation');
  const wood = modelStore.addMaterial({ name: 'Eucalipto', e: 14500, nu: 0.3, rho: 7.5 } as never);
  const steel = modelStore.addMaterial({ name: 'F-36', e: 200000, nu: 0.3, rho: 78.5, fy: 355, fu: 500 } as never);
  const rect = modelStore.addSection({ name: 'T', a: side * side, iz: side ** 4 / 12, iy: side ** 4 / 12, j: side ** 4 / 7, b: side, h: side, shape: 'rect' } as never);
  const ibeam = modelStore.addSection({ name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, shape: 'I' } as never);
  const n = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!));
  const ids = ([[0, 1, wood, rect], [1, 2, steel, ibeam], [3, 2, steel, ibeam]] as const).map(([i, j, m, s]) => {
    const e = modelStore.addElement(n[i]!, n[j]!, 'frame');
    modelStore.updateElementMaterial(e, m); modelStore.updateElementSection(e, s);
    return e;
  });
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n[3]!, 'fixed3d');
  const dead = modelStore.loadCases[0]!.id;
  modelStore.addNodalLoad3D(n[1]!, 5, 0, -30, 0, 0, 0, dead);
  modelStore.addDistributedLoad3D(ids[1]!, 0, 0, -10, -10, undefined, undefined, dead);
  if (timber) modelStore.setMaterialDesign(wood, { timber: nbr7190Reference(nbr7190Class('nbr7190-t3-d40')!, 'sawn') });
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  return { post: ids[0]!, corner: n[2]! };
}

const review = async () => (await runReview({ signal: new AbortController().signal, still: () => true, tell: () => {} }))!;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { steelSheets.clear(); modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('the review reads the other design sheets', () => {
  it('a timber member that fails is a finding to fix, at the ratio of its sheet, on its member', async () => {
    const { post } = await portal(0.06);
    const r = await review();
    const ratio = materialCheckState.results.get(post)!.utilization!;
    expect(ratio).toBeGreaterThan(1);
    const fails = r.items.find((i) => i.key === 'sheet-timber-fail')!;
    expect(fails).toMatchObject({ status: 'fail', elementIds: [post] });
    expect(fails.title).toContain(t('mat.timber.title'));
    expect(fails.title).toContain(`(${Math.round(ratio * 100) / 100})`);
    expect(fails.detail).toMatch(/nbr/i);
    expect(reviewFindings(r).join('\n')).toContain(t('mat.timber.title'));
    expect(r.items.find((i) => i.key === 'sheet-timber-ok')).toBeUndefined();
  });

  it('one that passes is told with the notice that the sheets are in testing, and the model is told not to call it verified', async () => {
    await portal(0.3);
    const r = await review();
    expect(r.items.find((i) => i.key === 'sheet-timber-ok')).toMatchObject({ status: 'ok', detail: t('rcSheets.testingNotice') });
    expect(r.items.filter((i) => isOtherSheetItem(i) && i.status === 'fail')).toEqual([]);
    expect(checksContext(r.items)).toContain('a module in testing');
    expect(checksContext(r.items.filter((i) => !isSheetItem(i)))).not.toContain('a module in testing');
  });

  it('timber whose values are not the ones its code reads is left as not evaluated, never as passing', async () => {
    const { post } = await portal(0.3, false);
    const wood = modelStore.elements.get(post)!.materialId;
    modelStore.setMaterialDesign(wood, { timber: { fb: 40, ft: 24, fc: 40, fv: 6, e: 14500, kind: 'sawn' } });
    const r = await review();
    expect(r.items.find((i) => i.key === 'sheet-timber-unread')).toMatchObject({ status: 'pending', elementIds: [post] });
    expect(r.items.find((i) => i.key === 'sheet-timber-ok')).toBeUndefined();
    expect(checksContext(r.items)).toContain('PENDING');
  });

  it('fire and the steel joints enter once they are asked for, the joints still open among them', async () => {
    const { corner } = await portal(0.3);
    expect(otherSheetItems().filter((i) => /^sheet-(fire|joints)/.test(i.key))).toEqual([]);
    await steelSheets.verify();
    patchFire({ rMinutes: 60 });
    proposeAllJoints([corner]);
    const all = jointsReport(), designed = all.filter((j) => j.kind);
    expect(designed.length).toBeGreaterThan(0);
    const items = otherSheetItems();
    expect(items.some((i) => i.key.startsWith('sheet-fire-'))).toBe(true);
    const joints = items.filter((i) => i.key.startsWith('sheet-joints-'));
    expect(joints.length).toBeGreaterThan(0);
    const open = all.filter((j) => !j.kind || j.worst === null || j.unresolvedKey);
    if (open.length) expect(joints.find((i) => i.key === 'sheet-joints-unread')!.nodeIds).toEqual(expect.arrayContaining(open.map((j) => j.nodeId)));
  });

  it('says nothing of a model that is not solved', async () => {
    await portal(0.06);
    resultsStore.clear();
    expect(otherSheetItems()).toEqual([]);
  });
});
