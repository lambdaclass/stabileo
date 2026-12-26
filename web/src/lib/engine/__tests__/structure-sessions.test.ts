import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as wasm from '../wasm-solver';
import * as native from '../../wasm/dedaliano_engine.js';
import { sessionsKept, structureSessions } from '../structure-sessions';
import { nonlinearWorkerSession } from '../nonlinear-worker-session';
import { modelStore, uiStore } from '../../store';

const session = () => ({ free: vi.fn() });

describe('the structures kept factorized', () => {
  it('opens each once, lets the least used go first, and frees every one once', () => {
    const s = structureSessions<ReturnType<typeof session>>(), opened: Record<string, ReturnType<typeof session>> = {};
    const of = (k: string) => s.of(k, 4000, () => (opened[k] = session()));
    expect(sessionsKept(4000)).toBe(3);
    const a = of('a'); of('b'); of('c');
    expect(of('a')).toBe(a);
    of('d');
    expect(opened.b!.free).toHaveBeenCalledOnce();
    expect(a.free).not.toHaveBeenCalled();
    expect(s.size).toBe(3);
    s.free(); s.free();
    for (const x of Object.values(opened)) expect(x.free).toHaveBeenCalledOnce();
  });

  it('keeps nothing of a structure that could not be opened, and frees the rest when one refuses to', () => {
    const s = structureSessions<{ free(): void }>(), ok = session();
    expect(() => s.of('x', 10, () => { throw new Error('no'); })).toThrow('no');
    expect(s.size).toBe(0);
    s.of('bad', 10, () => ({ free() { throw new Error('native'); } }));
    s.of('ok', 10, () => ok);
    expect(() => s.free()).toThrow('native');
    expect(ok.free).toHaveBeenCalledOnce();
  });

  it('keeps fewer of a larger structure: the whole one and one without its slack members, or a single one when it is very large', () => {
    expect([10, 2000, 2700, 6000, 20_000, 1e6].map(sessionsKept)).toEqual([6, 6, 4, 2, 2, 1]);
  });

  it('are counted by the model\'s own size in a worker too', () => {
    let open = 0, most = 0;
    class LoadSession3D { constructor() { most = Math.max(most, ++open); } solve() { return { displacements: [], reactions: [], elementForces: [] }; } free() { open--; } }
    const run = nonlinearWorkerSession({ LoadSession3D, solve_3d: () => { throw new Error('not prepared'); } });
    const nodes = new Map(Array.from({ length: 6000 }, (_, i) => [i + 1, { id: i + 1, x: i, y: 0, z: 0 }])), none = new Map();
    for (let k = 1; k <= 5; k++) run.solve({ kind: 'linear', reuse: true, input: wasm.input3DToWireObject({ nodes, materials: new Map([[1, { id: 1, e: 1000 * k, nu: 0.3 }]]), sections: none, elements: none, supports: none, loads: [] }) });
    expect(most).toBe(2);
    run.free();
    expect(open).toBe(0);
  });
});

describe('a braced frame with rigid links and tension-only braces', () => {
  beforeAll(wasm.initSolver);
  afterEach(() => { vi.restoreAllMocks(); wasm.setPreparedLoadSessionsEnabled(true); modelStore.clear(); });

  it('gives the bits of solving every pass on its own, with one factorization per set of working braces', () => {
    modelStore.clear(); uiStore.analysisMode = 'pro';
    const n = [0, 4, 8].map((x) => [0, 3].map((z) => modelStore.addNode(x, 0, z)));
    for (const [foot, head] of n) { modelStore.addSupport(foot!, 'fixed3d'); modelStore.addElement(foot!, head!, 'frame'); }
    modelStore.addElement(n[0]![1]!, n[1]![1]!, 'frame');
    for (const [a, b] of [[n[0]![0]!, n[1]![1]!], [n[1]![0]!, n[0]![1]!]]) modelStore.updateElement(modelStore.addElement(a!, b!, 'truss'), { behaviour: 'tensionOnly' });
    modelStore.model.constraints = [{ type: 'rigidLink', masterNode: n[1]![1]!, slaveNode: n[2]![1]! }] as never;
    const [one, two] = modelStore.model.loadCases;
    modelStore.addNodalLoad3D(n[0]![1]!, 20, 1, -5, 0, 0, 0, one!.id);
    modelStore.addNodalLoad3D(n[2]![1]!, -12, 0.5, -3, 0, 0, 0, two!.id);
    modelStore.model.combinations = [1.2, 1.4, -1, 0.9].map((f, k) => ({ id: k + 1, name: `C${k}`, factors: [{ caseId: one!.id, factor: f }, { caseId: two!.id, factor: k % 2 ? 1.6 : 0.3 }] }));
    const bits = (v: unknown) => JSON.stringify(v, (key, x) => (key === 'timings' ? undefined : x instanceof Map ? [...x] : x));
    wasm.setPreparedLoadSessionsEnabled(false);
    const alone = modelStore.solveCombinations3D(false, false, true);
    if (!alone || typeof alone === 'string') throw new Error(String(alone));
    expect([...alone.perCombo.values()].every((r) => r.nonlinear!.converged && r.nonlinear!.slack.length === 1)).toBe(true);
    wasm.setPreparedLoadSessionsEnabled(true);
    const solve = vi.spyOn(native.LoadSession3D.prototype, 'solve'), free = vi.spyOn(native.LoadSession3D.prototype, 'free');
    expect(bits(modelStore.solveCombinations3D(false, false, true))).toBe(bits(alone));
    expect(solve.mock.calls.length).toBeGreaterThanOrEqual(12);
    expect(free.mock.calls.length, 'at most the four sets two braces can be in').toBeLessThanOrEqual(4);
  });
});
