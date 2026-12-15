import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, it, expect, vi } from 'vitest';
import { stagedLoadsByCase, stagedStagesPayload, stagedRefusal, stagedDefaultCaseIds, stagedCasesRefusal, parseStageIds, stageIdsBad, stageDraftsWithout, stagesWithDrafts } from '../advanced-analyses';
import { modelStore } from '../../store/model.svelte';
import { proAnalyses, stageKnownIds } from '../../store/pro-analyses.svelte';

const source = readFileSync(new URL('../../../components/pro/ProStagedPanel.svelte', import.meta.url), 'utf8');
function handler(name: string, scope: Record<string, any>) {
  const start = source.indexOf(`  function ${name}(`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  const end = source.indexOf('\n  }', start) + 4;
  const js = ts.transpile(source.slice(start, end), { target: ts.ScriptTarget.ES2022 });
  return new Function('scope', `with (scope) { ${js}; return ${name}; }`)(scope);
}

const cases = [{ id: 1, type: 'D', name: 'D' }, { id: 2, type: 'E', name: 'E', spectral: { direction: 'X' } }, { id: 3, type: 'L', name: 'Settlement' }];
const settlement = { type: 'displacement3d', data: { id: 1, nodeId: 2, dz: -0.01, caseId: 3 } };

function setup(stages: any[], loads: any[] = []) {
  const scope: Record<string, any> = {
    stages, result: null, solving: false, badIds: [],
    onError: vi.fn(), onRan: vi.fn(),
    modelStore: { model: { loadCases: cases, loads }, supports: new Map([[1, { nodeId: 1 }]]) },
    uiStore: { includeSelfWeight: false, axisConvention3D: 'rightHand' },
    variableExpansionFor: () => undefined,
    centerlineInput: () => ({ loads: [] }),
    caseSolverLoads3D: () => new Map([[1, [{ type: 'nodal', data: { nodeId: 2, fz: -10 } }]], [3, []]]),
    solveStaged3D: vi.fn(() => ({ stages: [] })),
    stagedLoadsByCase, stagedStagesPayload, stagedRefusal, stagedCasesRefusal,
    t: (s: string) => s, tp: (s: string) => s, localizeEngineText: (s: string) => s, errorText: (e: any) => String(e),
  };
  return scope;
}

const stage = (caseIds: number[]) => ({ name: 'S1', elementsAdded: [1], elementsRemoved: [], platesAdded: [], platesRemoved: [], quadsAdded: [], quadsRemoved: [], caseIds });

describe('the cases a staged run applies', () => {
  it('refuses a settlement-only case instead of solving without its prescribed displacement', () => {
    const scope = setup([stage([3])], [settlement]);
    handler('handleStaged', scope)();
    expect(scope.solveStaged3D).not.toHaveBeenCalled();
    expect(scope.onError).toHaveBeenLastCalledWith('adv.stagedImposedCase');
    expect(scope.result).toBeNull();
    expect(scope.solving).toBe(false);
  });

  it('refuses a saved spectral selection by name', () => {
    const scope = setup([stage([1]), stage([2])]);
    handler('handleStaged', scope)();
    expect(scope.solveStaged3D).not.toHaveBeenCalled();
    expect(scope.onError).toHaveBeenLastCalledWith('adv.stagedSpectralCase');
  });

  it('still runs a stage whose cases are static and carry no prescribed displacement', () => {
    const scope = setup([stage([1])], [settlement]);
    handler('handleStaged', scope)();
    expect(scope.solveStaged3D).toHaveBeenCalledTimes(1);
    expect(scope.solveStaged3D.mock.calls[0][0].stages[0].loadIndices).toEqual([0]);
  });

  it('a new first stage takes every static case and no spectral one', () => {
    const scope: Record<string, any> = {
      stages: [], proAnalyses: { stages: [] }, elementIds: [1], plateIds: [], quadIds: [],
      modelStore: { model: { loadCases: cases, loads: [] } }, stagedDefaultCaseIds, t: () => 'Stage {n}',
    };
    handler('addStage', scope)();
    expect(scope.proAnalyses.stages[0].caseIds).toEqual([1, 3]);
  });

  it('a new first stage keeps a case that prescribes a support displacement, so its refusal is seen and the case unticked by hand', () => {
    const scope: Record<string, any> = {
      stages: [], proAnalyses: { stages: [] }, elementIds: [1], plateIds: [], quadIds: [],
      modelStore: { model: { loadCases: cases, loads: [settlement] } }, stagedDefaultCaseIds, t: () => 'Stage {n}',
    };
    handler('addStage', scope)();
    expect(scope.proAnalyses.stages[0].caseIds).toEqual([1, 3]);
    expect(stagedCasesRefusal({ loadCases: cases, loads: [settlement] }, scope.proAnalyses.stages)).toBe('adv.stagedImposedCase');
  });

  it('a case holding a settlement and ordinary loads stays in new stages, so its loads are not dropped without a word', () => {
    const mixed = [settlement, { type: 'nodal3d', data: { id: 2, nodeId: 2, fz: -10, caseId: 3 } }];
    const model = { loadCases: cases, loads: mixed };
    expect(stagedDefaultCaseIds(model)).toEqual([1, 3]);
    const scope = setup([stage(stagedDefaultCaseIds(model))], mixed);
    handler('handleStaged', scope)();
    expect(scope.solveStaged3D, 'the run is refused, not solved without the case').not.toHaveBeenCalled();
    expect(scope.onError).toHaveBeenLastCalledWith('adv.stagedImposedCase');
    scope.stages = [stage([1])];
    handler('handleStaged', scope)();
    expect(scope.solveStaged3D, 'unticked by hand, it runs').toHaveBeenCalledTimes(1);
  });

  it('only a spectral case with no ordinary loads is left out of new stages', () => {
    expect(stagedDefaultCaseIds({ loadCases: cases, loads: [] })).toEqual([1, 3]);
    const loadedSpectral = { loadCases: cases, loads: [{ type: 'nodal3d', data: { id: 2, nodeId: 2, fz: -10, caseId: 2 } }] };
    expect(stagedDefaultCaseIds(loadedSpectral)).toEqual([1, 2, 3]);
    expect(stagedCasesRefusal(loadedSpectral, [stage(stagedDefaultCaseIds(loadedSpectral))])).toBe('adv.stagedSpectralCase');
  });

  it('does not solve while a stage names an id the model no longer has', () => {
    const scope = setup([stage([1])]);
    scope.badIds = ['7'];
    handler('handleStaged', scope)();
    expect(scope.solveStaged3D).not.toHaveBeenCalled();
    expect(scope.onError).toHaveBeenLastCalledWith('adv.stageIdsInvalid');
  });

  it('a displacement without a case belongs to the first case', () => {
    const caseless = { type: 'displacement3d', data: { id: 1, nodeId: 2, dz: -0.01 } };
    expect(stagedCasesRefusal({ loadCases: cases, loads: [caseless] }, [stage([1])])).toBe('adv.stagedImposedCase');
    expect(stagedCasesRefusal({ loadCases: cases, loads: [caseless] }, [stage([3])])).toBeNull();
  });
});

describe('the ids a stage names', () => {
  it('keeps what was typed, flags what is not an id of the model, and leaves the stage as it was', () => {
    expect(parseStageIds('12,3O', new Set([3, 12]))).toEqual({ ids: [12], bad: ['3O'] });
    expect(parseStageIds(' 3 , 12 ,', new Set([3, 12]))).toEqual({ ids: [3, 12], bad: [] });
    expect(parseStageIds('3,99,-1,1.5', new Set([3]))).toEqual({ ids: [3], bad: ['99', '-1', '1.5'] });

    const known = () => new Set([1, 3, 12]);
    const scope: Record<string, any> = { stages: [stage([1])] };
    scope.setDrafts = (d: Record<string, string>) => { scope.drafts = d; scope.stages = stagesWithDrafts([stage([1])], d, known); };
    scope.setDrafts({});
    const editIds = handler('editIds', scope);
    editIds(0, 'elementsAdded', '12,3O');
    expect(scope.drafts['0:elementsAdded']).toBe('12,3O');
    expect(scope.stages[0].elementsAdded, 'a bad id does not drop silently into the stage').toEqual([1]);
    editIds(0, 'elementsAdded', '12,3');
    expect(scope.stages[0].elementsAdded).toEqual([12, 3]);
  });

  it('a draft that becomes valid when its member is added runs and stamps the ids it shows', () => {
    modelStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0), c = modelStore.addNode(8, 0, 0);
    const first = modelStore.addElement(a, b);
    proAnalyses.stages = [{ ...stage([1]), elementsAdded: [first] }];
    proAnalyses.stageDrafts = { '0:elementsAdded': `${first},${first + 1}` };
    expect(stageIdsBad(proAnalyses.stages, proAnalyses.stageDrafts, stageKnownIds)).toEqual([String(first + 1)]);
    expect(proAnalyses.stages[0].elementsAdded).toEqual([first]);
    const stampBefore = proAnalyses.stagedRunKey;

    const second = modelStore.addElement(b, c);
    expect(second).toBe(first + 1);
    expect(stageIdsBad(proAnalyses.stages, proAnalyses.stageDrafts, stageKnownIds)).toEqual([]);
    expect(proAnalyses.stages[0].elementsAdded, 'the stage holds the ids its field shows').toEqual([first, second]);
    expect(proAnalyses.stagedRunKey, 'and the run stamp follows them').not.toBe(stampBefore);

    const scope = setup(proAnalyses.stages);
    handler('handleStaged', scope)();
    expect(scope.solveStaged3D).toHaveBeenCalledTimes(1);
    expect(scope.solveStaged3D.mock.calls[0][0].stages[0].elementsAdded).toEqual([first, second]);
    modelStore.clear();
  });

  it('drafts stay with the project while the panel is closed, and go with it', () => {
    modelStore.clear();
    proAnalyses.stages = [stage([1])];
    proAnalyses.stageDrafts = { '0:elementsAdded': '1,3O' };
    expect(proAnalyses.stageDrafts).toEqual({ '0:elementsAdded': '1,3O' });
    proAnalyses.stages = [{ ...stage([1]), name: 'Foundations' }];
    expect(proAnalyses.stageDrafts, 'editing a stage keeps the drafts').toEqual({ '0:elementsAdded': '1,3O' });
    modelStore.clear();
    expect(proAnalyses.stageDrafts).toEqual({});
    expect(proAnalyses.stages).toEqual([]);
  });

  it('flags a saved id the model no longer has, and an untouched field is judged by what it stores', () => {
    const known = (f: string) => new Set(f.startsWith('elements') ? [1, 2] : []);
    const saved = { ...stage([1]), elementsAdded: [1, 7], platesAdded: [4] };
    expect(stageIdsBad([saved], {}, known)).toEqual(['7', '4']);
    expect(stageIdsBad([saved], { '0:elementsAdded': '1,2' }, known), 'the draft replaces the saved ids it edits').toEqual(['4']);
    expect(stageIdsBad([stage([1])], {}, known)).toEqual([]);
  });

  it('the run stamp of a staged result is not restored by a typo back toward the ids it ran with', () => {
    modelStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0), c = modelStore.addNode(8, 0, 0);
    const e1 = modelStore.addElement(a, b), e2 = modelStore.addElement(b, c);
    proAnalyses.stages = [{ ...stage([1]), elementsAdded: [e1] }];
    const ran = proAnalyses.stagedRunKey;
    proAnalyses.stageDrafts = { '0:elementsAdded': `${e1},${e2}` };
    expect(proAnalyses.stagedRunKey, 'a valid edit retires the result').not.toBe(ran);
    proAnalyses.stageDrafts = { '0:elementsAdded': `${e1},x` };
    expect(proAnalyses.stages[0].elementsAdded).toEqual([e1]);
    expect(proAnalyses.stagedRunKey, 'the typo does not make the old result current').not.toBe(ran);
    proAnalyses.stageDrafts = { '0:elementsAdded': `${e1}` };
    expect(proAnalyses.stagedRunKey, 'only input that is valid and equal to the run brings its stamp back').toBe(ran);
    modelStore.clear();
  });

  it('removing a stage keeps each remaining stage its own ids, and a valid draft moves with its stage', () => {
    modelStore.clear();
    const n = [0, 4, 8, 12, 16].map((x) => modelStore.addNode(x, 0, 0));
    const [e1, e2, e3, e4] = [0, 1, 2, 3].map((k) => modelStore.addElement(n[k], n[k + 1]));
    proAnalyses.stages = [e1, e2, e3].map((e, k) => ({ ...stage([1]), name: `S${k}`, elementsAdded: [e] }));
    proAnalyses.stageDrafts = { '2:elementsAdded': `${e4}` };
    const scope: Record<string, any> = {
      get stages() { return proAnalyses.stages; },
      get drafts() { return proAnalyses.stageDrafts; },
      setDrafts: (d: Record<string, string>) => { proAnalyses.stageDrafts = d; },
      proAnalyses, stageDraftsWithout,
    };
    handler('removeStage', scope)(0);
    expect(proAnalyses.stages.map((s) => s.name)).toEqual(['S1', 'S2']);
    expect(proAnalyses.stages[0].elementsAdded, 'the old second stage keeps its own ids').toEqual([e2]);
    expect(proAnalyses.stages[1].elementsAdded, 'the old third stage holds its draft ids').toEqual([e4]);
    expect(proAnalyses.stageDrafts).toEqual({ '1:elementsAdded': `${e4}` });
    modelStore.clear();
  });

  it('removing a stage keeps the drafts of the others, moved to their new index', () => {
    const drafts = { '0:elementsAdded': '1,3O', '1:elementsRemoved': '2', '2:quadsAdded': 'x', '2:elementsAdded': '5' };
    expect(stageDraftsWithout(drafts, 1)).toEqual({ '0:elementsAdded': '1,3O', '1:quadsAdded': 'x', '1:elementsAdded': '5' });
  });
});
