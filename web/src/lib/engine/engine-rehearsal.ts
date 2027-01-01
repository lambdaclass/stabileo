import type { SolverInput3D } from './types-3d';
import { input3DToWireObject } from './wasm-solver';

/**
 * V8 compiles the bridge from the engine to each kind of JavaScript import after 1000 calls, and
 * every worker of the page shares it. Workers on the same work reach that count together, and the
 * crash of the page on its first solve (SIGILL, Apple Silicon) fits one running a bridge another is
 * still writing. One worker therefore passes the count for every kind on its own, before any work
 * is shared out. `engine-rehearsal.test.ts` holds the margin.
 */
const TIMES = 150;

/** A cantilever of `nodes` nodes under one load, as the engine takes it. */
export function cantileverWire(nodes: number): Record<string, unknown> {
  const input: SolverInput3D = {
    nodes: new Map(Array.from({ length: nodes }, (_, i) => [i + 1, { id: i + 1, x: i, y: 0, z: 0 }])),
    materials: new Map([[1, { id: 1, e: 2e8, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iy: 1e-5, iz: 1e-5, j: 1e-5 }]]),
    elements: new Map(Array.from({ length: nodes - 1 }, (_, i) => [i + 1, {
      id: i + 1, nodeI: i + 1, nodeJ: i + 2, type: 'frame', materialId: 1, sectionId: 1,
      releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
    }])),
    supports: new Map([[1, { nodeId: 1, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }]]),
    loads: [{ type: 'nodal', data: { nodeId: nodes, fx: 0, fy: 0, fz: -1, mx: 0, my: 0, mz: 0 } }],
  };
  return input3DToWireObject(input);
}

export function rehearse(solve: (wire: unknown) => unknown): void {
  const wire = cantileverWire(2);
  for (let k = 0; k < TIMES; k++) solve(wire);
}
