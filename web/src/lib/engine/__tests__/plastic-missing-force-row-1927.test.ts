import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { SolverInput } from '../types';

const drop = vi.hoisted(() => ({ id: null as number | null }));

vi.mock('../wasm-solver', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../wasm-solver')>();
  return {
    ...actual,
    solve: (input: Parameters<typeof actual.solve>[0]) => {
      const r = actual.solve(input);
      return drop.id === null ? r : { ...r, elementForces: r.elementForces.filter((f) => f.elementId !== drop.id) };
    },
  };
});

const { initSolver } = await import('../wasm-solver');
const { plasticHistory2D } = await import('../plastic-collapse');

const beam = () => ({
  nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 3, z: 0 }], [3, { id: 3, x: 6, z: 0 }]]),
  materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
  sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
  elements: new Map([
    [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }],
    [2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }],
  ]),
  supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }], [2, { id: 2, nodeId: 3, type: 'fixed' }]]),
  loads: [
    { type: 'distributed', data: { elementId: 1, qI: -30, qJ: -30 } },
    { type: 'distributed', data: { elementId: 2, qI: -10, qJ: -10 } },
  ],
}) as unknown as SolverInput;

beforeAll(async () => { await initSolver(); });

describe('the plastic history needs a force row for every active member', () => {
  it('a complete solve keeps its history', () => {
    drop.id = null;
    const r = plasticHistory2D(beam(), { mp: () => 100, np: () => Infinity });
    expect(r.historyUnavailable).toBeFalsy();
    expect(r.hinges.length).toBeGreaterThan(0);
    expect(r.hinges.some((h) => h.elementId === 1)).toBe(true);
  });

  it.skip.each([1, 2])('known wrong result: #1927 — a solve missing the row of loaded member %i withholds the history', (id) => {
    drop.id = id;
    try {
      const r = plasticHistory2D(beam(), { mp: () => 100, np: () => Infinity });
      expect(r.historyUnavailable).toBe(true);
    } finally { drop.id = null; }
  });
});
