import { beforeAll, describe, expect, it } from 'vitest';
import { computeDiagramValueAt, computeElementDiagram, prepareDiagramValueAt } from '../diagrams';
import { computeDiagram3D, evaluateDiagramAt } from '../diagrams-3d';
import { computeDiagramValueAt3DWasm, computeDiagramValueAtWasm, initSolver, solve, solve3D, solvePDelta, solvePDelta3D } from '../wasm-solver';
import type { SolverInput } from '../types';
import type { ElementForces3D, SolverInput3D } from '../types-3d';

const H = 12, N = 300, L = 5, E = 200000, W = 4;
const HEB200 = { id: 1, a: 7.81e-3, iy: 5.696e-5, iz: 2.003e-5, j: 5.9e-7 };
const NO_RELEASES = { releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false };

/** A fixed column with a push H and a compression N at its free top, wind W along it, and a point load at 2 m. */
function spatial(down: boolean): SolverInput3D {
  return {
    nodes: new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: L }]]),
    materials: new Map([[1, { id: 1, e: E, nu: 0.3 }]]), sections: new Map([[1, HEB200]]),
    elements: new Map([[1, { id: 1, type: 'frame', nodeI: down ? 2 : 1, nodeJ: down ? 1 : 2, materialId: 1, sectionId: 1, ...NO_RELEASES }]]),
    supports: new Map([[1, { nodeId: 1, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }]]),
    loads: [
      { type: 'nodal', data: { nodeId: 2, fx: H, fy: 3, fz: -N, mx: 0, my: 0, mz: 0 } },
      { type: 'distributed', data: { elementId: 1, qYI: 0, qYJ: 0, qZI: W, qZJ: W } },
      { type: 'pointOnElement', data: { elementId: 1, a: down ? L - 2 : 2, py: 0, pz: 6 } },
    ],
  } as unknown as SolverInput3D;
}
const planar = (down: boolean, wind: number): SolverInput => ({
  nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 0, z: L }]]),
  materials: new Map([[1, { id: 1, e: E, nu: 0.3 }]]), sections: new Map([[1, { id: 1, a: HEB200.a, iz: HEB200.iy }]]),
  elements: new Map([[1, { id: 1, type: 'frame', nodeI: down ? 2 : 1, nodeJ: down ? 1 : 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }]]),
  supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }]]),
  loads: [{ type: 'nodal', data: { nodeId: 2, fx: H, fz: -N, my: 0 } }, { type: 'distributed', data: { elementId: 1, qI: down ? wind : -wind, qJ: down ? wind : -wind } }],
} as unknown as SolverInput);

beforeAll(async () => { await initSolver(); });

describe('the moment along a member whose ends move, by P-Delta', () => {
  it('in space reaches the moment of the analysis at both ends, drawn either way, here and in the engine', () => {
    for (const down of [false, true]) {
      const run = solvePDelta3D(spatial(down), 50, 1e-10);
      expect(run.converged).toBe(true);
      const f = run.results!.elementForces[0] as ElementForces3D;
      for (const [kind, start, end] of [['momentY', f.myStart, f.myEnd], ['momentZ', f.mzStart, f.mzEnd]] as const) {
        const scale = Math.max(Math.abs(start), Math.abs(end));
        expect(Math.abs(evaluateDiagramAt(f, kind, 0) - start) / scale).toBeLessThan(1e-9);
        expect(Math.abs(evaluateDiagramAt(f, kind, 1) - end) / scale).toBeLessThan(1e-9);
        expect(Math.abs(computeDiagram3D(f, kind).maxAbsValue) / scale).toBeCloseTo(1, 9);
        for (const t of [0, 0.1, 0.4, 0.55, 0.6, 0.9, 1]) expect(evaluateDiagramAt(f, kind, t)).toBeCloseTo(computeDiagramValueAt3DWasm(kind, t, f)!, 9);
      }
    }
  });

  it('is the same moment at the same height, drawn upwards and downwards', () => {
    const [up, down] = [false, true].map((d) => solvePDelta3D(spatial(d), 50, 1e-10).results!.elementForces[0] as ElementForces3D);
    for (const t of [0, 0.2, 0.5, 0.8, 1]) expect(Math.abs(evaluateDiagramAt(down!, 'momentY', 1 - t))).toBeCloseTo(Math.abs(evaluateDiagramAt(up!, 'momentY', t)), 6);
  });

  it('in the plane does the same, with a load along the member and without one', () => {
    for (const down of [false, true]) for (const wind of [W, 0]) {
      const run = solvePDelta(planar(down, wind), 50, 1e-10);
      expect(run.converged).toBe(true);
      const f = run.results!.elementForces[0]!, scale = Math.max(Math.abs(f.mStart), Math.abs(f.mEnd));
      expect(Math.abs(f.mStart - f.mEnd)).toBeGreaterThan(1.1 * Math.abs(f.vStart + f.vEnd) / 2 * L);
      const drawn = computeElementDiagram('moment', f, 0, 0, L, 0), at = prepareDiagramValueAt('moment', f);
      for (const [t, end] of [[0, f.mStart], [1, f.mEnd]] as const) {
        for (const read of [computeDiagramValueAt('moment', t, f), at(t), drawn.points.at(-t)!.value]) expect(Math.abs(read - end) / scale).toBeLessThan(1e-9);
      }
      expect(Math.abs(drawn.maxAbsValue) / scale).toBeCloseTo(1, 9);
      for (const t of [0, 0.25, 0.5, 0.9, 1]) expect(computeDiagramValueAt('moment', t, f)).toBeCloseTo(computeDiagramValueAtWasm('moment', t, f)!, 9);
    }
  });

  it('is left as it was where the analysis is linear, to the last bit', () => {
    const f = solve(planar(false, 0)).elementForces[0]!, g = (solve3D(spatial(false)) as unknown as { elementForces: ElementForces3D[] }).elementForces[0]!;
    expect(computeDiagramValueAt('moment', 1, f)).toBe(f.mStart - f.vStart * L);
    const unloaded = { ...g, distributedLoadsZ: [], pointLoadsZ: [], qZI: 0, qZJ: 0, myEnd: g.myStart + g.vzStart * L * (1 + 1e-9) };
    expect(evaluateDiagramAt(unloaded, 'momentY', 1)).toBe(g.myStart + g.vzStart * L);
  });
});
