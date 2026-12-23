/**
 * The combinations of a joint's finite element analysis across the pool: every job is answered
 * once with its own index, a worker's first execution never coincides with another's, no more
 * than `atOnce` run together, and a stop leaves the remaining jobs unsent.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setWorkerFactoryForTests, destroyPool, jointCasesInWorkers, type WorkerLike } from '../solver-pool';

class RecordingWorker implements WorkerLike {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  static dispatches: Array<{ worker: number; sawInFlight: number; type: string }> = [];
  static inFlight = 0;
  static refuse: string | null = null;
  executed = false;

  constructor(private readonly index: number) {}

  postMessage(msg: { type: string; id?: number; input?: string }): void {
    if (msg.type === 'init') {
      queueMicrotask(() => this.onmessage?.({ data: { type: 'ready' } } as MessageEvent));
      return;
    }
    RecordingWorker.dispatches.push({ worker: this.index, sawInFlight: RecordingWorker.inFlight, type: msg.type });
    RecordingWorker.inFlight++;
    const id = msg.id!;
    setTimeout(() => {
      RecordingWorker.inFlight--;
      this.executed = true;
      const refused = RecordingWorker.refuse !== null && msg.input === RecordingWorker.refuse;
      this.onmessage?.({ data: refused ? { type: 'result', id, error: 'refused by the engine' } : { type: 'result', id, result: `answer to ${msg.input}` } } as MessageEvent);
    }, 3);
  }

  terminate(): void { /* nothing to release */ }
}

let workers: RecordingWorker[] = [];

beforeEach(() => {
  workers = [];
  RecordingWorker.dispatches = [];
  RecordingWorker.inFlight = 0;
  RecordingWorker.refuse = null;
  setWorkerFactoryForTests(() => {
    const w = new RecordingWorker(workers.length);
    workers.push(w);
    return w;
  });
});

afterEach(() => {
  setWorkerFactoryForTests(null);
  destroyPool();
});

const jobs = (n: number) => Array.from({ length: n }, (_, i) => `job ${i}`);

describe('the combinations of a joint across the worker pool', () => {
  it('answers every job once, each with its index', async () => {
    const settled = new Map<number, string>();
    await jointCasesInWorkers(jobs(7), (index, json) => { expect(settled.has(index)).toBe(false); settled.set(index, json); });
    expect([...settled.keys()].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const [index, json] of settled) expect(json).toBe(`answer to job ${index}`);
    expect(RecordingWorker.dispatches.every((d) => d.type === 'joint')).toBe(true);
  });

  it('runs each worker for the first time on its own, then three together and no more', async () => {
    await jointCasesInWorkers(jobs(9), () => {});
    const d = RecordingWorker.dispatches;
    expect(d.slice(0, 3).map((x) => x.sawInFlight)).toEqual([0, 0, 0]);
    expect(new Set(d.slice(0, 3).map((x) => x.worker)).size).toBe(3);
    expect(Math.max(...d.map((x) => x.sawInFlight))).toBe(2);
    expect(new Set(d.map((x) => x.worker)).size).toBe(3);
  });

  it('uses a single worker for a single combination', async () => {
    await jointCasesInWorkers(jobs(1), () => {});
    expect(RecordingWorker.dispatches.map((x) => x.worker)).toEqual([0]);
  });

  it('sends nothing more once stopped, and tells of nothing that finishes after', async () => {
    const settled: number[] = [];
    let stopped = false;
    await jointCasesInWorkers(jobs(8), (index) => { settled.push(index); if (settled.length === 2) stopped = true; }, () => stopped);
    expect(settled).toEqual([0, 1]);
    expect(RecordingWorker.dispatches.length).toBe(2);
  });

  it('rejects with the engine\'s refusal', async () => {
    RecordingWorker.refuse = 'job 1';
    await expect(jointCasesInWorkers(jobs(4), () => {})).rejects.toThrow('refused by the engine');
  });
});
