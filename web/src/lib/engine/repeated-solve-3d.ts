import type { SolverInput3D } from './types-3d';
import { assertFiniteWire, input3DToWireObject, prepareLoadSession3D, solve3D } from './wasm-solver';
import { structureSessions } from './structure-sessions';

export function repeatedSolve3D() {
  const sessions = structureSessions<ReturnType<typeof prepareLoadSession3D>>();
  let closed = false;
  return {
    solve(input: SolverInput3D) {
      if (closed) throw new Error('Repeated solve has been freed');
      const wire = input3DToWireObject(input);
      assertFiniteWire(wire);
      wire.loads = [];
      const session = sessions.of(JSON.stringify(wire), input.nodes.size, () => prepareLoadSession3D(input));
      try { return session.solve(input.loads); }
      catch (error) {
        if (session.unprepared) return solve3D(input);
        throw error instanceof Error ? error : new Error(String(error));
      }
    },
    free() {
      if (!closed) { closed = true; sessions.free(); }
    },
  };
}
