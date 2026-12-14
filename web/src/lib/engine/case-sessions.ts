import { finiteObjectWire } from './wasm-solver';
import { finishSolve3D } from './solve-finish';

interface NativeSession { solve(loads: unknown): any; free(): void }
export interface CaseEngine {
  LoadSession3D?: new (input: unknown) => NativeSession;
  solve_3d?: ((input: any) => any) | null;
}

/** Whether the engine's session returns, for this structure, what its single solve returns: only with constraints. */
export function sharesStructure(input: { constraints?: unknown }): boolean {
  return Array.isArray(input.constraints) && input.constraints.length > 0;
}

/**
 * The load cases of one structure, solved in a worker on what the engine builds from the
 * structure alone. A structure the session does not take is solved case by case, as `solve3d` does.
 */
export function caseSessions(engine: () => CaseEngine) {
  const open = new Map<number, { base: Record<string, any>; session?: NativeSession | null }>();
  return {
    open(key: number, base: Record<string, any>): void {
      open.set(key, { base });
    },
    close(key: number): void {
      open.get(key)?.session?.free();
      open.delete(key);
    },
    solve(key: number, loads: any[]): any {
      const entry = open.get(key);
      if (!entry) throw new Error('Case session is not open');
      const { LoadSession3D, solve_3d } = engine();
      const input: any = { ...entry.base, loads };
      if (entry.session === undefined) {
        entry.session = null;
        if (LoadSession3D && sharesStructure(entry.base)) {
          try { entry.session = new LoadSession3D(finiteObjectWire({ ...entry.base, loads: [] })); } catch { /* solved case by case */ }
        }
      }
      if (entry.session) return finishSolve3D(entry.session.solve(finiteObjectWire(loads, 'loads')), input);
      if (!solve_3d) throw new Error('Worker not initialized');
      return finishSolve3D(solve_3d(finiteObjectWire(input)), input);
    },
  };
}
