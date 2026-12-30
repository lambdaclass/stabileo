import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../store/index';
import { t } from '../../../i18n';
import { historyStore, uiStore } from '../../../store';
import { initSolver } from '../../../engine/wasm-solver';
import { modelStore } from '../../../store/model.svelte';
import { resultsStore } from '../../../store/results.svelte';
import { designFingerprint } from '../../../store/design-fingerprint';
import { solveForDesign } from '../../../store/design-resize';
import { designData, patchDesignData, patchOwnDesignData, storedDesignData } from '../../../store/design-data';
import { adoptAll, setAdopted, setSheetCode } from '../../../store/rc-sheets.svelte';
import { changeSheetCode, clearSheets, sheetsRun } from '../../../store/rc-sheets-view.svelte';
import { steelSheets } from '../../../store/steel-sheets.svelte';
import { runGlobalSolve } from '../../../engine/live-calc';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../../data/steel-profiles';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../../pro/ai-building/spec';
import type { SeniorReview } from '../../../review/senior-review';
import { AiChatSession } from '../../chat-session.svelte';
import type { Asked } from '../asked';
import { nextSteps } from '../next-step';
import { changedSince, reviewedAfterLoad, reviewKey } from '../reviewed';
import { reviewFlow } from '../review-flow';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { clearSheets(); steelSheets.clear(); modelStore.clear(); historyStore.clear(); uiStore.analysisMode = '2d'; });

function portal(profile = 0): number[] {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  steelSheets.clear();
  const p = PROFILE_FAMILIES.IPE.at(profile)!;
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

/** A beam on two supports, far heavier than its load asks for. */
function beam() {
  portal(-1);
  const top = [...modelStore.nodes.values()].filter((n) => n.z === 4).map((n) => n.id);
  for (const s of [...modelStore.supports.keys()]) modelStore.removeSupport(s);
  for (const e of [...modelStore.elements.values()]) if (e.nodeI !== top[0] || e.nodeJ !== top[1]) modelStore.removeElement(e.id);
  for (const n of [...modelStore.nodes.keys()]) if (!top.includes(n)) modelStore.removeNode(n);
  for (const n of top) modelStore.addSupport(n, 'fixed3d');
  expect(modelStore.elements.size).toBe(1);
  expect(solveForDesign()).toBe(true);
  historyStore.clear();
}

async function building(column: number, liveLoad = 2) {
  modelStore.clear();
  const columns = [0, 1, 2].flatMap((i) => [[i, 0], [i, 1]]);
  const beams = [...[0, 1].map((j) => ({ from: [0, j], to: [2, j] })), ...[0, 1, 2].map((i) => ({ from: [i, 0], to: [i, 1] }))];
  draftBuilding(parseBuildingSpec({
    axes_x: [0, 5, 10], axes_y: [0, 5],
    levels: [{ name: 'PB', elevation: 0 }, ...[3, 6].map((elevation, k) => ({ name: `P${k + 1}`, elevation, columns, beams, slabs: [[0, 0], [1, 0]] }))],
    column_section: { b: column, h: column }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.14, dead_load: 1, live_load: liveLoad,
  }));
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
}

function panel() {
  const chat = new AiChatSession(async () => {}, 'tab', () => ({ epoch: modelStore.loadEpoch, version: modelStore.modelVersion }));
  const sent: Asked[] = [];
  const flow = reviewFlow(chat, {
    aiEnabled: true,
    get hasModel() { return modelStore.elements.size > 0; },
    get hasResults() { return resultsStore.results3D !== null; },
    get modelBusy() { return chat.comparing || chat.sizing || chat.reviewing || chat.applying; },
    scroll: () => {}, send: (a) => { sent.push(a); },
  });
  const steps = () => nextSteps({ hasModel: modelStore.elements.size > 0, busy: chat.busy || chat.staleAsk, solverIssues: 0, applied: chat.toReview, review: flow.facts() }).map((s) => s.id);
  const asked = () => chat.messages.filter((m) => m.scope?.repair).at(-1)?.scope;
  return { chat, flow, sent, steps, asked };
}
const lastReview = (chat: AiChatSession) => chat.messages.filter((m) => m.review).at(-1)!.review as SeniorReview;
const move = (node: number) => { const n = modelStore.nodes.get(node)!; modelStore.updateNode(node, n.x + 0.4, n.y, n.z ?? 0); };

describe('review, then correct what it found', { timeout: 60_000 }, () => {
  it('reads the model without touching it, and offers what the review leaves to do', async () => {
    portal();
    const { chat, flow, sent, steps } = panel();
    expect(steps()).toEqual(['review']);
    const print = designFingerprint();
    await flow.review();
    expect(designFingerprint()).toBe(print);
    expect(chat.messages.map((m) => m.role)).toEqual(['user', 'ai']);
    expect(chat.reviewed).toMatchObject({ id: chat.messages[1]!.reviewId, print });
    expect([chat.reviewing, chat.runNow, chat.toReview]).toEqual([false, null, false]);
    expect(flow.facts()).toMatchObject({ steelFails: true, stale: false, partial: false });
    expect(steps()).toContain('fix');
    expect(steps()).not.toContain('review');
    expect(sent).toEqual([]);
  });

  it('calculates first when there are no results, and takes back the review of a model that does not solve', async () => {
    portal(6);
    resultsStore.clear();
    const { chat, flow } = panel();
    expect(await flow.review()).not.toBeNull();
    expect(resultsStore.results3D).not.toBeNull();
    for (const s of [...modelStore.supports.keys()]) modelStore.removeSupport(s);
    resultsStore.clear();
    expect(await flow.review()).toBeNull();
    expect(chat.messages.at(-1)).toMatchObject({ role: 'system', tone: 'error' });
    expect(chat.messages.some((m) => m.review === 'running')).toBe(false);
    expect(chat.busy).toBe(false);
  });

  it('says it when the review breaks off, and leaves nothing running', async () => {
    portal();
    const { chat, flow, steps } = panel();
    chat.onScreen = async () => { throw new Error('the sheet broke'); };
    expect(await flow.review()).toBeNull();
    expect(chat.messages.at(-1)).toMatchObject({ role: 'system', tone: 'error', detail: 'the sheet broke' });
    expect(chat.messages.some((m) => m.review === 'running')).toBe(false);
    expect(chat.busy).toBe(false);
    expect(steps()).toEqual(['review']);
  });

  it('sends the findings of the review on the model as it is when nothing changed', async () => {
    await building(0.2, 14);
    const { chat, flow, sent, asked } = panel();
    await flow.review();
    flow.fix();
    expect(chat.staleAsk).toBe(false);
    expect(sent).toEqual([]);
    expect(asked()).toMatchObject({ chosen: null, repair: { onReviewed: false }, spec: { recommended: 'adapt' } });
    await flow.repair('modify');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ repair: true, intent: 'modify' });
    expect(sent[0]!.on).toBeUndefined();
    expect(sent[0]!.prompt!.split('\n- ')).toHaveLength(flow.facts()!.toFix + 1);
    expect(sent[0]!.prompt).toMatch(/\[members \d+/);
    expect(sent[0]!.prompt).toContain(chat.reviewed!.digest);
  });

  it('asks which model to start from once it was edited; both ways work and neither touches the canvas', async () => {
    await building(0.2);
    const { chat, flow, sent, asked } = panel();
    await flow.review();
    const reviewed = chat.reviewed!, was = designFingerprint();
    move([...modelStore.nodes.keys()][0]!);
    const edited = designFingerprint();
    expect(edited).not.toBe(was);

    flow.fix();
    expect(chat.staleAsk).toBe(true);
    expect(sent).toEqual([]);
    flow.fixReviewed();
    expect(chat.staleAsk).toBe(false);
    expect(asked()!.repair).toEqual({ onReviewed: true });
    await flow.repair('modify', true);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.on).toBe(reviewed);
    expect(designFingerprint()).toBe(edited);

    flow.fix();
    expect(chat.staleAsk).toBe(true);
    await flow.review();
    expect(chat.staleAsk).toBe(false);
    expect(chat.reviewed!.id).not.toBe(reviewed.id);
    expect(chat.reviewed!.print).toBe(edited);
    flow.fix();
    expect(chat.staleAsk).toBe(false);
    await flow.repair('modify');
    expect(sent.at(-1)!.on).toBeUndefined();
  });

  it('the model kept with a review is the one reviewed, whatever is edited after', async () => {
    const ids = portal();
    const { chat, flow } = panel();
    await flow.review();
    const kept = JSON.stringify(chat.reviewed!.snapshot), print = chat.reviewed!.print;
    move(modelStore.elements.get(ids[0]!)!.nodeI);
    modelStore.removeElement(ids[2]!);
    expect(JSON.stringify(chat.reviewed!.snapshot)).toBe(kept);
    modelStore.restore(chat.reviewed!.snapshot as never);
    expect(designFingerprint()).toBe(print);
  });

  it('an edit undone is no change: it is not asked about', async () => {
    await building(0.2);
    const { chat, flow, asked } = panel();
    await flow.review();
    historyStore.pushState();
    move([...modelStore.nodes.keys()][0]!);
    historyStore.undo();
    flow.fix();
    expect(chat.staleAsk).toBe(false);
    expect(asked()).toMatchObject({ chosen: null });
  });

  it('a correction given up, or applied and undone, leaves the review and what it offers as they were', async () => {
    portal();
    const { chat, flow, steps } = panel();
    await flow.review();
    const offered = steps(), was = chat.reviewed!, said = chat.messages.find((m) => m.reviewId === was.id)!;
    expect(offered).toContain('fix');
    const other = modelStore.snapshot();
    other.nodes = other.nodes.map(([id, n]) => [id, { ...n, x: n.x + 1 }]) as typeof other.nodes;
    const draw = () => { historyStore.pushState(); modelStore.restore(other); chat.pendingDraft = other as never; reviewedAfterLoad(chat); };

    draw();
    expect(steps()).toEqual([]);
    historyStore.undo();
    chat.pendingDraft = null;
    reviewedAfterLoad(chat);
    expect(steps()).toEqual(offered);
    expect(flow.facts()!.stale).toBe(false);
    expect(said.reviewedOn).toBe(chat.reviewed!.on);

    draw();
    chat.pendingDraft = null;
    chat.toReview = true;
    reviewedAfterLoad(chat);
    expect(steps()).toEqual(['review']);
    historyStore.undo();
    reviewedAfterLoad(chat);
    expect(steps()).toEqual(offered);
    expect(chat.reviewed!.snapshot).toBe(was.snapshot);
  });

  it('an edit made after the review and brought back by an undo is still an edit made after it', async () => {
    await building(0.2);
    const { chat, flow, steps } = panel();
    await flow.review();
    move([...modelStore.nodes.keys()][0]!);
    historyStore.pushState();
    move([...modelStore.nodes.keys()][1]!);
    historyStore.undo();
    reviewedAfterLoad(chat);
    expect(flow.facts()!.stale).toBe(true);
    expect(steps()).toContain('review-again');
    flow.fix();
    expect(chat.staleAsk).toBe(true);
  });

  it('is out of date under another code, cover or bars set by hand, and holds again once they are back; what the checks do not read leaves it', async () => {
    await building(0.35);
    const { chat, flow, steps } = panel();
    await flow.review();
    const said = chat.messages.find((m) => m.reviewId === chat.reviewed!.id)!, was = storedDesignData(), codes = modelStore.model.regulations;
    const current = () => [said.reviewedOn === reviewKey(chat), !flow.facts()!.stale, !changedSince(chat, chat.reviewed!), !steps().includes('review-again')];
    const holds = [true, true, true, true], outdated = [false, false, false, false];
    expect(current()).toEqual(holds);

    const column = sheetsRun.rows!.column[0]!;
    const changes: Array<[string, () => unknown, boolean[]]> = [
      ['the code of the sheets', () => setSheetCode('aci318-19'), outdated],
      ['a cover', () => patchDesignData({ covers: { ...designData().covers, column: 0.05 } }), outdated],
      ['the steel code', () => steelSheets.setCode('aisc360-22'), outdated],
      ['bars set by hand', () => setAdopted(column.key, column.adopted), outdated],
      ['the proposed bars adopted', () => adoptAll(sheetsRun.rows!.column), holds],
      ['the budget', () => patchOwnDesignData({ budget: { bases: [], activeBaseId: 'x' } }), holds],
    ];
    for (const [what, change, expected] of changes) {
      change();
      expect(current(), what).toEqual(expected);
      modelStore.setDesignData(was);
      modelStore.model.regulations = codes;
      expect(current(), `${what}, back`).toEqual(holds);
    }
    await changeSheetCode('aci318-19');
    expect(current()).toEqual(outdated);
    await changeSheetCode('cirsoc201-2025');
    expect(current(), 'its own code chosen again').toEqual(holds);
  });

  it.each<[string, () => unknown]>([
    ['the code of the sheets', () => setSheetCode('aci318-19')],
    ['a cover', () => patchDesignData({ covers: { ...designData().covers, column: 0.05 } })],
    ['a node', () => move([...modelStore.nodes.keys()][0]!)],
  ])('is of the model it started on when it is changed while it runs: %s', async (_, change) => {
    await building(0.35);
    const { chat, flow, steps } = panel(), was = designFingerprint(), read = [...modelStore.nodes.values()].map((n) => n.x);
    const running = flow.review();
    await new Promise((r) => setTimeout(r));
    expect(chat.reviewing).toBe(true);
    change();
    await running;
    const said = chat.messages.find((m) => m.reviewId === chat.reviewed!.id)!;
    expect(said.reviewedOn).not.toBe(reviewKey(chat));
    expect(flow.facts()!.stale).toBe(true);
    expect(changedSince(chat, chat.reviewed!)).toBe(true);
    expect(steps()).toContain('review-again');
    expect(chat.reviewed!.print).toBe(was);
    expect((chat.reviewed!.snapshot.nodes as Array<[number, { x: number }]>).map(([, n]) => n.x)).toEqual(read);
    expect(chat.reviewed!.digest).toMatch(/reaction/i);
  });

  it('is of no state of the model when it is changed while it runs and put back before it ends', async () => {
    await building(0.35);
    const { chat, flow, steps } = panel(), was = designData().covers;
    const running = flow.review();
    await new Promise((r) => setTimeout(r));
    patchDesignData({ covers: { ...was, column: 0.05 } });
    await vi.waitFor(() => expect(chat.runNow?.stage).not.toBe('checks'), { timeout: 20_000, interval: 1 });
    expect(chat.reviewing).toBe(true);
    patchDesignData({ covers: was });
    await running;
    const said = chat.messages.find((m) => m.reviewId === chat.reviewed!.id)!;
    expect(said.reviewedOn).not.toBe(reviewKey(chat));
    expect(flow.facts()!.stale).toBe(true);
    expect(changedSince(chat, chat.reviewed!)).toBe(true);
    expect(steps()).toContain('review-again');
  });

  it('forgets the review when another project is loaded, and finds it again if it comes back', async () => {
    portal();
    const { chat, flow, steps } = panel();
    await flow.review();
    const mine = modelStore.snapshot(), offered = steps();
    await building(0.3);
    modelStore.restore(modelStore.snapshot());
    reviewedAfterLoad(chat);
    expect(flow.facts()).toBeNull();
    expect(steps()).toEqual(['review']);
    modelStore.restore(mine);
    reviewedAfterLoad(chat);
    expect(steps()).toEqual(offered);
  });

  it('starts nothing while something else runs or a draft waits', async () => {
    portal();
    const { chat, flow, sent } = panel();
    await flow.review();
    const n = chat.messages.length;
    chat.pendingDraft = {};
    expect(await flow.review()).toBeNull();
    flow.fix();
    await flow.repair('adapt');
    await flow.steel('fix');
    expect(chat.messages).toHaveLength(n);
    expect(sent).toEqual([]);
  });
});

describe('the profiles, by the steel sheet', { timeout: 60_000 }, () => {
  it('corrects the ones that fail, reviews the model again by itself, and undoes as one step', async () => {
    portal();
    const { chat, flow, steps } = panel();
    await flow.review();
    const print = designFingerprint(), kg = lastReview(chat).steelKg!, undo = historyStore.undoCount;
    await flow.steel('fix');
    expect(designFingerprint()).not.toBe(print);
    expect(historyStore.undoCount).toBe(undo + 1);
    const after = lastReview(chat);
    expect(chat.messages.filter((m) => m.review)).toHaveLength(2);
    expect(after.steelKg!).toBeGreaterThan(kg);
    expect(flow.facts()).toMatchObject({ steelFails: false, stale: false });
    expect(steps()).not.toContain('fix-solver');
    expect(chat.messages.find((m) => m.role === 'system')!.detail).toMatch(/\d/);
    historyStore.undo();
    expect(designFingerprint()).toBe(print);
  });

  it('makes lighter the ones far under capacity, still verifying', async () => {
    beam();
    const { chat, flow, steps } = panel();
    await flow.review();
    expect(flow.facts()).toMatchObject({ steelFails: false, light: { steel: true } });
    expect(steps()).toContain('lighten');
    const kg = lastReview(chat).steelKg!;
    await flow.steel('lighten');
    const after = lastReview(chat);
    expect(after.steelKg!).toBeLessThan(kg);
    expect(flow.facts()!.steelFails).toBe(false);
  });

  it('cut on its way, it leaves the profiles as they were and the panel free', async () => {
    portal();
    const { chat, flow } = panel();
    await flow.review();
    const print = designFingerprint();
    const run = flow.steel('fix');
    flow.cancel();
    await run;
    expect(chat.busy).toBe(false);
    expect(chat.runNow).toBeNull();
    if (historyStore.undoCount) historyStore.undo();
    expect(designFingerprint()).toBe(print);
  });
});

describe('concrete far under its capacity', { timeout: 60_000 }, () => {
  it('looks for the sizes that still verify and has the AI give them', async () => {
    await building(0.6);
    const { chat, flow, sent } = panel();
    await flow.review();
    expect(flow.facts()!.light.concrete).toBe(true);
    const print = designFingerprint();
    await flow.shrink();
    expect(chat.busy).toBe(false);
    expect(designFingerprint()).toBe(print);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ smaller: true, intent: 'modify' });
    expect(sent[0]!.checks!.every((c) => /\d+/.test(c) && /\[(members|shells) /.test(c))).toBe(true);
  });
});

describe('correcting all of it', { timeout: 60_000 }, () => {
  /** The AI's answer landing on the model, as the panel applies it. */
  const applied = (chat: AiChatSession, change: () => void) => { change(); expect(solveForDesign()).toBe(true); chat.toReview = true; };
  const lateral = () => {
    const id = modelStore.addLoadCase('Wind', 'W');
    modelStore.addNodalLoad3D([...modelStore.nodes.values()].find((n) => n.z === 4)!.id, 5, 0, 0, 0, 0, 0, id);
  };
  const open = (chat: AiChatSession) => lastReview(chat).items.filter((i) => i.status === 'fail' || i.status === 'warn');

  it('has the AI change what is not a profile, sizes the profiles for the model it left, reviews, and says all is fixed', async () => {
    portal();
    const { chat, flow, sent, steps } = panel();
    await flow.review();
    expect(open(chat).some((i) => i.key.startsWith('steel-'))).toBe(true);
    await flow.repair('adapt');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.prompt!.split('The solved model in numbers')[0]).not.toMatch(/IPE/);
    applied(chat, lateral);
    await flow.carryOn();
    expect(sent).toHaveLength(1);
    expect(open(chat)).toEqual([]);
    expect(flow.facts()).toMatchObject({ toFix: 0, steelFails: false, stale: false });
    expect(chat.messages.at(-1)).toMatchObject({ role: 'system', tone: 'success' });
    expect(chat.repair).toBeNull();
    expect(steps()).not.toContain('fix');
  });

  it('spends no AI when only profiles fail', async () => {
    portal();
    lateral();
    expect(solveForDesign()).toBe(true);
    const { chat, flow, sent, asked } = panel();
    await flow.review();
    flow.fix();
    expect(asked()!.spec.recommended).toBe('modify');
    await flow.repair('modify');
    expect(sent).toEqual([]);
    expect(open(chat)).toEqual([]);
    expect(chat.messages.at(-1)).toMatchObject({ tone: 'success' });
  });

  it('an AI that changes nothing is not asked the same again: the profiles are still corrected, what is left is named and a wider way offered', async () => {
    portal();
    const { chat, flow, sent, asked } = panel();
    await flow.review();
    await flow.repair('modify');
    await flow.carryOn();
    expect(sent).toHaveLength(1);
    const left = open(chat);
    expect(left.length).toBeGreaterThan(0);
    expect(left.some((i) => i.key.startsWith('steel-'))).toBe(false);
    const said = chat.messages.filter((m) => m.role === 'system').at(-1)!;
    expect(said.tone).toBe('warning');
    for (const i of left) expect(said.detail).toContain(i.title);
    expect(asked()).toMatchObject({ chosen: null, spec: { recommended: 'adapt' } });
    expect(chat.repair).toBeNull();
  });

  it('built again, it goes on correcting the new model without building it once more', async () => {
    portal();
    const { chat, flow, sent } = panel();
    await flow.review();
    await flow.repair('rebuild');
    expect(sent[0]).toMatchObject({ intent: 'build', repair: true });
    applied(chat, () => { portal(2); lateral(); });
    await flow.carryOn();
    expect(sent.slice(1).every((a) => a.intent === 'modify')).toBe(true);
    expect(open(chat)).toEqual([]);
  });

  it('waits for what runs on the model when it is its turn, and goes on once, however many times it is called', async () => {
    portal();
    lateral();
    expect(solveForDesign()).toBe(true);
    const { chat, flow } = panel();
    await flow.review();
    chat.applying = true;
    const run = flow.repair('modify'), n = chat.messages.length;
    chat.repair ??= { way: 'modify', asked: [], rounds: 0, sized: false };
    const more = [flow.carryOn(), flow.carryOn()];
    await new Promise((r) => setTimeout(r, 150));
    expect(chat.messages).toHaveLength(n);
    chat.applying = false;
    await Promise.all([run, ...more]);
    expect(open(chat)).toEqual([]);
    expect(chat.messages.filter((m) => m.tone === 'success' && m.text === t('ai.repair.done'))).toHaveLength(1);
    expect(chat.repair).toBeNull();
  });

  it('stopped on its way it corrects nothing more, and what comes after a stop is not carried on', async () => {
    portal();
    lateral();
    expect(solveForDesign()).toBe(true);
    const { chat, flow, sent } = panel();
    await flow.review();
    const n = chat.messages.filter((m) => m.review).length;
    const run = flow.repair('modify');
    flow.cancel();
    await run;
    expect([chat.repair, chat.busy]).toEqual([null, false]);
    await flow.carryOn();
    expect(sent).toEqual([]);
    expect(chat.messages.filter((m) => m.review)).toHaveLength(n);
  });
});
