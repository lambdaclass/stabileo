import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as native from '../../wasm/dedaliano_engine.js';
import { initSolver } from '../wasm-solver';
import { finishSolve3D } from '../solve-finish';
import { caseSessions, type CaseEngine } from '../case-sessions';
import { destroyPool, setWorkerFactoryForTests, solveParallel, additionalCaseWorkers, type WorkerLike } from '../solver-pool';

const push = (nodeId: number, fx: number, fy: number, fz: number) => ({ type: 'nodal', data: { nodeId, fx, fy, fz, mx: 0, my: 0, mz: 0 } });
const LOADS = [
  [push(2, 1.3, 0.2, -7.1)],
  [push(4, -0.4, 2.9, 0.6), push(2, 0, 0, -3.3)],
  [push(2, 5.7, -1.1, -0.9)],
  [push(4, 0.9, 0.4, -2.2)],
  [push(2, -3.1, 0.7, 1.4)],
];
function columns(tied: boolean) {
  return {
    nodes: { 1: { id: 1, x: 0, y: 0, z: 0 }, 2: { id: 2, x: 0, y: 0, z: 3 }, 3: { id: 3, x: 4, y: 0, z: 0 }, 4: { id: 4, x: 4, y: 0, z: 3 } },
    elements: {
      1: { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 },
      2: { id: 2, type: 'frame', nodeI: 3, nodeJ: 4, materialId: 1, sectionId: 1 },
    },
    materials: { 1: { id: 1, e: 200000, nu: 0.3 } },
    sections: { 1: { id: 1, a: 0.01, iy: 0.0001, iz: 0.0002, j: 0.00001 } },
    supports: {
      1: { nodeId: 1, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true },
      2: { nodeId: 3, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true },
    },
    constraints: tied ? [{ type: 'rigidLink', masterNode: 2, slaveNode: 4 }] : [],
    loads: [] as any[],
  };
}
const alone = (base: ReturnType<typeof columns>, loads: any[]) => {
  const input = { ...base, loads };
  return JSON.stringify(finishSolve3D(native.solve_3d(structuredClone(input)), input));
};

let sessionsBuilt = 0, sessionsFreed = 0;
const counting: CaseEngine = {
  LoadSession3D: class {
    private readonly session: InstanceType<typeof native.LoadSession3D>;
    constructor(input: unknown) { sessionsBuilt++; this.session = new native.LoadSession3D(input); }
    solve(loads: unknown) { return this.session.solve(loads); }
    free() { sessionsFreed++; this.session.free(); }
  },
  solve_3d: native.solve_3d,
};

beforeAll(initSolver);
beforeEach(() => { sessionsBuilt = 0; sessionsFreed = 0; });

describe('the cases of one structure in a worker', () => {
  it('a tied structure is built once and each case has the bytes of its own solve', () => {
    const base = columns(true);
    const cases = caseSessions(() => counting);
    cases.open(7, base);
    for (const loads of LOADS) {
      const solved = JSON.stringify(cases.solve(7, loads));
      expect(solved).toBe(alone(base, loads));
      expect(JSON.parse(solved).displacements.some((d: { ux: number }) => d.ux !== 0)).toBe(true);
    }
    expect(sessionsBuilt).toBe(1);
    cases.close(7);
    expect(sessionsFreed).toBe(1);
    expect(() => cases.solve(7, LOADS[0]!)).toThrow('Case session is not open');
  });

  it('a structure without constraints is solved case by case', () => {
    const base = columns(false);
    const cases = caseSessions(() => counting);
    cases.open(1, base);
    for (const loads of LOADS) expect(JSON.stringify(cases.solve(1, loads))).toBe(alone(base, loads));
    expect(sessionsBuilt).toBe(0);
  });

  it('a structure the session refuses is solved case by case', () => {
    const base = columns(true);
    let asked = 0;
    const cases = caseSessions(() => ({ LoadSession3D: class { constructor() { asked++; throw new Error('refused'); } solve() { return null; } free() {} }, solve_3d: native.solve_3d }));
    cases.open(1, base);
    for (const loads of LOADS) expect(JSON.stringify(cases.solve(1, loads))).toBe(alone(base, loads));
    expect(asked).toBe(1);
  });

  it('releases a replaced key and forgets a session even if its destructor throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let freed = 0;
    const cases = caseSessions(() => ({ LoadSession3D: class {
      solve() { throw new Error('broken solve'); }
      free() { freed++; throw new Error('broken destructor'); }
    } }));
    try {
      for (let i = 0; i < 2; i++) {
        cases.open(1, columns(true));
        expect(() => cases.solve(1, LOADS[0]!)).toThrow('broken solve');
      }
      cases.close(1);
      expect(freed).toBe(2);
      expect(() => cases.solve(1, LOADS[0]!)).toThrow('Case session is not open');
    } finally { warn.mockRestore(); }
  });

  it('a load that is not a number is refused as the single solve refuses it', () => {
    const cases = caseSessions(() => counting);
    cases.open(1, columns(true));
    expect(() => cases.solve(1, [push(2, Number.NaN, 0, 0)])).toThrow(/loads\[0\]/);
  });
});

describe('more workers for the cases left', () => {
  it('limits extra sessions to the cases the original worker cannot finish before a new result', () => {
    expect(additionalCaseWorkers(4000, 300, 13)).toBe(0);
    expect(additionalCaseWorkers(4000, 300, 14)).toBe(1);
    expect(additionalCaseWorkers(400, 200, 2)).toBe(0);
    expect(additionalCaseWorkers(400, 200, 28)).toBe(26);
    expect(additionalCaseWorkers(100, 200, 3)).toBe(2);
    expect(additionalCaseWorkers(400, 0, 4)).toBe(0);
  });
});

describe('the pool on the cases of one tied structure', () => {
  let log: Array<{ worker: number; type: string; key?: number }> = [];
  let firstCaseMs = 0, laterCaseMs = 0, failOn = -1;

  class SessionWorker implements WorkerLike {
    onmessage: ((e: MessageEvent) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    private readonly cases = caseSessions(() => counting);
    private solved = 0;
    constructor(private readonly index: number) {}
    postMessage(raw: any): void {
      const msg = structuredClone(raw);
      const reply = (data: unknown, after = 0) => setTimeout(() => this.onmessage?.({ data: structuredClone(data) } as MessageEvent), after);
      if (msg.type === 'init') { reply({ type: 'ready' }); return; }
      if (!msg.warmUp) log.push({ worker: this.index, type: msg.type, key: msg.key });
      if (msg.type === 'session3d-open') { this.cases.open(msg.key, msg.input); return; }
      if (msg.type === 'session3d-close') { this.cases.close(msg.key); return; }
      if (msg.type === 'solve3d') { reply({ type: 'result', id: msg.id, result: finishSolve3D(native.solve_3d(msg.input), msg.input) }); return; }
      if (msg.type !== 'solve3d-case') throw new Error(`Unexpected job ${msg.type}`);
      if (log.filter((entry) => entry.type === 'solve3d-case').length - 1 === failOn) { reply({ type: 'result', id: msg.id, error: 'case failed' }); return; }
      reply({ type: 'result', id: msg.id, result: this.cases.solve(msg.key, msg.input) }, this.solved++ === 0 ? firstCaseMs : laterCaseMs);
    }
    terminate(): void {}
  }

  const dispatch = (tied: boolean) => {
    const base = columns(tied);
    return { base, cases: LOADS.map((loads, id) => ({ id, input: { ...base, loads } })) };
  };

  beforeEach(() => {
    log = []; failOn = -1;
    let made = 0;
    setWorkerFactoryForTests(() => new SessionWorker(made++));
  });
  afterEach(() => { destroyPool(); setWorkerFactoryForTests(null); });

  it.each([[183, 5], [4095, 5], [8192, 3]])('dispatches %i nodes and %i cases independently', async (nodes, count) => {
    const { base, cases } = dispatch(true);
    const results = await solveParallel(cases.slice(0, count), nodes);
    for (const [id, loads] of LOADS.slice(0, count).entries()) expect(JSON.stringify(results.get(id))).toBe(alone(base, loads));
    expect(new Set(log.map(entry => entry.type))).toEqual(new Set(['solve3d']));
    expect(sessionsBuilt).toBe(0);
  });

  it('one worker solves them all when the structure costs more than the cases left', async () => {
    firstCaseMs = 120; laterCaseMs = 2;
    const { base, cases } = dispatch(true);
    const results = await solveParallel(cases, 8192);
    for (const [id, loads] of LOADS.entries()) expect(JSON.stringify(results.get(id))).toBe(alone(base, loads));
    const key = log[0]!.key;
    expect(log.map((entry) => entry.type)).toEqual(['session3d-open', ...LOADS.map(() => 'solve3d-case'), 'session3d-close']);
    expect(new Set(log.map((entry) => entry.worker)).size).toBe(1);
    expect(log.every((entry) => entry.key === key)).toBe(true);
    expect([sessionsBuilt, sessionsFreed]).toEqual([1, 1]);
  });

  it('the other workers join when the cases left cost more than the structure', async () => {
    firstCaseMs = 30; laterCaseMs = 30;
    const { base, cases } = dispatch(true);
    const results = await solveParallel(cases, 8192);
    for (const [id, loads] of LOADS.entries()) expect(JSON.stringify(results.get(id))).toBe(alone(base, loads));
    const solved = log.filter((entry) => entry.type === 'solve3d-case');
    expect(solved).toHaveLength(LOADS.length);
    expect(solved.slice(0, 2).map((entry) => entry.worker)).toEqual([solved[0]!.worker, solved[0]!.worker]);
    expect(new Set(solved.map((entry) => entry.worker)).size).toBeGreaterThan(1);
    const opened = log.filter((entry) => entry.type === 'session3d-open').map((entry) => entry.worker);
    expect(log.filter((entry) => entry.type === 'session3d-close').map((entry) => entry.worker).sort()).toEqual([...opened].sort());
    expect(sessionsFreed).toBe(sessionsBuilt);
  });

  it('names an uncloneable field when opening the common structure', async () => {
    const { cases } = dispatch(true);
    const invalid = () => 1;
    for (const c of cases) Object.assign(c.input, { invalid });
    await expect(solveParallel(cases, 8192)).rejects.toThrow(/structured-cloneable at .*invalid/);
    expect(sessionsBuilt).toBe(0);
  });

  it('a failed case rejects the dispatch and closes what it opened', async () => {
    firstCaseMs = 1; laterCaseMs = 1; failOn = 1;
    await expect(solveParallel(dispatch(true).cases, 8192)).rejects.toThrow('case failed');
    expect(log.filter((entry) => entry.type === 'solve3d-case')).toHaveLength(2);
    expect(log.at(-1)!.type).toBe('session3d-close');
    expect(sessionsFreed).toBe(sessionsBuilt);
  });

  it('cases without constraints are dispatched as before', async () => {
    const { base, cases } = dispatch(false);
    const results = await solveParallel(cases, 8192);
    for (const [id, loads] of LOADS.entries()) expect(JSON.stringify(results.get(id))).toBe(alone(base, loads));
    expect(new Set(log.map((entry) => entry.type))).toEqual(new Set(['solve3d']));
  });

  it('cases that do not share every field of the structure are dispatched as before', async () => {
    const cases = LOADS.map((loads, id) => ({ id, input: { ...columns(true), loads } }));
    await solveParallel(cases, 8192);
    expect(new Set(log.map((entry) => entry.type))).toEqual(new Set(['solve3d']));
  });
});
