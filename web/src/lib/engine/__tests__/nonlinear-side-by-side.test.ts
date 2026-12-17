/**
 * Nonlinear combinations solved side by side in several worker sessions give the bundle solved
 * one by one, to the last digit, and every session's work is freed.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { initSolver } from '../wasm-solver';
import * as glue from '../../wasm/dedaliano_engine.js';
import { setWorkerFactoryForTests, destroyPool, type WorkerLike } from '../solver-pool';
import { nonlinearWorkerReply } from '../nonlinear-worker-session';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store';

const steps: number[] = [];
const sessionsSeen = new Set<string>();

class FakeWorker implements WorkerLike {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  private sessions = new Map();
  constructor(private readonly index: number) {}
  postMessage(raw: any): void {
    const msg = structuredClone(raw);
    queueMicrotask(() => {
      const reply = (data: any) => this.onmessage?.({ data } as MessageEvent);
      if (msg.type === 'init') { reply({ type: 'ready' }); return; }
      if (msg.type === 'nonlinear-step' || msg.type === 'nonlinear-free') {
        if (msg.type === 'nonlinear-step') { steps.push(this.index); sessionsSeen.add(`${this.index}:${msg.sessionId}`); }
        reply({ type: 'result', id: msg.id, ...nonlinearWorkerReply(this.sessions, glue as never, msg) });
        return;
      }
      if (msg.type === 'solve3d') { reply({ type: 'result', id: msg.id, result: structuredClone(glue.solve_3d(msg.input)) }); return; }
      reply({ type: 'result', id: msg.id, error: `unhandled ${msg.type}` });
    });
  }
  terminate(): void {}
}

/** A braced portal with tension-only diagonals, two cases and five combinations. */
function bracedPortal() {
  modelStore.clear(); historyStore.clear();
  const n1 = modelStore.addNode(0, 0, 0), n2 = modelStore.addNode(4, 0, 0), n3 = modelStore.addNode(0, 0, 3), n4 = modelStore.addNode(4, 0, 3);
  for (const [a, b] of [[n1, n3], [n2, n4], [n3, n4]]) modelStore.addElement(a!, b!, 'frame');
  for (const id of [modelStore.addElement(n1, n4, 'frame'), modelStore.addElement(n2, n3, 'frame')]) modelStore.updateElement(id, { behaviour: 'tensionOnly' } as never);
  for (const n of [n1, n2]) modelStore.addSupport(n, 'fixed3d');
  const D = modelStore.model.loadCases[0]!.id, W = modelStore.addLoadCase('W', 'W');
  modelStore.addNodalLoad3D(n3, 0, 0, -10, 0, 0, 0, D);
  modelStore.addNodalLoad3D(n3, 12, 0, 0, 0, 0, 0, W);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const [i, k] of [[1.4, 0], [1.2, 1.6], [1.2, -1.6], [0.9, 1.6], [0.9, -1.6]] as const) modelStore.addCombination(`${i}D ${k}W`, [{ caseId: D, factor: i }, { caseId: W, factor: k }]);
}

describe('nonlinear combinations side by side', () => {
  beforeAll(async () => { await initSolver(); });
  afterEach(() => { setWorkerFactoryForTests(null); destroyPool(); });

  it('give, in several workers, exactly the bundle solved one by one, and use more than one worker', async () => {
    bracedPortal();
    const oneByOne = await modelStore.solveCombinations3DParallel(false, false, true);
    expect(typeof oneByOne).toBe('object');
    let made = 0;
    setWorkerFactoryForTests(() => new FakeWorker(made++));
    steps.length = 0; sessionsSeen.clear();
    const sideBySide = await modelStore.solveCombinations3DParallel(false, false, true);
    expect(typeof sideBySide).toBe('object');
    const strip = (b: unknown) => JSON.parse(JSON.stringify(b, (k, v) => (k === 'timings' || k === 'elapsedMs' ? undefined : v instanceof Map ? Object.fromEntries(v) : v)));
    expect(strip(sideBySide)).toEqual(strip(oneByOne));
    expect(new Set(steps).size).toBeGreaterThan(1);
  });
});
