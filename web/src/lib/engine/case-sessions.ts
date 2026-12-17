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
  let warned = false;
  function close(key: number): void {
    const entry = open.get(key);
    open.delete(key);
    try { entry?.session?.free(); }
    catch { console.warn('Could not free a closed 3D load session'); }
  }
  return {
    open(key: number, base: Record<string, any>): void {
      if (open.has(key)) close(key);
      open.set(key, { base });
    },
    close,
    solve(key: number, loads: any[]): any {
      const entry = open.get(key);
      if (!entry) throw new Error('Case session is not open');
      const { LoadSession3D, solve_3d } = engine();
      const input: any = { ...entry.base, loads };
      if (entry.session === undefined) {
        entry.session = null;
        if (sharesStructure(entry.base)) {
          if (LoadSession3D) {
            const structure = finiteObjectWire({ ...entry.base, loads: [] });
            try { entry.session = new LoadSession3D(structure); } catch { /* use the single solver below */ }
          }
          if (!entry.session && !warned) {
            warned = true;
            console.warn('3D load session unavailable, solving cases individually');
          }
        }
      }
      if (entry.session) return finishSolve3D(entry.session.solve(finiteObjectWire(loads, 'loads')), input);
      if (!solve_3d) throw new Error('Worker not initialized');
      return finishSolve3D(solve_3d(finiteObjectWire(input)), input);
    },
  };
}
