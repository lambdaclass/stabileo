import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { solveForDesign } from '../../store/design-resize';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { correctSteelRun, correctionSaid, verifySteelRun } from '../steel-run';

const until = async (ok: () => boolean) => { while (!ok()) await new Promise((r) => setTimeout(r, 0)); };
const always = () => true;

async function shed() {
  uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); steelSheets.clear();
  await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
  expect(solveForDesign()).toBe(true);
}

/** A portal whose beam is an IPE far too light: the correction has rounds to go through. */
function portal(): number[] {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear(); steelSheets.clear();
  const p = PROFILE_FAMILIES.IPE[0]!;
  const sid = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mid = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
  const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(0, 0, 4), modelStore.addNode(6, 0, 4), modelStore.addNode(6, 0, 0)];
  const ids = [modelStore.addElement(n[0]!, n[1]!, 'frame'), modelStore.addElement(n[3]!, n[2]!, 'frame'), modelStore.addElement(n[1]!, n[2]!, 'frame')];
  for (const id of ids) { modelStore.updateElementSection(id, sid); modelStore.updateElementMaterial(id, mid); }
  modelStore.addSupport(n[0]!, 'fixed3d');
  modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addDistributedLoad3D(ids[2]!, 0, 0, -20, -20, modelStore.model.loadCases[0]!.id);
  expect(solveForDesign()).toBe(true);
  historyStore.clear();
  return ids;
}

describe('the AI panel takes from the steel sheet only what the run it started read', { timeout: 60_000 }, () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('a check cancelled as it starts or while it reads is no result, not the sheet a former run left on screen', async () => {
    await shed();
    await steelSheets.verify();
    const former = steelSheets.sheet;
    expect(former).not.toBeNull();
    for (const when of [() => steelSheets.progress !== null, () => !!steelSheets.progress?.done]) {
      const p = verifySteelRun(steelSheets, always);
      await until(when);
      steelSheets.cancel();
      expect(await p).toEqual({ kind: 'cancelled' });
      expect(steelSheets.sheet).toBe(former);
    }
  });

  it('a check finished is read; one whose card or chat is gone is no one\'s; one asked while the sheet is busy does not start', async () => {
    await shed();
    const read = await verifySteelRun(steelSheets, always);
    expect(read.kind).toBe('done');
    if (read.kind === 'done') expect(read.value).toBe(steelSheets.sheet);
    expect(await verifySteelRun(steelSheets, () => false)).toEqual({ kind: 'stale' });
    const busy = steelSheets.verify();
    expect(await verifySteelRun(steelSheets, always)).toEqual({ kind: 'busy' });
    await busy;
  });

  it('a check on a model edited under it, or with no solve, is no result: it says why', async () => {
    await shed();
    await steelSheets.verify();
    const p = verifySteelRun(steelSheets, always);
    await until(() => !!steelSheets.progress?.done);
    const id = [...modelStore.nodes.keys()].at(-1)!;
    const n = modelStore.nodes.get(id)!;
    modelStore.updateNode(id, n.x + 0.01, n.y, n.z);
    expect((await p).kind).not.toBe('done');
    modelStore.clear(); steelSheets.clear();
    await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
    expect(await verifySteelRun(steelSheets, always)).toEqual({ kind: 'failed', error: 'steelSheet.error.needSolve' });
  });

  it('a correction stopped between rounds or in its solve is no result, not the correction a former run made, and its changes are one undo step', async () => {
    const ids = portal();
    await steelSheets.verify();
    const done = await correctSteelRun(steelSheets, always);
    expect(done.kind).toBe('done');
    const former = steelSheets.fix;
    for (const stage of ['searching', 'solving'] as const) {
      const light = PROFILE_FAMILIES.IPE[0]!;
      const sid = modelStore.addSection({ name: light.name, profileFamily: light.family, ...profileToSectionFull(light) } as never);
      modelStore.updateElementSection(ids[2]!, sid);
      expect(solveForDesign()).toBe(true);
      historyStore.clear();
      await steelSheets.verify();
      const undo = historyStore.undoCount;
      const p = correctSteelRun(steelSheets, always);
      await until(() => steelSheets.progress?.stage === stage);
      steelSheets.cancel();
      expect(await p).toEqual({ kind: 'cancelled' });
      expect(steelSheets.fix).toBe(former);
      expect(historyStore.undoCount).toBeLessThanOrEqual(undo + 1);
    }
  });

  it('a correction that runs to the end is read as this run\'s own', async () => {
    portal();
    await steelSheets.verify();
    const before = steelSheets.fix;
    const r = await correctSteelRun(steelSheets, always);
    expect(r.kind).toBe('done');
    if (r.kind === 'done') { expect(r.value).not.toBe(before); expect(r.value.stopped).toBe('verified'); }
  });
});

describe('how a correction is told', () => {
  it('members held back are neither all verified nor none to check', () => {
    expect(correctionSaid('verified', 0)).toEqual({ key: 'ai.steel.fix.verified', tone: 'success' });
    expect(correctionSaid('nothingChecked', 0)).toEqual({ key: 'ai.steel.fix.nothingChecked', tone: 'warning' });
    for (const stopped of ['verified', 'nothingChecked'] as const) expect(correctionSaid(stopped, 33)).toEqual({ key: 'ai.steel.fix.verifiedPending', tone: 'warning' });
    expect(correctionSaid('noCandidate', 33).key).toBe('ai.steel.fix.noCandidate');
  });
});
