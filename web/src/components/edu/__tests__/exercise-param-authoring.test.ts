import { describe, expect, it } from 'vitest';
import { paramTargets, parametrize, stations, suggestBinding, suggestRange } from '../exercise-param-authoring';
import { resolveModel } from '../exercise-params';
import type { ModelSpec } from '../exercise-spec';

const overhang: ModelSpec = {
  nodes: [[0, 0], [2, 0], [6, 0], [7.5, 0]],
  elements: [[0, 1], [1, 2], [2, 3]],
  supports: [{ node: 0, type: 'pinned' }, { node: 2, type: 'rollerX' }],
  nodalLoads: [{ node: 1, fy: -12 }, { node: 3, fy: -5, fx: 2 }],
  distributedLoads: [{ element: 2, qI: -4, qJ: -2 }],
};

describe('turning a drawn structure into parameters', () => {
  it('offers the spans between stations and every load', () => {
    expect(stations([6, 0, 2, 2.0000001, 7.5])).toEqual([0, 2, 6, 7.5]);
    const kinds = paramTargets(overhang).map((x) => `${x.target.kind}:${x.target.index}=${x.value}`);
    expect(kinds).toEqual(['segX:0=2', 'segX:1=4', 'segX:2=1.5', 'fy:0=12', 'fx:1=2', 'fy:1=5', 'q:0=4']);
  });

  it('a varying span moves what lies beyond it and keeps the overhang', () => {
    const L = suggestBinding(overhang, { kind: 'segX', index: 1 }, []);
    expect(L.name).toBe('L');
    const { model, params } = parametrize({ model: overhang, bindings: [L], supportChoices: [] });
    expect(model.nodes.map(([x]) => x)).toEqual([0, 2, '2 + L', '3.5 + L']);
    const at = resolveModel(model, { values: { L: 5 }, supports: {} });
    expect(at.nodes.map(([x]) => x)).toEqual([0, 2, 7, 8.5]);
    expect(params?.values.L).toMatchObject({ min: 2, max: 6, step: 0.5, unit: 'm' });
  });

  it('loads vary in magnitude and keep their sign and their shape', () => {
    const P = suggestBinding(overhang, { kind: 'fy', index: 0 }, []);
    const q = suggestBinding(overhang, { kind: 'q', index: 0 }, ['P']);
    const { model } = parametrize({ model: overhang, bindings: [P, q], supportChoices: [] });
    expect(model.nodalLoads![0]).toEqual({ node: 1, fy: '-P' });
    expect(model.distributedLoads![0]).toEqual({ element: 2, qI: '-q', qJ: '-0.5 * q' });
    const at = resolveModel(model, { values: { P: 20, q: 10 }, supports: {} });
    expect(at.nodalLoads![0]!.fy).toBe(-20);
    expect(at.distributedLoads![0]).toEqual({ element: 2, qI: -10, qJ: -5 });
  });

  it('names stay unique, and a support choice of one type is no choice', () => {
    expect(suggestBinding(overhang, { kind: 'fy', index: 1 }, ['P', 'P2']).name).toBe('P3');
    expect(parametrize({ model: overhang, bindings: [], supportChoices: [{ support: 1, types: ['rollerX'] }] }).params).toBeUndefined();
    const r = parametrize({ model: overhang, bindings: [], supportChoices: [{ support: 1, types: ['rollerX', 'pinned'] }] });
    expect(r.model).toEqual(overhang);
    expect(r.params).toEqual({ values: {}, supportChoices: [{ support: 1, types: ['rollerX', 'pinned'] }] });
  });

  it('known wrong result: #1927 — suggests round ranges that contain the drawn value', () => {
    expect(suggestRange('fy', 12)).toEqual({ min: 5, max: 20, step: 5, unit: 'kN' });
    expect(suggestRange('segX', 8)).toEqual({ min: 4, max: 12, step: 0.5, unit: 'm' });
    for (const v of [0.3, 1, 3.7, 15, 48]) {
      const r = suggestRange('q', v);
      expect(r.min).toBeLessThanOrEqual(v);
      expect(r.max).toBeGreaterThanOrEqual(v);
    }
  });
});

it('known wrong result: #1927 — choosing the original magnitude reproduces both ends of a trapezoid', () => {
  const drawn = { ...overhang, distributedLoads: [{ element: 0, qI: 1, qJ: 3 }] };
  const binding = suggestBinding(drawn, { kind: 'q', index: 0 }, []);
  const { model } = parametrize({ model: drawn, bindings: [binding], supportChoices: [] });
  expect(resolveModel(model, { values: { q: 3 }, supports: {} }).distributedLoads).toEqual(drawn.distributedLoads);
});

it('known wrong result: #1927 — changing a span preserves the drawn eccentricity', () => {
  const drawn: ModelSpec = { ...overhang, nodes: [[0, 0], [4, 1], [4.0000005, 2]] };
  const binding = suggestBinding(drawn, { kind: 'segX', index: 0 }, []);
  const { model } = parametrize({ model: drawn, bindings: [binding], supportChoices: [] });
  for (const L of [4, 5]) {
    expect(resolveModel(model, { values: { L }, supports: {} }).nodes).toEqual([[0, 0], [L, 1], [L + (4.0000005 - 4), 2]]);
  }
});

it('known wrong result: #1927 — a single allowed support replaces the drawn support', () => {
  const { model } = parametrize({ model: overhang, bindings: [], supportChoices: [{ support: 0, types: ['fixed'] }] });
  expect(resolveModel(model, { values: {}, supports: {} }).supports[0]?.type).toBe('fixed');
  expect(overhang.supports[0]?.type).toBe('pinned');
});

it('known wrong result: #1927 — conflicting draws at a support are rejected at authoring', async () => {
  const { lintParams } = await import('../exercise-params');
  expect(lintParams(overhang, { values: {}, supportChoices: [
    { support: 0, types: ['pinned'] }, { support: 0, types: ['fixed'] },
  ] })).not.toHaveLength(0);
});

it.skip('known wrong result: #1927 — forty independently bound spans survive a JSON round trip', () => {
  const model: ModelSpec = {
    nodes: Array.from({ length: 41 }, (_, i) => [i, 0]),
    elements: Array.from({ length: 40 }, (_, i) => [i, i + 1]),
    supports: [{ node: 0, type: 'fixed' }],
  };
  const names = model.elements.map((_, i) => i ? `L${i + 1}` : 'L');
  const bindings = names.map((name, index) => ({
    name, target: { kind: 'segX' as const, index }, range: { min: 1, max: 2, step: 1 },
  }));
  const wire = JSON.parse(JSON.stringify(parametrize({ model, bindings, supportChoices: [] })));
  const values = Object.fromEntries(names.map((name, i) => [name, i % 2 + 1]));
  expect(resolveModel(wire.model, { values, supports: {} }).nodes)
    .toEqual(model.nodes.map((_, i) => [Math.floor(i / 2) * 3 + i % 2, 0]));
});
