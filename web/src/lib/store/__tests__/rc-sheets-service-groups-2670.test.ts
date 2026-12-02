import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';

const combine = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('../../engine/wasm-solver', async (load) => ({ ...(await load<object>()), combineResults3D: (...a: unknown[]) => combine.fn(...a) }));

const { modelStore } = await import('../model.svelte');
const { resultsStore } = await import('../results.svelte');
const { serviceGroups, attachService } = await import('../rc-sheets-service');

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
    expect(s.results.dead).toBe(perCase.get(1));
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

  it('refuses when the live cases do not sum', () => {
    combine.fn.mockImplementation(() => null);
    expect(serviceGroups()).toBeNull();
  });

  it('refuses, without summing, when a live case lists a shell its group\'s other case lacks', () => {
    const quad = (elementId: number) => ({ elementId, mx: 1, my: 0, mxy: 0 });
    perCase.set(2, { ...result(-2), quadStresses: [quad(7), quad(8)] } as unknown as AnalysisResults3D);
    perCase.set(second, { ...result(-3), quadStresses: [quad(7)] } as unknown as AnalysisResults3D);
    expect(serviceGroups()).toBeNull();
    expect(combine.fn).not.toHaveBeenCalled();
    perCase.set(second, { ...result(-3), quadStresses: [quad(7), quad(8)] } as unknown as AnalysisResults3D);
    expect(serviceGroups()!.results.live!.displacements[0]!.uz).toBe(-5);
    expect(combine.fn).toHaveBeenCalledTimes(1);
  });

  it('still reads a project with no live case at all from its dead load', () => {
    modelStore.removeLoadCase(second);
    modelStore.removeLoadCase(2);
    const s = serviceGroups()!;
    expect(s.results.dead).toBe(perCase.get(1));
    expect(s.results.live).toBeUndefined();
  });

  it('leaves beams and slabs without a service state, so their crack and deflection checks refuse, when a live case has no result', () => {
    perCase.delete(second);
    const input = { nodes: new Map(), elements: new Map(), sections: new Map(), supportNodes: new Set(), shells: { nodes: new Map() }, groups: [], sets: [] } as never;
    const beam = { key: 'beam:1:0', service: { stale: true } } as never as { service?: unknown };
    const slab = { key: 'slab:1', h: 0.25, service: { stale: true } } as never as { service?: unknown };
    attachService(input, [beam as never], [slab as never], [], () => 0.25);
    expect(beam.service).toBeUndefined();
    expect(slab.service).toBeUndefined();
  });
});
