/**
 * A model's cases run side by side only as far as the workers' engine memories fit: each worker
 * keeps the memory its largest job grew to, and eight of a large shell model's lost the tab. The
 * first case runs alone and says what one takes.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { destroyPool, setWorkerFactoryForTests, solveParallel, type WorkerLike } from '../solver-pool';

class MemoryWorker implements WorkerLike {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  static bytes = 0;
  static inFlight = 0;
  static peak = 0;
  static used = new Set<number>();
  constructor(private readonly index: number) {}
  postMessage(msg: { type: string; id?: number; warmUp?: boolean }): void {
    if (msg.type === 'init') { queueMicrotask(() => this.onmessage?.({ data: { type: 'ready' } } as MessageEvent)); return; }
    const job = !msg.warmUp;
    if (job) { MemoryWorker.inFlight++; MemoryWorker.peak = Math.max(MemoryWorker.peak, MemoryWorker.inFlight); MemoryWorker.used.add(this.index); }
    setTimeout(() => {
      if (job) MemoryWorker.inFlight--;
      this.onmessage?.({ data: { type: 'result', id: msg.id, result: { ok: true }, wasmBytes: job ? MemoryWorker.bytes : 1 << 20 } } as MessageEvent);
    }, 5);
  }
  terminate(): void { /* nothing to release */ }
}

let made = 0;
beforeEach(() => {
  made = 0;
  MemoryWorker.inFlight = 0; MemoryWorker.peak = 0; MemoryWorker.used = new Set();
  setWorkerFactoryForTests(() => new MemoryWorker(made++));
});
afterEach(() => { setWorkerFactoryForTests(null); destroyPool(); });

const cases = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, input: { i } }));

describe('cases side by side', () => {
  it('run on as many workers as a small model\'s memory allows, all of them', async () => {
    MemoryWorker.bytes = 20 * 1024 ** 2;
    const r = await solveParallel(cases(12));
    expect(r.size).toBe(12);
    expect(MemoryWorker.peak).toBeGreaterThan(2);
  });

  it('run two at a time where a case takes 900 MB, on two workers only', async () => {
    MemoryWorker.bytes = 900 * 1024 ** 2;
    const r = await solveParallel(cases(12));
    expect(r.size).toBe(12);
    expect(MemoryWorker.peak).toBe(2);
    expect(MemoryWorker.used.size).toBe(2);
  });

  it('run one after another on one worker where a case takes more than the budget', async () => {
    MemoryWorker.bytes = 3 * 1024 ** 3;
    const r = await solveParallel(cases(5));
    expect(r.size).toBe(5);
    expect(MemoryWorker.peak).toBe(1);
    expect(MemoryWorker.used.size).toBe(1);
  });
});
