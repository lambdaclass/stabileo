import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { keyText, localizeCriterion } from '../../rc-sheets/criteria';
import type { AnalysisResults3D } from '../../engine/types-3d';

const combine = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('../../engine/wasm-solver', async (load) => ({ ...(await load<object>()), combineResults3D: (...a: unknown[]) => combine.fn(...a) }));

const { modelStore } = await import('../model.svelte');
const { resultsStore } = await import('../results.svelte');
const { serviceGroups, attachService } = await import('../rc-sheets-service');
const { t } = await import('../../i18n');
type Serviceable = import('../../rc-sheets/deflection').Serviceable;

const result = (uz: number): AnalysisResults3D => ({ displacements: [{ nodeId: 1, ux: 0, uy: 0, uz, rx: 0, ry: 0, rz: 0 }], reactions: [], elementForces: [] } as unknown as AnalysisResults3D);

describe('#2670 serviceGroups: a live group that cannot be read leaves no service state, never a dead-only one', () => {
  let second: number;
  let perCase: Map<number, AnalysisResults3D>;
  beforeEach(() => {
    modelStore.clear();
    second = modelStore.addLoadCase('L2', 'L');
    perCase = new Map([[1, result(-1)], [2, result(-2)], [second, result(-3)]]);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => perCase);
    combine.fn.mockReset();
    combine.fn.mockImplementation(() => result(-5));
  });
  afterEach(() => vi.restoreAllMocks());

  it('reads every group when each of its cases has a result and the group sums', () => {
    const s = serviceGroups()!;
    expect(combine.fn).toHaveBeenCalledWith([{ caseId: 1, factor: 1 }], perCase, modelStore.plates);
    expect(s.results.dead!.displacements[0]!.uz).toBe(-5);
    expect(s.results.live!.displacements[0]!.uz).toBe(-5);
    expect(s.names.live).toBe(`${modelStore.loadCases.find((c) => c.id === 2)!.name} + L2`);
    expect(combine.fn).toHaveBeenCalledWith([{ caseId: 2, factor: 1 }, { caseId: second, factor: 1 }], perCase, modelStore.plates);
  });

  it('refuses when a live case has no result of its own', () => {
    perCase.delete(second);
    expect(serviceGroups()).toBeNull();
  });

  it('refuses when the only live case has no result', () => {
    modelStore.removeLoadCase(second);
    perCase.delete(2);
    expect(serviceGroups()).toBeNull();
  });

  it('refuses when a dead case has no result while another has one', () => {
    const d2 = modelStore.addLoadCase('D2', 'D');
    expect(perCase.has(d2)).toBe(false);
    expect(serviceGroups()).toBeNull();
  });

  it('refuses when the live cases do not sum, with a reason', () => {
    combine.fn.mockImplementation((factors: Array<{ caseId: number }>) => (factors.some((f) => f.caseId !== 1) ? null : result(-5)));
    expect(serviceGroups()).toBeNull();
    expect(combine.fn).toHaveBeenCalledWith([{ caseId: 1, factor: 1 }], perCase, modelStore.plates);
    expect(combine.fn).toHaveBeenCalledWith([{ caseId: 2, factor: 1 }, { caseId: second, factor: 1 }], perCase, modelStore.plates);
    const beam = { key: 'beam:1:0' } as never as Serviceable;
    attachService({ nodes: new Map(), elements: new Map(), sections: new Map(), supportNodes: new Set(), shells: { nodes: new Map() }, groups: [], sets: [] } as never, [beam as never], [], [], () => 0.25);
    expect(beam.serviceRefusal).toEqual({ cases: [modelStore.loadCases.find((c) => c.id === 2)!.name, 'L2'], message: keyText('caseSum.noResult') });
    expect(localizeCriterion(beam.serviceRefusal!.message, t)).toBe(t('caseSum.noResult'));
    expect(t('caseSum.noResult')).not.toBe('caseSum.noResult');
  });

  it('refuses, instead of throwing, when the engine will not sum live cases that list different shells', () => {
    combine.fn.mockImplementation(() => { throw 'Cannot combine the shell stresses: case 3 lists its quads differently'; });
    expect(serviceGroups()).toBeNull();
    expect(combine.fn).toHaveBeenCalledTimes(1);
  });

  it('still reads a project with no live case at all from its dead load', () => {
    modelStore.removeLoadCase(second);
    modelStore.removeLoadCase(2);
    const s = serviceGroups()!;
    expect(combine.fn).toHaveBeenCalledWith([{ caseId: 1, factor: 1 }], perCase, modelStore.plates);
    expect(s.results.dead!.displacements[0]!.uz).toBe(-5);
    expect(s.results.live).toBeUndefined();
  });
});
