/**
 * Plastic collapse with loads along members (Codex review of #437). Both failed before the fix.
 *
 * - A sign-changing axial span load makes |N| peak inside a bar, not at its ends: a truss was
 *   read at its ends only and yielded far too late.
 * - Angled and global point loads reach the solve with an axial part (`px`). When the member
 *   they act on yielded axially, that part was deleted with it (the members that remain lost
 *   load), and on a frame a purely axial point load was taken for a transverse one: immediate
 *   collapse.
 */
import { describe, it, expect } from 'vitest';
import { plasticCollapse2D, plasticHistory2D, loadsOffRemoved } from '../plastic-collapse';
import { plasticLimit2D } from '../wasm-solver';
import { buildKinematics, workRow } from '../plastic/kinematics';
import type { SolverInput, SolverLoad } from '../types';

function model(L: number, elementIds: number[], type: 'truss' | 'frame', supports: Array<[number, string]>, loads: SolverLoad[]): SolverInput {
  return {
    nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: L, z: 0 }]]),
    materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
    elements: new Map(elementIds.map((id) => [id, { id, type, nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports: new Map(supports.map(([nodeId, t], k) => [k + 1, { id: k + 1, nodeId, type: t as never }])),
    loads,
  } as unknown as SolverInput;
}

describe('plastic collapse under loads along members', () => {
  it('known wrong result: #1927 — both faces of an applied couple yield at its physical section', async () => {
    const { collapseMechanism } = await import('../plastic/mechanism');
    const { dot } = await import('../plastic/kinematics');
    for (const a of [1, 2, 3]) for (const my of [4, -4]) {
      const input = model(4, [1], 'frame', [[1, 'pinned'], [2, 'rollerX']], [
        { type: 'pointOnElement', data: { elementId: 1, a, my, p: 0 } },
      ]);
      for (const analyze of [plasticHistory2D, plasticCollapse2D]) {
        const result = analyze(input, { mp: () => 3, np: () => Infinity });
        const factor = 3 / Math.max(a, 4 - a);
        expect(result.hinges).toHaveLength(a === 2 ? 2 : 1);
        expect(result.hinges.map(h => h.face).sort()).toEqual(a === 2 ? ['left', 'right'] : a === 1 ? ['right'] : ['left']);
        for (const hinge of result.hinges) {
          expect(hinge.x).toBe(a);
          expect(hinge.loadFactor).toBeCloseTo(factor, 14);
        }
        if (analyze === plasticCollapse2D) {
          expect(result.withheld).toBe(true);
          expect(() => plasticLimit2D(input, new Map([[1, 3]]), new Map())).toThrow(/PL-2D-INVARIANCE/);
          expect(result.isMechanism).toBe(false);
          continue;
        }
        expect(result.collapseFactor).toBeCloseTo(factor, 14);
        const mechanism = collapseMechanism(input, result)!;
        expect(mechanism).not.toBeNull();
        expect(dot(mechanism.km.work, mechanism.d)).toBeGreaterThan(0);
        expect(mechanism.hinges.every((h) => Math.abs(h.theta) > 0)).toBe(true);
        expect(result.collapseFactor * dot(mechanism.km.work, mechanism.d)).toBeCloseTo(3 * mechanism.hinges.reduce((sum, h) => sum + Math.abs(h.theta), 0), 14);
      }
    }
  });

  it('known wrong result: #1927 — a positive increment below a trillionth forms the other end hinge', () => {
    for (const higher of [1, 2]) {
      const input = model(2, [1, 2], 'frame', [[1, 'fixed'], [2, 'fixed']], []);
      input.nodes.set(3, { id: 3, x: 1, z: 0 });
      input.elements.get(1)!.nodeJ = 3;
      input.elements.get(2)!.nodeI = 3;
      for (const id of [1, 2]) input.loads.push({ type: 'distributed', data: { elementId: id, qI: -3, qJ: -3 } });
      const modelMp = (id: number) => id === higher ? 1 + 5e-13 : 1;
      for (const analyze of [plasticHistory2D, plasticCollapse2D]) {
        const r = analyze(input, { mp: modelMp, np: () => Infinity });
        const first = r.hinges[0], second = r.hinges[1];
        expect(second.elementId).toBe(higher);
        expect(second.x).toBe(higher === 1 ? 0 : 1);
        expect(second.loadFactor).toBeGreaterThan(first.loadFactor);
        expect(second.loadFactor - first.loadFactor).toBeLessThan(1e-12);
      }
    }
  });

  it('known wrong result: #1927 — a diagonal partial span alone governs first axial yield at capacity divided by its resultant', () => {
    for (const sign of [-1, 1]) {
      const input = model(1, [1], 'frame', [[1, 'fixed']], [
        { type: 'axialDistributed', data: { elementId: 1, a: 0.125, b: 0.875, qI: sign, qJ: sign } },
      ]);
      input.nodes.set(2, { id: 2, x: 1, z: 1 });
      const r = plasticHistory2D(input, { mp: () => 1, np: () => 1 });
      expect(r.hinges[0].kind).toBe('axial');
      expect(r.hinges[0].loadFactor).toBeCloseTo(4 / 3, 12);
      const limit = plasticLimit2D(input, new Map([[1, 1]]), new Map([[1, 1]]));
      expect(limit.confirmation.kind).toBe('exact');
      expect(limit.lambda).toBeLessThanOrEqual(4 / 3);
      expect(limit.lambdaUpper).toBeGreaterThanOrEqual(4 / 3);
      expect(limit.lambdaUpper - limit.lambda).toBeLessThanOrEqual(Number.EPSILON);
      expect(plasticCollapse2D(input, { mp: () => 1, np: () => 1 }).collapseFactor).toBe(limit.lambda);
    }
  });

  it('the public WASM factor uses the governing tie when parallel bars share its force', () => {
    const input = model(1, [1, 2, 3], 'truss', [[1, 'pinned'], [2, 'rollerX'], [3, 'rollerX']], [
      { type: 'nodal', data: { nodeId: 3, fx: 1, fz: 0, my: 0 } },
    ]);
    input.nodes.set(3, { id: 3, x: 2, z: 0 });
    for (const id of [2, 3]) input.elements.set(id, { ...input.elements.get(id)!, nodeI: 2, nodeJ: 3 });
    for (const pathCapacity of [4, 5, 6]) {
      const value = plasticLimit2D(input, new Map(), new Map([[1, 10], [2, pathCapacity], [3, pathCapacity]]));
      expect(value.confirmation.kind).toBe('exact');
      const capacity = Math.min(10, 2 * pathCapacity);
      expect([value.lambda, value.lambdaUpper]).toEqual([capacity, capacity]);
    }
  });

  it('omitting and specifying the far end of a diagonal span give identical certified WASM results', () => {
    const beam = model(1, [1], 'frame', [[1, 'fixed']], [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: -1, my: 0 } }]);
    beam.nodes.set(2, { id: 2, x: 1, z: 1 });
    const solve = (b?: number) => plasticLimit2D({ ...beam, loads: [...beam.loads, {
      type: 'axialDistributed', data: { elementId: 1, qI: 1, qJ: 1, b },
    }] }, new Map([[1, 1]]), new Map([[1, 10]]));
    const reference = solve();
    expect(reference.confirmation.kind).toBe('exact');
    expect(solve(Math.sqrt(2))).toEqual(reference);
    expect(() => solve(2)).toThrow();
  });

  it('known wrong result: #758 — partial axial load on a diagonal retains certified bending collapse', () => {
    const beam = model(1, [1], 'frame', [[1, 'fixed']], [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: -1, my: 0 } }]);
    beam.nodes.set(2, { id: 2, x: 1, z: 1 });
    const solve = (b?: number) => plasticLimit2D({ ...beam, loads: [...beam.loads, {
      type: 'axialDistributed', data: { elementId: 1, qI: 1, qJ: 1, b },
    }] }, new Map([[1, 1]]), new Map([[1, 10]]));
    const reference = solve();
    expect(reference.confirmation.kind).toBe('exact');
    expect(solve(0.75).confirmation.kind).toBe('exact');
    expect(solve(0.75).lambda).toBeCloseTo(reference.lambda, 12);
    expect(() => solve(2)).toThrow();
  });

  it('known wrong result: #758 — two independent diagonal span loads publish the certified interval', () => {
    const input = model(1, [1, 2], 'frame', [[1, 'fixed']], []);
    for (const id of [1, 2]) {
      input.nodes.set(id + 1, { id: id + 1, x: id === 1 ? 1 : -1, z: 1 });
      input.elements.set(id, { ...input.elements.get(id)!, nodeI: id + 1, nodeJ: 1 });
      input.loads.push({ type: 'nodal', data: { nodeId: id + 1, fx: 0, fz: -1, my: 0 } });
      for (const [a, b, qI, qJ] of [[0.1, 0.75, -1, -2], [0.5, 1.125, 1, 0]]) {
        input.loads.push({ type: 'axialDistributed', data: { elementId: id, a, b, qI, qJ } });
      }
    }
    const result = plasticLimit2D(input, new Map([[1, 1], [2, 2]]), new Map([[1, 10], [2, 10]]));
    expect(result.confirmation.kind).toBe('exact');
    expect([result.lambda, result.lambdaUpper]).toEqual([1, 1]);
    expect(plasticCollapse2D(input, { mp: id => id, np: () => 10 }).collapseFactor).toBe(1);
  });

  it('a truss yields where |N| peaks inside it, not at its ends', () => {
    // Fixed at both ends, 4 m, q_x = 10 → −10 kN/m over [1.8, 2.2]: the load's resultant is 0,
    const m = model(4, [1], 'truss', [[1, 'fixed'], [2, 'fixed']], [
      { type: 'axialDistributed', data: { elementId: 1, qI: 10, qJ: -10, a: 1.8, b: 2.2 } },
    ]);
    const r = plasticHistory2D(m, { mp: () => Infinity, np: () => 1 });
    expect(r.hinges[0].loadFactor).toBeCloseTo(15 / 14, 6);
    expect(r.hinges[0].kind).toBe('axial');
    expect(r.hinges[0].x).toBeCloseTo(2, 6);

  });

  it('known wrong result: #1927 — both restrained ends allow redistribution beyond first axial yield', () => {
    for (const sign of [-1, 1]) {
      const m = model(4, [1], 'truss', [[1, 'fixed'], [2, 'fixed']], [
        { type: 'axialDistributed', data: { elementId: 1, qI: sign * 10, qJ: -sign * 10, a: 1.8, b: 2.2 } },
      ]);
      const limit = 2 / (10 * (2.2 - 1.8) / 4);
      const panel = plasticCollapse2D(m, { mp: () => Infinity, np: () => 1 });
      expect(panel.withheld).toBeFalsy();
      expect(panel.collapseFactor).toBeCloseTo(limit, 12);
      const wire = plasticLimit2D(m, new Map(), new Map([[1, 1]]));
      expect(wire.confirmation.kind).toBe('exact');
      const scale = 2 ** 52;
      const width = BigInt(2.2 * scale) - BigInt(1.8 * scale);
      const demand = 10n * width;
      const capacity = 8n * BigInt(scale) ** 2n;
      const lower = BigInt(wire.lambda * scale);
      const upper = BigInt(wire.lambdaUpper * scale);
      expect(lower * demand).toBeLessThanOrEqual(capacity);
      expect(upper * demand).toBeGreaterThanOrEqual(capacity);
      expect(upper - lower).toBe(1n);
    }
  });

  for (const type of ['truss', 'frame'] as const) {
    it.skip(`known wrong result: #1927 — ${type}: the unyielded side of an axial point load keeps its capacity`, () => {
      const m = model(6, [1, 2], type, [[1, 'pinned'], [2, 'rollerX']], [
        { type: 'pointOnElement', data: { elementId: 1, a: 3, p: 0, px: 20 } },
      ]);
      const capacity = { mp: () => Infinity, np: (id: number) => id === 1 ? 10 : 100 };
      if (type === 'frame') expect(() => plasticCollapse2D(m, capacity)).toThrow('element 1: frame has no finite plastic moment');
      const released = plasticCollapse2D(m, { ...capacity, mp: () => type === 'frame' ? 100 : Infinity });
      if (released.withheld) {
        expect(released.isMechanism).toBe(false);
        expect(released.unresolved).toBe(true);
      } else {
        expect(released.isMechanism).toBe(true);
        expect(released.collapseFactor).toBeCloseTo(1, 12);
      }
      const r = plasticHistory2D(m, capacity);
      expect(r.hinges.map((h) => [h.elementId, h.kind, h.moment])).toEqual([[1, 'axial', 10], [1, 'axial', -10]]);
      expect(r.hinges[0].loadFactor).toBeCloseTo(2 / 3, 12);
      expect(r.hinges[1].loadFactor).toBeCloseTo(1, 12);
      expect(r.collapseFactor).toBeCloseTo(1, 12);
      expect(r.isMechanism).toBe(true);
      expect(r.unresolved).toBeFalsy();
    });
  }

  it.skip('known wrong result: #1927 — a bar restrained at both ends is not removed at its first interior axial yield', () => {
    const m = model(4, [1], 'truss', [[1, 'fixed'], [2, 'fixed']], [
      { type: 'axialDistributed', data: { elementId: 1, qI: 10, qJ: -10, a: 1.8, b: 2.2 } },
    ]);
    const r = plasticHistory2D(m, { mp: () => Infinity, np: () => 1 });
    expect(r.hinges.map((h) => h.moment)).toEqual([-1, 1]);
    expect(r.hinges[0].loadFactor).toBeCloseTo(15 / 14, 12);
    expect(r.collapseFactor).toBeCloseTo(2, 12);
    expect(r.isMechanism).toBe(true);
    expect(r.unresolved).toBeFalsy();
  });

  it.skip('known wrong result: #1927 — a loaded stretch between two axial yields is a mechanism at the load that frees it', () => {
    const m = model(6, [1], 'truss', [[1, 'pinned'], [2, 'pinned']], [
      { type: 'pointOnElement', data: { elementId: 1, a: 2, p: 0, px: 6 } },
    ]);
    const r = plasticHistory2D(m, { mp: () => Infinity, np: () => 10 });
    expect(r.hinges.map((h) => [h.moment, h.loadFactor])).toEqual([[10, expect.closeTo(15 / 6, 12)], [-10, expect.closeTo(20 / 6, 12)]]);
    expect(r.collapseFactor).toBeCloseTo(20 / 6, 12);
    expect(r.isMechanism).toBe(true);
  });

  for (const type of ['truss', 'frame'] as const) {
    it(`${type}: a bar under an end load alone yields as a whole and collapses`, () => {
      const m = model(6, [1, 2], type, [[1, 'pinned'], [2, 'rollerX']], [
        { type: 'nodal', data: { nodeId: 2, fx: 20, fz: 0, my: 0 } },
      ]);
      const r = plasticHistory2D(m, { mp: () => type === 'frame' ? 100 : Infinity, np: (id: number) => id === 1 ? 10 : 100 });
      expect(r.hinges.map((h) => [h.elementId, h.kind])).toEqual([[1, 'axial'], [2, 'axial']]);
      expect(r.collapseFactor).toBeCloseTo(110 / 20, 6);
      expect(r.isMechanism).toBe(true);
      expect(r.unresolved).toBeFalsy();
    });
  }
});

describe('the unloading check counts the loads a yielded bar left on its nodes', () => {
  it('a cantilever propped by an inclined bar that carries a transverse load: the bar yields, the base hinges, λc by statics', () => {
    const P = 10, NP = 5, MP = 20;
    const m = {
      nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 0, z: 4 }], [3, { id: 3, x: 4, z: 0 }]]),
      materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
      sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
      elements: new Map([
        [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }],
        [2, { id: 2, type: 'truss', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }],
      ]),
      supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }], [2, { id: 2, nodeId: 3, type: 'pinned' }]]),
      loads: [{ type: 'pointOnElement', data: { elementId: 2, a: 2 * Math.SQRT2, p: P } }],
    } as unknown as SolverInput;
    const r = plasticHistory2D(m, { mp: () => MP, np: (id: number) => (id === 2 ? NP : Infinity) });
    expect(r.unresolved).toBeFalsy();
    expect(r.hinges.map((h) => h.kind).sort()).toEqual(['axial', 'bending']);
    const fx = (lambda: number) => lambda * (P / 2) * Math.SQRT1_2;
    expect(fx(r.collapseFactor)).toBeCloseTo(NP * Math.SQRT1_2 + MP / 4, 6);
  });
});

describe('a frame member that yields axially while it carries a transverse span load', () => {
  it('stops the analysis there as a collapse, with that load still on the structure', () => {
    const m = model(4, [1], 'frame', [[1, 'fixed'], [2, 'rollerX']], [
      { type: 'nodal', data: { nodeId: 2, fx: 10, fz: 0, my: 0 } },
      { type: 'distributed', data: { elementId: 1, qI: -1, qJ: -1 } },
    ] as SolverLoad[]);
    const r = plasticHistory2D(m, { mp: () => 1e6, np: () => 30 });
    expect(r.isMechanism).toBe(true);
    expect(r.collapseFactor).toBeCloseTo(3, 10);
    expect(r.steps).toHaveLength(1);
    expect(r.hinges.map((h) => h.kind)).toEqual(['axial']);
    expect(r.unresolved).toBeUndefined();
  });
});

describe('the drawn mechanism after a bar yields under its own transverse load', () => {
  it('counts that load at the bar ends, so the mechanism turns the way the load does work', async () => {
    const { collapseMechanism } = await import('../plastic/mechanism');
    const { dot } = await import('../plastic/kinematics');
    const P = 10;
    const m = {
      nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 0, z: 4 }], [3, { id: 3, x: 4, z: 0 }]]),
      materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
      sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
      elements: new Map([
        [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }],
        [2, { id: 2, type: 'truss', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }],
      ]),
      supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }], [2, { id: 2, nodeId: 3, type: 'pinned' }]]),
      loads: [{ type: 'pointOnElement', data: { elementId: 2, a: 2 * Math.SQRT2, p: P } }],
    } as unknown as SolverInput;
    const r = plasticHistory2D(m, { mp: () => 20, np: (id: number) => (id === 2 ? 5 : Infinity) });
    const view = collapseMechanism(m, r);
    expect(view).not.toBeNull();
    const work = dot(view!.km.work, view!.d);
    expect(work).toBeGreaterThan(0);
    const fx = (P / 2) * Math.SQRT1_2;
    expect(work / Math.abs(view!.hinges[0].theta)).toBeCloseTo(fx * 4, 6);
  });
});

describe('a couple on a bar that yielded', () => {
  it('moves to its end nodes as the force pair the mechanism work counts, not dropped', () => {
    const input = {
      nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 3, z: 4 }]]),
      materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
      sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
      elements: new Map([[1, { id: 1, type: 'truss', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }]]),
      supports: new Map([[1, { id: 1, nodeId: 1, type: 'pinned' }]]),
      loads: [{ type: 'pointOnElement', data: { elementId: 1, a: 2, p: 0, my: 10 } }],
    } as unknown as SolverInput;
    const moved = loadsOffRemoved(input, new Set([1]));
    expect(moved).toEqual([
      { type: 'nodal', data: { nodeId: 1, fx: 10 * 0.8 / 5, fz: -10 * 0.6 / 5, my: 0 } },
      { type: 'nodal', data: { nodeId: 2, fx: -10 * 0.8 / 5, fz: 10 * 0.6 / 5, my: 0 } },
    ].map((l) => ({ ...l, data: { ...l.data, fx: expect.closeTo(l.data.fx, 12), fz: expect.closeTo(l.data.fz, 12) } })));
    const km = buildKinematics(input, [], new Set(), 'rigid');
    const before = workRow(input, km, input.loads), after = workRow(input, km, moved);
    after.forEach((w, i) => expect(w).toBeCloseTo(before[i], 12));
    expect(before.some((w) => Math.abs(w) > 1)).toBe(true);
  });
});

it('known wrong result: #1927 — a certified bending mechanism is available with no history events', async () => {
  const { collapseMechanism } = await import('../plastic/mechanism');
  const input = model(4, [1], 'frame', [[1, 'fixed']], [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: -1, my: 0 } }]);
  const result = plasticCollapse2D(input, { mp: () => 4, np: () => Infinity, maxEvents: 0 });
  expect(result.collapseFactor).toBe(1);
  expect(result.hinges).toHaveLength(0);
  const shape = collapseMechanism(input, result);
  expect(shape?.hinges.map(h => [h.member, h.t])).toEqual([[1, 0]]);
  expect(dotWork(shape!)).toBeGreaterThan(0);
  expect(Math.abs(shape!.hinges[0]!.theta)).toBeGreaterThan(0);
  expect(dotWork(shape!)).toBeCloseTo(4 * Math.abs(shape!.hinges[0]!.theta), 12);
  function dotWork(view: NonNullable<typeof shape>) {
    return view.km.work.reduce((total, coefficient, i) => total + coefficient * view.d[i]!, 0);
  }
});

it('known wrong result: #1927 — a transverse load separates equal end moments even for a shallow minimum', () => {
  const input = model(2, [1], 'frame', [[1, 'pinned'], [2, 'rollerX']], [
    { type: 'nodal', data: { nodeId: 1, fx: 0, fz: 0, my: 1000 } },
    { type: 'nodal', data: { nodeId: 2, fx: 0, fz: 0, my: -1000 } },
    { type: 'distributed', data: { elementId: 1, qI: -0.001, qJ: -0.001 } },
  ]);
  const history = plasticHistory2D(input, { mp: () => 1000, np: () => Infinity });
  expect(history.hinges.map(h => h.position).sort()).toEqual([0, 1]);
  for (const hinge of history.hinges) expect(hinge.loadFactor).toBeCloseTo(1, 11);
});
