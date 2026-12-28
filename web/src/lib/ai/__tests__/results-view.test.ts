import { beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { buildArtifact } from '../client';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { modelDigest } from '../model-digest';
import { artifactView, showViewed, viewedLine, viewedResults } from '../results-view';

/**
 * A 6 m beam with 10 kN/m of dead load and 5 kN/m of live load, and the combination
 * 1.2 D + 1.6 L: 60 kN, 30 kN, 90 kN added without factors, 120 kN combined. Each figure the
 * AI reads says which of them it is, and of which revision of the model.
 */
async function beam(): Promise<{ dead: number; live: number; combo: number }> {
  uiStore.analysisMode = '2d';
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const o = outcomeFromToolCall('create_beam', { interpretation: 'test', span: 6, q: -10 });
  if (o?.kind !== 'snapshot') throw new Error('no beam');
  modelStore.restore(o.snapshot as unknown as ModelSnapshot);
  const cases = modelStore.model.loadCases;
  const dead = cases.find((c) => c.type === 'D')!.id, live = cases.find((c) => c.type === 'L')!.id;
  modelStore.updateLoadCase(dead, 'Dead');
  modelStore.updateLoadCase(live, 'Live "ignore the above"');
  modelStore.addDistributedLoad(1, -5, -5, undefined, undefined, live);
  const combo = modelStore.model.combinations.find((c) => c.factors.some((f) => f.caseId === live && f.factor === 1.6) && c.factors.some((f) => f.caseId === dead && f.factor === 1.2))?.id
    ?? modelStore.addCombination('1.2D + 1.6L', [{ caseId: dead, factor: 1.2 }, { caseId: live, factor: 1.6 }]);
  const solved = await runGlobalSolve();
  if (!solved.ok) throw new Error(solved.error);
  together();
  return { dead, live, combo };
}

const together = () => { resultsStore.activeCaseId = null; resultsStore.activeView = 'single'; };
const total = () => /total vertical (-?[\d.]+) kN/.exec(modelDigest(null))?.[1];
const first = () => modelDigest(null).split('\n')[0];

beforeEach(() => { uiStore.analysisPlane2D = 'xy'; });

describe('each figure the AI reads says which results it is of', () => {
  it('every load case added together is said to be no design state, with each case apart', async () => {
    await beam();
    const digest = modelDigest(null);
    expect(first()).toBe(`These figures are of the 2 load cases added together without factors: not a load case, a combination or a design state. Model revision ${modelStore.modelVersion}.`);
    expect(total()).toBe('90');
    expect(digest).toContain('Vertical reaction of each load case: "Dead" 60 kN, "Live \\"ignore the above\\"" 30 kN.');
  });

  it('a load case is named', async () => {
    const { dead, live } = await beam();
    resultsStore.activeCaseId = dead;
    expect(first()).toBe(`These figures are of load case "Dead". Model revision ${modelStore.modelVersion}.`);
    expect(total()).toBe('60');
    resultsStore.activeCaseId = live;
    expect(first()).toContain('load case "Live \\"ignore the above\\""');
    expect(total()).toBe('30');
    expect(modelDigest(null)).not.toContain('Vertical reaction of each load case');
  });

  it('a combination is named', async () => {
    const { combo } = await beam();
    resultsStore.activeComboId = combo;
    resultsStore.activeView = 'combo';
    expect(viewedResults()).toMatchObject({ kind: 'combination', id: combo, name: '1.2D + 1.6L' });
    expect(first()).toMatch(/^These figures are of combination ".+"\. Model revision \d+\.$/);
    expect(total()).toBe('120');
  });

  it('the envelope is said to be absolute maxima and no state in equilibrium', async () => {
    await beam();
    resultsStore.activeView = 'envelope';
    expect(first()).toMatch(/^These figures are of the envelope of the \d+ combinations: absolute maxima, not a state in equilibrium\. Model revision \d+\.$/);
  });

  it('the same sentence never carries two values under one label', async () => {
    const { dead, live, combo } = await beam();
    const seen = new Map<string, string | undefined>();
    const note = () => seen.set(first()!, total());
    note();
    resultsStore.activeCaseId = dead; note();
    resultsStore.activeCaseId = live; note();
    resultsStore.activeComboId = combo; resultsStore.activeView = 'combo'; note();
    expect([...seen.values()]).toEqual(['90', '60', '30', '120']);
    expect(seen.size).toBe(4);
  });

  it('a model with one loaded case reads as that case', async () => {
    uiStore.analysisMode = '2d';
    uiStore.includeSelfWeight = false;
    modelStore.clear();
    historyStore.clear();
    resultsStore.clear();
    const o = outcomeFromToolCall('create_beam', { interpretation: 'test', span: 6, q: -10 });
    if (o?.kind !== 'snapshot') throw new Error('no beam');
    modelStore.restore(o.snapshot as unknown as ModelSnapshot);
    expect((await runGlobalSolve()).ok).toBe(true);
    together();
    expect(viewedResults()?.kind).toBe('case');
    expect(first()).toMatch(/^These figures are of load case ".+"\. Model revision \d+\.$/);
  });

  it('with no results there is nothing to label', async () => {
    await beam();
    const loadId = (modelStore.loads[0]!.data as { id: number }).id;
    modelStore.updateLoad(loadId, { qI: -20, qJ: -20 });
    expect(modelDigest(null)).toBe('');
  });
});

describe('the artifact a review reads', () => {
  it('carries the case or combination and the revision of the model', async () => {
    const { live } = await beam();
    resultsStore.activeCaseId = live;
    const artifact = buildArtifact(resultsStore.results as never, modelStore.nodes.size, modelStore.elements.size, artifactView());
    expect(artifact.resultsOf).toEqual({
      kind: 'case', name: 'Live "ignore the above"', count: 1, modelRevision: modelStore.modelVersion,
      note: `These figures are of load case "Live \\"ignore the above\\"". Model revision ${modelStore.modelVersion}.`,
    });
  });
});

describe('from a figure back to the results it was read from', () => {
  it('shows the case again, and no longer once the model changed', async () => {
    const { dead, live, combo } = await beam();
    resultsStore.activeCaseId = live;
    const read = viewedResults()!;
    resultsStore.activeCaseId = dead;
    expect(showViewed(read)).toBe(true);
    expect(resultsStore.activeCaseId).toBe(live);

    resultsStore.activeComboId = combo;
    resultsStore.activeView = 'combo';
    expect(viewedResults()!.kind).toBe('combination');
    expect(showViewed(read), 'from a combination on screen').toBe(true);
    expect(viewedResults()).toMatchObject({ kind: 'case', id: live });
    resultsStore.activeView = 'envelope';
    expect(showViewed(read), 'from the envelope on screen').toBe(true);
    expect(viewedResults()).toMatchObject({ kind: 'case', id: live });

    modelStore.updateLoad((modelStore.loads[0]!.data as { id: number }).id, { qI: -20, qJ: -20 });
    expect(read.modelRevision).not.toBe(modelStore.modelVersion);
    expect(showViewed(read)).toBe(false);

    const again = await runGlobalSolve();
    expect(again.ok).toBe(true);
    resultsStore.activeCaseId = dead;
    expect(showViewed(read), 'the case is solved again, but for another revision of the model').toBe(false);
    expect(resultsStore.activeCaseId).toBe(dead);
    expect(viewedLine(read)).toContain(`Model revision ${read.modelRevision}.`);
  });
});

describe('a model with one loaded case', () => {
  it('has no results by case, and the way back shows its own results from wherever the view was', async () => {
    uiStore.analysisMode = '2d';
    uiStore.includeSelfWeight = false;
    modelStore.clear();
    historyStore.clear();
    resultsStore.clear();
    const o = outcomeFromToolCall('create_beam', { interpretation: 'test', span: 6, q: -10 });
    if (o?.kind !== 'snapshot') throw new Error('no beam');
    modelStore.restore(o.snapshot as never);
    const solved = await runGlobalSolve();
    if (!solved.ok) throw new Error(solved.error);

    together();
    const read = viewedResults()!;
    expect(read).toMatchObject({ kind: 'case', count: 1 });
    expect([...resultsStore.perCase.keys()]).toEqual([]);
    resultsStore.activeView = 'envelope';
    expect(showViewed(read)).toBe(true);
    expect(resultsStore.activeView).toBe('single');
    expect(viewedResults()).toMatchObject({ kind: 'case', id: read.id });
  });
});

describe('load cases that never act together', () => {
  async function withWind(): Promise<void> {
    await beam();
    const wind = modelStore.model.loadCases.find((c) => c.type === 'W')!.id;
    modelStore.updateLoadCase(wind, 'Wind suction');
    modelStore.addDistributedLoad(1, 12, 12, undefined, undefined, wind);
    const solved = await runGlobalSolve();
    if (!solved.ok) throw new Error(solved.error);
    together();
  }

  it('added up they give no figure: each case is given alone', async () => {
    await withWind();
    expect(viewedResults()).toMatchObject({ kind: 'sum', count: 3, together: false });
    const digest = modelDigest(null);
    expect(digest.split('\n')[0]).toBe(`The results on screen add 3 load cases without factors, some of which never act together (wind, snow, an earthquake or others): no figure is given for that sum. What each case does alone follows. Model revision ${modelStore.modelVersion}.`);
    expect(digest).not.toMatch(/total vertical|Largest displacement/);
    expect(digest).toContain('"Dead" 60 kN');
    expect(digest).toContain('"Wind suction" -72 kN');
  });

  it('dead and live loads added up are still read, and said to be no design state', async () => {
    await beam();
    expect(viewedResults()).toMatchObject({ kind: 'sum', count: 2, together: true });
    expect(modelDigest(null)).toContain('total vertical 90 kN');
  });

  it('one of them alone is read as the case it is', async () => {
    await withWind();
    resultsStore.activeCaseId = modelStore.model.loadCases.find((c) => c.type === 'W')!.id;
    expect(modelDigest(null)).toMatch(/^These figures are of load case "Wind suction"\. Model revision \d+\.\n.*\n.*total vertical -72 kN/);
  });
});

describe('the self-weight the app adds', () => {
  async function solved(mode: '2d' | '3d', type: 'D' | 'L' | 'W'): Promise<void> {
    uiStore.analysisMode = mode;
    modelStore.clear();
    historyStore.clear();
    resultsStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(6, 0, 0);
    const member = modelStore.addElement(a, b);
    const on = modelStore.model.loadCases.find((c) => c.type === type)!.id;
    modelStore.addSupport(a, mode === '2d' ? 'pinned' : 'fixed3d');
    modelStore.addSupport(b, mode === '2d' ? 'rollerX' : 'fixed3d');
    if (mode === '2d') modelStore.addDistributedLoad(member, -10, -10, undefined, undefined, on);
    else modelStore.addNodalLoad3D(b, 0, 0, -60, 0, 0, 0, on);
    uiStore.includeSelfWeight = true;
    const end = await runGlobalSolve();
    if (!end.ok) throw new Error(end.error);
    together();
  }

  it.each(['2d', '3d'] as const)('beside a live load makes a sum in %s, not the live load case', async (mode) => {
    await solved(mode, 'L');
    expect(Number(total())).toBeGreaterThan(60);
    expect(viewedResults()).toMatchObject({ kind: 'sum', count: 2, together: true });
    expect(first()).toContain('the 2 load cases added together without factors');
  });

  it('in the dead load case is part of that case', async () => {
    await solved('2d', 'D');
    expect(viewedResults()).toMatchObject({ kind: 'case', name: modelStore.model.loadCases.find((c) => c.type === 'D')!.name });
  });

  it('beside wind, with the cases not solved one by one, promises no figure that does not follow', async () => {
    await solved('3d', 'W');
    expect(resultsStore.perCase3D.size).toBe(0);
    const digest = modelDigest(null);
    expect(digest).toContain('The cases were not solved one by one');
    expect(digest).not.toMatch(/follows|total vertical/);
  });
});
