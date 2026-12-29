import { deserializeProject, serializeProject } from '../../store/file';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import * as sheetModule from '../sheet';
import * as liveCalc from '../../engine/live-calc';
import { EngineCheckError } from '../../engine/engine-unavailable';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import { resultsStore } from '../../store/results.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { solveForDesign } from '../../store/design-resize';
import { steelSheets, type SheetProgress } from '../../store/steel-sheets.svelte';
import { steelVerificationSteps } from '../../store/steel-check';
import { computeStationDemands, amplifiedByCompression, runSteelVerification } from '../../engine/verification-service';
import { activeCombinations, activePerCombo3D } from '../../store/active-results';
import { steelLengths } from '../../engine/steel/flange-bracing';

/** Every progress the store shows while `run` runs, and whether a timer got a turn before it ended. */
async function watch(run: () => Promise<void>): Promise<{ seen: SheetProgress[]; answered: boolean }> {
  const seen: SheetProgress[] = [];
  let ended = false, answered = false;
  setTimeout(() => { if (!ended) answered = true; }, 0);
  const p = run().finally(() => { ended = true; });
  while (!ended) {
    const now = steelSheets.progress;
    if (now && JSON.stringify(now) !== JSON.stringify(seen.at(-1))) seen.push({ ...now });
    await new Promise((r) => setTimeout(r, 1));
  }
  await p;
  return { seen, answered };
}

async function shed() {
  uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); steelSheets.clear();
  await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
  expect(solveForDesign()).toBe(true);
}

describe('a long run on the steel sheet lets the page draw and shows how far it has got', { timeout: 120_000 }, () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { vi.restoreAllMocks(); uiStore.analysisMode = '3d'; });

  it('checking a few members at a time gives the same verifications as checking them at once', async () => {
    await shed();
    const md = { elements: modelStore.elements, nodes: modelStore.nodes, sections: modelStore.sections, materials: modelStore.materials, supports: modelStore.supports, designData: modelStore.designData };
    const perCombo = activePerCombo3D();
    const { demands, stations } = computeStationDemands(perCombo, activeCombinations(), md as never);
    const lengths = new Map([...steelLengths(modelStore.model as never)].map(([id, l]) => [id, { L: l.L, Lb: l.Lb, chain: l.chain, freeEnd: l.freeEnd, flanges: l.flanges }]));
    const whole = runSteelVerification(resultsStore.results3D!, md as never, demands, stations, lengths, amplifiedByCompression(perCombo.values()));
    const it = steelVerificationSteps();
    const done: number[] = [];
    let r = it.next();
    while (!r.done) { done.push(r.value.done); r = it.next(); }
    expect(Array.isArray(r.value)).toBe(true);
    expect(JSON.stringify(r.value)).toBe(JSON.stringify(whole));
    expect(done.length).toBeGreaterThan(50);
    expect(done).toEqual([...done].sort((a, b) => a - b));
  });

  it('Verify shows the members checked as it goes, the page answering between slices, and clears it at the end', async () => {
    await shed();
    const { seen, answered } = await watch(() => steelSheets.verify());
    expect(answered).toBe(true);
    expect(seen.every((p) => p.stage === 'checking' && p.round === null)).toBe(true);
    const total = seen.at(-1)!.total;
    expect(total).toBeGreaterThan(100);
    expect(seen.filter((p) => p.done > 0 && p.done < total).length).toBeGreaterThan(1);
    expect(seen.map((p) => p.done)).toEqual(seen.map((p) => p.done).sort((a, b) => a - b));
    expect(steelSheets.progress).toBeNull();
    expect(steelSheets.busy).toBe(false);
    expect(steelSheets.sheet!.pieces.length).toBeGreaterThan(10);
  });

  it('a cancelled check keeps the sheet that was on screen', async () => {
    await shed();
    await steelSheets.verify();
    const shown = steelSheets.sheet;
    expect(shown).not.toBeNull();
    const p = steelSheets.verify();
    while (!steelSheets.progress?.done) await new Promise((r) => setTimeout(r, 1));
    steelSheets.cancel();
    await p;
    expect(steelSheets.progress).toBeNull();
    expect(steelSheets.busy).toBe(false);
    expect(steelSheets.sheet).toBe(shown);
    expect(steelSheets.error).toBeNull();
    expect(steelSheets.declined).toBe(true);
    expect(solveForDesign()).toBe(true);
    expect(steelSheets.declined).toBe(false);
  });

  it('a check of another code that is cancelled leaves the sheet on screen out of date, not read as the new code', async () => {
    await shed();
    await steelSheets.verify();
    expect(steelSheets.outOfDate).toBe(false);
    const p = steelSheets.setCode('aisc360-22');
    while (!steelSheets.progress?.done) await new Promise((r) => setTimeout(r, 1));
    steelSheets.cancel();
    await p;
    expect(steelSheets.sheet?.code).toBe('cirsoc301-2018');
    expect(steelSheets.outOfDate).toBe(true);
    expect(steelSheets.proposals.size).toBe(0);
    await steelSheets.verify();
    expect(steelSheets.sheet?.code).toBe('aisc360-22');
    expect(steelSheets.outOfDate).toBe(false);
    await steelSheets.setCode('cirsoc301-2018');
  });

  it('a model edited while it checks stops the check: the sheet is not replaced by one of a model that is gone', async () => {
    await shed();
    await steelSheets.verify();
    const shown = steelSheets.sheet;
    const p = steelSheets.verify();
    while (!steelSheets.progress?.done) await new Promise((r) => setTimeout(r, 1));
    const id = [...modelStore.nodes.keys()].at(-1)!;
    const n = modelStore.nodes.get(id)!;
    modelStore.updateNode(id, n.x + 0.01, n.y, n.z);
    await p;
    expect(steelSheets.busy).toBe(false);
    expect(steelSheets.sheet === null || steelSheets.sheet === shown).toBe(true);
    expect(steelSheets.outOfDate || steelSheets.sheet === null).toBe(true);
  });

  it('correcting the failing members shows each stage with its round, and a run stopped after an edit says its changes stay as one undo step', async () => {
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
    await steelSheets.verify();
    const { seen } = await watch(() => steelSheets.correctFailing());
    const stages = seen.map((s) => `${s.stage}@${s.round}`).filter((s, i, a) => s !== a[i - 1]);
    expect(stages.slice(0, 4)).toEqual(['checking@0', 'searching@1', 'solving@1', 'checking@1']);
    expect(steelSheets.fix?.stopped).toBe('verified');

    const light = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
    modelStore.updateElementSection(ids[2]!, light);
    expect(solveForDesign()).toBe(true);
    historyStore.clear();
    await steelSheets.verify();
    const undo = historyStore.undoCount;
    const run = steelSheets.correctFailing();
    expect(steelSheets.sheet!.counts.fail).toBeGreaterThan(0);
    while (steelSheets.progress?.stage !== 'solving') await new Promise((r) => setTimeout(r, 0));
    steelSheets.cancel();
    await run;
    expect(steelSheets.error).toBe('steelSheet.error.stopped');
    expect(steelSheets.busy).toBe(false);
    expect(historyStore.undoCount).toBe(undo + 1);
    expect(modelStore.sections.get(modelStore.elements.get(ids[2]!)!.sectionId)!.name).not.toBe(p.name);
    historyStore.undo();
    expect(modelStore.sections.get(modelStore.elements.get(ids[2]!)!.sectionId)!.name).toBe(p.name);
  });
  it('another project opened while a correction runs stops it at the next stage, and nothing is written into the project opened', async () => {
    modelStore.clear();
    const empty = serializeProject();
    const emptySections = [...modelStore.sections.values()].map((x) => x.name).sort();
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
    await steelSheets.verify();
    const run = steelSheets.correctFailing();
    while (steelSheets.progress?.stage !== 'searching') await new Promise((r) => setTimeout(r, 0));
    expect(deserializeProject(empty)).toBe(true);
    await run;
    expect(steelSheets.busy).toBe(false);
    expect(modelStore.elements.size).toBe(0);
    expect([...modelStore.sections.values()].map((x) => x.name).sort()).toEqual(emptySections);
  });

  it('a check the engine refuses says so once and is not started again on its own', async () => {
    await shed();
    vi.spyOn(sheetModule, 'buildSheetSteps').mockImplementation(() => { throw new EngineCheckError('the steel check', 'boom'); });
    await steelSheets.verify();
    expect(steelSheets.error).toBe('steelSheet.error.engine');
    expect(steelSheets.declined).toBe(true);
    expect(steelSheets.busy).toBe(false);
  });

  it('a Recalculate cancelled during its solve is not checked once the solve lands', async () => {
    await shed();
    await steelSheets.verify();
    const shown = steelSheets.sheet;
    const p = steelSheets.recalculate();
    while (steelSheets.progress?.stage !== 'solving') await new Promise((r) => setTimeout(r, 0));
    steelSheets.cancel();
    await p;
    expect(steelSheets.declined).toBe(true);
    expect(steelSheets.sheet).toBe(shown);
  });

  it('a model edited while the solve runs stops the run before it reads a sheet', async () => {
    await shed();
    await steelSheets.verify();
    const shown = steelSheets.sheet;
    const solve = liveCalc.runGlobalSolve;
    vi.spyOn(liveCalc, 'runGlobalSolve').mockImplementation(async (...a: Parameters<typeof solve>) => {
      const out = await solve(...a);
      const id = [...modelStore.nodes.keys()].at(-1)!;
      const n = modelStore.nodes.get(id)!;
      modelStore.updateNode(id, n.x + 0.01, n.y, n.z);
      return out;
    });
    await steelSheets.recalculate();
    expect(steelSheets.busy).toBe(false);
    expect(steelSheets.sheet === null || steelSheets.sheet === shown).toBe(true);
  });

  it('a correction whose solve fails leaves the sheet out of date, not current', async () => {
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
    await steelSheets.verify();
    vi.spyOn(liveCalc, 'runGlobalSolve').mockResolvedValue({ ok: false } as never);
    await steelSheets.correctFailing();
    expect(steelSheets.error).toBe('steelSheet.error.solveFailed');
    expect(steelSheets.outOfDate || steelSheets.sheet === null).toBe(true);
  });

  it('a code chosen while another run is busy leaves the sheet marked as read to the other code', async () => {
    await shed();
    await steelSheets.verify();
    const p = steelSheets.verify();
    while (!steelSheets.progress?.done) await new Promise((r) => setTimeout(r, 1));
    await steelSheets.setCode('aisc360-22');
    await p;
    expect(steelSheets.sheet?.code).toBe('cirsoc301-2018');
    expect(steelSheets.codeChanged).toBe(true);
    expect(steelSheets.outOfDate).toBe(true);
    await steelSheets.verify();
    expect(steelSheets.codeChanged).toBe(false);
    await steelSheets.setCode('cirsoc301-2018');
  });
});

