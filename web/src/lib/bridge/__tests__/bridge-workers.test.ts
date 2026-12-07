/**
 * The bridge's analysis split across the solver pool gives what it gives on one thread, and no
 * worker's first job starts while another's is in flight (the Chromium crash `solver-pool.ts`
 * documents). The workers here run the real jobs in process, on the test's WASM instance.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { destroyPool, setWorkerFactoryForTests, type WorkerLike } from '../../engine/solver-pool';
import { runBridgeJobInWorker, type BridgeEngine } from '../jobs';
import { applyBridge } from '../apply';
import { analyzeBridge, type BridgeResults } from '../analysis';
import { defaultBridgeSpec } from '../spec';

const NAMES = { DC1: 'a', DC2: 'b', DC3: 'c', DW: 'd', PS: 'e', PSLT: 'f', TU: 'g', BR: 'h' };
let engine: BridgeEngine = {};

class InProcessWorker implements WorkerLike {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  static inFlight = 0;
  static coldOverlaps = 0;
  static jobs = 0;
  private warm = false;
  postMessage(msg: { type: string; id?: number; input?: unknown }): void {
    if (msg.type === 'init') { queueMicrotask(() => this.onmessage?.({ data: { type: 'ready' } } as MessageEvent)); return; }
    if (!this.warm && InProcessWorker.inFlight > 0) InProcessWorker.coldOverlaps++;
    InProcessWorker.inFlight++; InProcessWorker.jobs++;
    setTimeout(() => {
      let reply: Record<string, unknown>;
      try { reply = { result: runBridgeJobInWorker(msg.type, msg.input, engine) }; } catch (e) { reply = { error: String(e) }; }
      this.warm = true;
      InProcessWorker.inFlight--;
      this.onmessage?.({ data: { type: 'result', id: msg.id, ...reply } } as MessageEvent);
    }, 1);
  }
  terminate(): void { /* in process */ }
}

beforeAll(async () => {
  await initSolver();
  const wasm = (await import('../../wasm/dedaliano_engine.js')) as unknown as Record<string, BridgeEngine[keyof BridgeEngine]>;
  engine = { influenceMatrix3D: wasm.compute_influence_matrix_3d as BridgeEngine['influenceMatrix3D'], multiCase3D: wasm.solve_multi_case_3d as BridgeEngine['multiCase3D'] };
});
beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); InProcessWorker.inFlight = 0; InProcessWorker.coldOverlaps = 0; InProcessWorker.jobs = 0; });
afterEach(() => { setWorkerFactoryForTests(null); destroyPool(); });

const flat = (r: BridgeResults) => [
  ...r.lines.flatMap((l) => l.stations.flatMap((s) => [...Object.values(s.ll).flatMap((e) => [e!.max, e!.min]), ...Object.values(s.dead).flatMap((d) => Object.values(d))])),
  ...r.bearings.flatMap((b) => [b.dead, b.dw, b.ll.max, b.ll.min, b.br.h, b.tu.move]),
];

describe('the bridge analysis in the solver pool', () => {
  it('gives the single-thread results and never starts two first jobs together', async () => {
    const spec = defaultBridgeSpec();
    const map = applyBridge(spec, NAMES, 'Bridge');
    const alone = flat(await analyzeBridge(spec, map));
    setWorkerFactoryForTests(() => new InProcessWorker());
    const progress: number[] = [];
    const pooled = flat(await analyzeBridge(spec, map, { onProgress: (p) => progress.push(p) }));
    expect(InProcessWorker.jobs).toBeGreaterThan(4);
    expect(InProcessWorker.coldOverlaps).toBe(0);
    expect(pooled.length).toBe(alone.length);
    pooled.forEach((v, i) => expect(v).toBeCloseTo(alone[i]!, 6));
    expect(progress.every((p, i) => p >= 0 && p <= 1 && (i === 0 || p >= progress[i - 1]!))).toBe(true);
    expect(progress.at(-1)).toBe(1);
  });
});
