import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { tabManager } from '../../store/tabs.svelte';
import { uiStore } from '../../store/ui.svelte';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { normalizeSnapshotReleases } from '../build-model';
import { selfWeightTold, takeSelfWeight, tieSelfWeight } from '../draft-self-weight';

/**
 * Undoing an applied draft that set the project's self-weight. The setting is kept outside the
 * model, so a step of the history leaves it alone; the draft's own step is the exception, and only
 * while nobody has set it since. Each case follows the drawer: place, take what the tool said,
 * apply.
 */

type Input = Record<string, unknown>;
type Held = { selfWeightBeforeDraft: { on: boolean; caseId: number | null } | null; selfWeightAsDrafted: number | null; draftStep: object | null };

const call = (name: string, input: Input) => ({ name, input: { interpretation: 'test', ...input } });
const modelOf = (name: string, input: Input): ModelSnapshot => {
  const o = outcomeFromToolCall(name, { interpretation: 'test', ...input });
  if (o?.kind !== 'snapshot') throw new Error(`not a model: ${o?.kind}`);
  return normalizeSnapshotReleases(o.snapshot) as unknown as ModelSnapshot;
};

const BEAM: Input = { span: 6, q: -10, self_weight: true };
let held: Held;

/** The person's own model: a 4 m beam with a load put by hand. */
function ownModel(selfWeight: boolean) {
  modelStore.restore(modelOf('create_beam', { span: 4 }));
  historyStore.clear();
  const [beam] = [...modelStore.elements.keys()];
  modelStore.addPointLoadOnElement(beam!, 1, -8);
  uiStore.includeSelfWeight = selfWeight;
}

function draft(name: string, input: Input) {
  historyStore.pushState();
  modelStore.restore(modelOf(name, input));
  held.draftStep = historyStore.lastStep;
  takeSelfWeight(held, selfWeightTold(call(name, input)));
}

function apply() {
  tieSelfWeight(held);
  held.selfWeightBeforeDraft = null;
}

const span = () => Math.max(...[...modelStore.nodes.values()].map((n) => n.x));
const weight = () => ({ on: uiStore.includeSelfWeight, caseId: uiStore.selfWeightCaseId });
const now = () => [span(), uiStore.includeSelfWeight];

function reactions(): number[] {
  const r = modelStore.solve(uiStore.includeSelfWeight, 'xy');
  if (!r || typeof r === 'string') throw new Error(`not solved: ${r}`);
  return [...r.reactions].sort((a, b) => modelStore.nodes.get(a.nodeId)!.x - modelStore.nodes.get(b.nodeId)!.x).map((x) => +x.rz.toFixed(6));
}

beforeEach(() => {
  uiStore.analysisMode = '2d';
  uiStore.analysisPlane2D = 'xy';
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  uiStore.includeSelfWeight = false;
  uiStore.selfWeightCaseId = null;
  held = { selfWeightBeforeDraft: null, selfWeightAsDrafted: null, draftStep: null };
});
afterEach(() => { uiStore.analysisMode = '2d'; uiStore.includeSelfWeight = false; uiStore.selfWeightCaseId = null; });

describe('undoing an applied draft that set self-weight', () => {
  it('gives back the model, the setting and the answer it had, and redoing gives the draft\'s again', () => {
    ownModel(false);
    const own = reactions();
    draft('create_beam', BEAM);
    apply();
    const first = reactions();
    expect(now()).toEqual([6, true]);
    expect(first[0]! + first[1]!, 'the load and the weight of 6 m of IPE 300').toBeCloseTo(60 + 6 * 78.5 * 0.005381, 2);

    historyStore.undo();
    expect(now()).toEqual([4, false]);
    expect(reactions()).toEqual(own);
    expect(modelStore.loads.filter((l) => l.type === 'pointOnElement'), 'the load put by hand').toHaveLength(1);

    historyStore.redo();
    expect(now()).toEqual([6, true]);
    expect(reactions()).toEqual(first);

    historyStore.undo();
    expect(now()).toEqual([4, false]);
    historyStore.redo();
    expect(now()).toEqual([6, true]);
  });

  it('works the other way: a project that counted it, and a tool told to leave it out', () => {
    ownModel(true);
    const own = reactions();
    draft('create_cantilever', { length: 3, q: -2, self_weight: false });
    apply();
    expect(uiStore.includeSelfWeight).toBe(false);
    historyStore.undo();
    expect(uiStore.includeSelfWeight).toBe(true);
    expect(reactions()).toEqual(own);
    historyStore.redo();
    expect(uiStore.includeSelfWeight).toBe(false);
  });

  it.each([true, false])('a tool told nothing ties nothing: the project stays at %s through undo and redo', (on) => {
    ownModel(on);
    draft('create_beam', { span: 6, q: -10 });
    apply();
    historyStore.undo();
    expect(now()).toEqual([4, on]);
    historyStore.redo();
    expect(now()).toEqual([6, on]);
  });

  it('a tool told what the project already had leaves the mark alone through undo and redo: nothing was tied', () => {
    ownModel(true);
    draft('create_beam', BEAM);
    apply();
    const mark = uiStore.selfWeightMark;
    historyStore.undo();
    historyStore.redo();
    expect([uiStore.includeSelfWeight, uiStore.selfWeightMark]).toEqual([true, mark]);
  });

  it('the load case goes back and forth with it', () => {
    ownModel(false);
    uiStore.selfWeightCaseId = 3;
    held.selfWeightBeforeDraft = weight();
    historyStore.pushState();
    modelStore.restore(modelOf('create_beam', BEAM));
    uiStore.includeSelfWeight = true;
    uiStore.selfWeightCaseId = null;
    held.draftStep = historyStore.lastStep;
    held.selfWeightAsDrafted = uiStore.selfWeightMark;
    apply();
    historyStore.undo();
    expect(weight()).toEqual({ on: false, caseId: 3 });
    historyStore.redo();
    expect(weight()).toEqual({ on: true, caseId: null });
  });
});

describe('a setting somebody set since is theirs', () => {
  it('set by hand after applying: undo takes the model back and leaves the setting, and so does redo', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    uiStore.includeSelfWeight = false;
    uiStore.includeSelfWeight = true;
    historyStore.undo();
    expect(now(), 'set to what the draft had left, and still theirs').toEqual([4, true]);
    historyStore.redo();
    expect(now()).toEqual([6, true]);
    historyStore.undo();
    expect(now()).toEqual([4, true]);
  });

  it('turned off by hand after applying: it stays off when the draft comes back', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    uiStore.includeSelfWeight = false;
    historyStore.undo();
    historyStore.redo();
    expect(now()).toEqual([6, false]);
  });

  it('asked again for the same thing after applying: that is a decision too', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    uiStore.includeSelfWeight = true;
    historyStore.undo();
    expect(now()).toEqual([4, true]);
  });

  it('set between undo and redo: redo brings the model and leaves the setting', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    historyStore.undo();
    uiStore.includeSelfWeight = true;
    uiStore.includeSelfWeight = false;
    historyStore.redo();
    expect(now()).toEqual([6, false]);
    historyStore.undo();
    expect(now(), 'and the tie ended there').toEqual([4, false]);
  });

  it('its case chosen by hand after applying counts the same', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    uiStore.selfWeightCaseId = 2;
    historyStore.undo();
    expect(weight()).toEqual({ on: true, caseId: 2 });
  });

  it('set while the draft waited: applying ties nothing', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    uiStore.includeSelfWeight = false;
    uiStore.includeSelfWeight = true;
    apply();
    historyStore.undo();
    expect(now()).toEqual([4, true]);
  });

  it('a workspace with a toggle of its own is not written to', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    uiStore.analysisMode = 'pro';
    const pro = uiStore.includeSelfWeight;
    historyStore.undo();
    expect(uiStore.includeSelfWeight).toBe(pro);
    uiStore.analysisMode = '2d';
    expect(uiStore.includeSelfWeight, 'and Basic keeps what the draft left').toBe(true);
  });
});

describe('the other steps of the history leave the setting alone', () => {
  it('a draft not applied yet: undoing it is the drawer\'s to answer for, not the history\'s', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    historyStore.undo();
    expect(now()).toEqual([4, true]);
  });

  it('a change made by hand on the draft before applying: its undo takes that change alone, the next one the draft and the setting', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    const [beam] = [...modelStore.elements.keys()];
    modelStore.addPointLoadOnElement(beam!, 3, -5);
    apply();
    const applied = reactions();

    historyStore.undo();
    expect(now()).toEqual([6, true]);
    expect(modelStore.loads.filter((l) => l.type === 'pointOnElement')).toHaveLength(0);
    historyStore.undo();
    expect(now()).toEqual([4, false]);
    historyStore.redo();
    expect(now()).toEqual([6, true]);
    historyStore.redo();
    expect(reactions()).toEqual(applied);
  });

  it('a change made after applying: its undo leaves the setting, the next one gives it back', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    const [beam] = [...modelStore.elements.keys()];
    modelStore.addPointLoadOnElement(beam!, 3, -5);
    historyStore.undo();
    expect(now()).toEqual([6, true]);
    historyStore.undo();
    expect(now()).toEqual([4, false]);
  });

  it('a manual toggle is not a step: nothing to undo, nothing undone', () => {
    ownModel(false);
    const steps = historyStore.undoCount;
    uiStore.includeSelfWeight = true;
    expect(historyStore.undoCount).toBe(steps);
    const [beam] = [...modelStore.elements.keys()];
    modelStore.addPointLoadOnElement(beam!, 3, -5);
    uiStore.includeSelfWeight = false;
    historyStore.undo();
    expect(uiStore.includeSelfWeight).toBe(false);
    historyStore.redo();
    expect(uiStore.includeSelfWeight).toBe(false);
  });

  it('a new step after the undo drops the draft with its tie', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    historyStore.undo();
    const [beam] = [...modelStore.elements.keys()];
    modelStore.addPointLoadOnElement(beam!, 2, -1);
    expect(historyStore.canRedo).toBe(false);
    historyStore.undo();
    expect(now()).toEqual([4, false]);
  });
});

describe('each tab has its own', () => {
  const first = () => tabManager.tabs[0]!.id;

  beforeEach(() => {
    tabManager.init();
    tabManager.syncCurrentTab();
    while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs.at(-1)!.id);
  });
  afterEach(() => { while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs.at(-1)!.id); });

  it('set in another tab meanwhile: back in the draft\'s tab undo still gives its setting back, and the other tab keeps its own', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    tabManager.createTab();
    const other = tabManager.activeTabId!;
    uiStore.includeSelfWeight = false;
    uiStore.includeSelfWeight = true;
    uiStore.includeSelfWeight = false;
    expect(historyStore.canUndo, 'the other tab has no step of this one').toBe(false);

    tabManager.switchTab(first());
    expect(now()).toEqual([6, true]);
    historyStore.undo();
    expect(now()).toEqual([4, false]);
    historyStore.redo();
    expect(now()).toEqual([6, true]);

    tabManager.switchTab(other);
    expect(uiStore.includeSelfWeight).toBe(false);
    tabManager.switchTab(first());
    historyStore.undo();
    expect(now()).toEqual([4, false]);
  });

  it('set in the draft\'s own tab before leaving it: coming back does not make it the draft\'s again', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    uiStore.includeSelfWeight = true;
    tabManager.createTab();
    tabManager.switchTab(first());
    historyStore.undo();
    expect(now()).toEqual([4, true]);
  });

  it('a mark a tab brings back, even one kept from an earlier session, is never handed out again', () => {
    const kept = uiStore.selfWeightMark + 1000;
    uiStore.selfWeightMark = kept;
    uiStore.includeSelfWeight = true;
    const next = uiStore.selfWeightMark;
    expect(next).toBeGreaterThan(kept);
    uiStore.selfWeightCaseId = null;
    expect(uiStore.selfWeightMark).toBeGreaterThan(next);
  });

  it('a session kept and opened again has the steps and none of the ties: undo takes the model back alone', () => {
    ownModel(false);
    draft('create_beam', BEAM);
    apply();
    tabManager.syncCurrentTab();
    tabManager.restoreSession(JSON.parse(JSON.stringify(tabManager.tabs)), first());
    expect(now()).toEqual([6, true]);
    historyStore.undo();
    expect(now()).toEqual([4, true]);
  });
});
