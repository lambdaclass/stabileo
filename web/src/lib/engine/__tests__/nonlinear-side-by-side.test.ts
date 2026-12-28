/**
 * Nonlinear combinations solved side by side in several worker sessions give the bundle solved
 * one by one, to the last digit, and every session's work is freed.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { solveCombinations3DParallel, type ModelData } from '../solver-service';
import { initSolver } from '../wasm-solver';
import * as glue from '../../wasm/dedaliano_engine.js';
import { setWorkerFactoryForTests, destroyPool, type WorkerLike } from '../solver-pool';
import { nonlinearWorkerReply } from '../nonlinear-worker-session';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store';

const steps: number[] = [];
const sessionsSeen = new Set<string>();
let freed = 0;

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
        else freed++;
        reply({ type: 'result', id: msg.id, ...nonlinearWorkerReply(this.sessions, glue as never, msg) });
        return;
      }
      if (msg.type === 'solve3d') { reply({ type: 'result', id: msg.id, result: structuredClone(glue.solve_3d(msg.input)) }); return; }
      reply({ type: 'result', id: msg.id, error: `unhandled ${msg.type}` });
    });
  }
  terminate(): void {}
}

/** A braced portal with tension-only diagonals, two cases and twenty combinations: enough solves for lanes side by side. */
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
  for (const i of [1.4, 1.2, 1.0, 0.9]) for (const k of [0, 0.8, -0.8, 1.6, -1.6]) modelStore.addCombination(`${i}D ${k}W`, [{ caseId: D, factor: i }, { caseId: W, factor: k }]);
}

describe('nonlinear combinations side by side', () => {
  beforeAll(async () => { await initSolver(); });
  afterEach(() => { setWorkerFactoryForTests(null); destroyPool(); vi.restoreAllMocks(); });
  const strip = (b: unknown) => JSON.parse(JSON.stringify(b, (k, v) => (k === 'timings' || k === 'elapsedMs' ? undefined : v instanceof Map ? Object.fromEntries(v) : v)));
  const inWorkers = () => { let made = 0; setWorkerFactoryForTests(() => new FakeWorker(made++)); steps.length = 0; sessionsSeen.clear(); freed = 0; };
  const md = (): ModelData => ({ nodes: modelStore.nodes, elements: modelStore.elements, supports: modelStore.supports, loads: modelStore.loads, materials: modelStore.materials, sections: modelStore.sections, analysis: modelStore.model.analysis } as never);

  it('give, in several workers, exactly the bundle solved one by one, and use more than one worker', async () => {
    bracedPortal();
    const oneByOne = await modelStore.solveCombinations3DParallel(false, false, true);
    expect(typeof oneByOne).toBe('object');
    inWorkers();
    const sideBySide = await modelStore.solveCombinations3DParallel(false, false, true);
    expect(typeof sideBySide).toBe('object');
    expect(strip(sideBySide)).toEqual(strip(oneByOne));
    expect(new Set(steps).size).toBeGreaterThan(1);
    expect(freed).toBe(sessionsSeen.size);
  });

  it('bring each worker out of its cold start alone: no first job runs beside another job', async () => {
    bracedPortal();
    let running = 0, cold = 0, beside = 0, made = 0;
    const done = new Set<number>();
    class Slow extends FakeWorker {
      constructor(private readonly at: number) { super(at); }
      override postMessage(raw: any): void {
        if (raw.type === 'init') { super.postMessage(raw); return; }
        const first = !done.has(this.at);
        if (running > 0 && (first || cold > 0)) beside++;
        if (first) cold++;
        running++;
        setTimeout(() => { running--; if (first) { cold--; done.add(this.at); } super.postMessage(raw); }, 5);
      }
    }
    setWorkerFactoryForTests(() => new Slow(made++));
    expect(typeof await modelStore.solveCombinations3DParallel(false, false, true)).toBe('object');
    expect(done.size).toBeGreaterThan(1);
    expect(beside).toBe(0);
  });

  it('stop every lane at the first refusal, tell that refusal, free every session and solve nothing on the main thread', async () => {
    bracedPortal();
    inWorkers();
    const full = await modelStore.solveCombinations3DParallel(false, false, true);
    expect(typeof full).toBe('object');
    const fullSteps = steps.length;
    inWorkers();
    vi.spyOn(glue.LoadSession3D.prototype, 'solve').mockImplementation(() => { throw 'injected refusal'; });
    // A rerun on the main thread would answer with the whole bundle, not the refusal.
    const refused = await modelStore.solveCombinations3DParallel(false, false, true);
    expect(refused).toContain('injected refusal');
    const told = steps.length;
    await new Promise((r) => setTimeout(r, 100));
    expect(steps.length).toBe(told);
    expect(told).toBeLessThan(fullSteps / 2);
    expect(freed).toBe(sessionsSeen.size);
  });

  it('a refusal while foreseeing the slack members only costs the forecast: the answer is the whole one', async () => {
    bracedPortal();
    inWorkers();
    const whole = await modelStore.solveCombinations3DParallel(false, false, true);
    inWorkers();
    vi.spyOn(glue.LoadSession3D.prototype, 'solve').mockImplementationOnce(() => { throw 'injected refusal'; });
    expect(strip(await modelStore.solveCombinations3DParallel(false, false, true))).toEqual(strip(whole));
    expect(freed).toBe(sessionsSeen.size);
  });

  it('cancel: every lane stops, every session is freed, and the next solve gives the whole answer', async () => {
    bracedPortal();
    inWorkers();
    const whole = await modelStore.solveCombinations3DParallel(false, false, true);
    inWorkers();
    const signal = new AbortController();
    await expect(solveCombinations3DParallel(md(), modelStore.model.loadCases, modelStore.combinations, false, false, undefined, {
      signal: signal.signal, onProgress: () => signal.abort(),
    })).rejects.toMatchObject({ name: 'AbortError' });
    expect(freed).toBeGreaterThan(1);
    expect(freed).toBe(sessionsSeen.size);
    inWorkers();
    expect(strip(await modelStore.solveCombinations3DParallel(false, false, true))).toEqual(strip(whole));
  });
});
