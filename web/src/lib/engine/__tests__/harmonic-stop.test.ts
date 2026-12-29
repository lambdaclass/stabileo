import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { destroyPool, harmonic3DInWorker, PoolUnavailableError, setWorkerFactoryForTests, solve2DInWorker, SolveStoppedError, type WorkerLike } from '../solver-pool';
import * as wasm from '../wasm-solver';

/**
 * A harmonic sweep that does not end is ended: by the person, or by the time it was given. Ending
 * it ends its worker, which is what stops the work; a reply that comes later is not waited for.
 */
class SlowWorker implements WorkerLike {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  terminated = false;
  jobs: Array<{ type: string; id: number }> = [];
  /** After how long a job is answered, in ms; null leaves it without answer. */
  constructor(private readonly answers: boolean | ((type: string, self: SlowWorker) => number | null)) {}
  postMessage(msg: { type: string; id: number }) {
    queueMicrotask(() => {
      if (this.terminated) return;
      if (msg.type === 'init') { this.onmessage?.({ data: { type: 'ready' } } as MessageEvent); return; }
      this.jobs.push(msg);
      const reply = () => { if (!this.terminated) this.onmessage?.({ data: { type: 'result', id: msg.id, result: { peakAmplitude: 1, peakFrequency: 2 } } } as MessageEvent); };
      const after = typeof this.answers === 'function' ? this.answers(msg.type, this) : this.answers ? 0 : null;
      if (after === 0) reply(); else if (after !== null) setTimeout(reply, after);
    });
  }
  terminate() { this.terminated = true; }
}

let workers: SlowWorker[];
const pool = (answers: boolean | ((type: string, self: SlowWorker) => number | null)) => { workers = []; setWorkerFactoryForTests(() => { const w = new SlowWorker(answers); workers.push(w); return w; }); };

beforeEach(() => { destroyPool(); vi.useRealTimers(); });
afterEach(() => { destroyPool(); setWorkerFactoryForTests(null); vi.useRealTimers(); });

describe('a harmonic sweep in a worker', () => {
  it('gives its result when it ends, and no worker is ended', async () => {
    pool(true);
    await expect(harmonic3DInWorker('{}', { limitMs: 5000 })).resolves.toEqual({ peakAmplitude: 1, peakFrequency: 2 });
    expect(workers.some((w) => w.terminated)).toBe(false);
  });

  it('cancelled by the person: it is refused as cancelled and its worker is ended', async () => {
    pool(false);
    const stop = new AbortController();
    const run = harmonic3DInWorker('{}', { signal: stop.signal });
    await vi.waitFor(() => expect(workers.some((w) => w.jobs.length === 1)).toBe(true));
    const busy = workers.find((w) => w.jobs.length === 1)!;
    stop.abort();
    await expect(run).rejects.toMatchObject({ name: 'SolveStoppedError', why: 'cancelled' });
    expect(busy.terminated).toBe(true);
    expect(workers.filter((w) => w.terminated)).toHaveLength(1);
  });

  it('past its time: it is refused saying after how long and its worker is ended', async () => {
    pool(false);
    const run = harmonic3DInWorker('{}', { limitMs: 40 });
    const failed = await run.catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(SolveStoppedError);
    expect((failed as SolveStoppedError).why).toBe('limit');
    expect((failed as SolveStoppedError).afterMs).toBeGreaterThan(20);
    expect((failed as SolveStoppedError).message).toMatch(/^stopped after \d+ s without finishing$/);
    expect(workers.filter((w) => w.terminated)).toHaveLength(1);
  });

  it('another job that waited on its worker runs again on another one, and is not told of the stop', async () => {
    const swept = (w: SlowWorker) => w.jobs.some((j) => j.type === 'harmonic3d');
    pool((type, self) => (type === 'harmonic3d' || swept(self) ? null : 0));
    const stop = new AbortController();
    const sweep = harmonic3DInWorker('{}', { signal: stop.signal });
    await vi.waitFor(() => expect(workers.some(swept)).toBe(true));
    const busy = workers.find(swept)!;
    const beside = solve2DInWorker({});
    await vi.waitFor(() => expect(busy.jobs.map((j) => j.type)).toEqual(['harmonic3d', 'solve']));

    stop.abort();
    await expect(sweep).rejects.toMatchObject({ name: 'SolveStoppedError', why: 'cancelled' });
    await expect(beside).resolves.toEqual({ peakAmplitude: 1, peakFrequency: 2 });
    expect(busy.terminated).toBe(true);
    expect(workers.filter((w) => !w.terminated && w.jobs.some((j) => j.type === 'solve'))).toHaveLength(1);
  });

  it('its time counts from when it has its worker to itself, not from when it was asked', async () => {
    pool((type) => (type === 'solve' ? 150 : null));
    let endedAt = 0;
    const ahead = solve2DInWorker({}).then((r) => { endedAt = Date.now(); return r; });
    await vi.waitFor(() => expect(workers.some((w) => w.jobs.length === 1)).toBe(true));
    const failed = await harmonic3DInWorker('{}', { limitMs: 60 }).catch((e: unknown) => e);
    const stoppedAt = Date.now();
    await expect(ahead, 'the job ahead of it ended, and was not ended with it').resolves.toBeDefined();
    expect(failed).toBeInstanceOf(SolveStoppedError);
    expect((failed as SolveStoppedError).why).toBe('limit');
    expect(stoppedAt - endedAt, 'its 60 ms began once the job ahead had ended').toBeGreaterThanOrEqual(50);
    expect((failed as SolveStoppedError).afterMs, 'and it says the time it had, not the time since it was asked').toBeLessThanOrEqual(stoppedAt - endedAt + 5);
  });

  it('already cancelled before it starts: nothing is sent to a worker', async () => {
    pool(false);
    const stop = new AbortController();
    stop.abort();
    await expect(harmonic3DInWorker('{}', { signal: stop.signal })).rejects.toMatchObject({ why: 'cancelled', afterMs: 0 });
    expect(workers.every((w) => w.jobs.length === 0)).toBe(true);
  });

  it('after one was ended the next sweep runs on the workers left', async () => {
    pool(false);
    await harmonic3DInWorker('{}', { limitMs: 20 }).catch(() => {});
    const left = workers.filter((w) => !w.terminated);
    expect(left.length).toBe(workers.length - 1);
    const stop = new AbortController();
    const next = harmonic3DInWorker('{}', { signal: stop.signal });
    await vi.waitFor(() => expect(left.some((w) => w.jobs.length === 1)).toBe(true));
    stop.abort();
    await expect(next).rejects.toBeInstanceOf(SolveStoppedError);
  });
});

describe('a harmonic sweep where no worker can run', () => {
  beforeAll(async () => {
    await new Promise((r) => setTimeout(r, 0));
    expect(wasm.isSolverReady(), 'real WASM solver required').toBe(true);
  });
  const nodes = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, { id: i + 1, x: i, y: 0, z: 0 }]));
  const noWorkers = async () => { throw new PoolUnavailableError('no workers'); };

  it('counts its work as frequencies times the cube of the degrees of freedom', () => {
    expect(wasm.harmonicWork({ solver: { nodes: nodes(10) }, frequencies: [1, 2, 3] })).toBe(3 * 60 ** 3);
    expect(wasm.harmonicWork({ solver: { nodes: new Map([[1, {}], [2, {}]]) }, frequencies: [1] })).toBe(12 ** 3);
    expect(wasm.HARMONIC_MAIN_THREAD_WORK).toBe(2e10);
  });

  it('a large sweep is refused instead of holding the page: 357 nodes and 200 frequencies', async () => {
    const config = { solver: { nodes: nodes(357) }, densities: {}, frequencies: Array.from({ length: 200 }, (_, i) => 0.1 + i * 0.25), dampingRatio: 0.05, responseNodeId: 1, responseDof: 'x' };
    expect(wasm.harmonicWork(config)).toBeGreaterThan(wasm.HARMONIC_MAIN_THREAD_WORK);
    await expect(wasm.solveHarmonic3DAsync(config, noWorkers)).rejects.toMatchObject({ name: 'HarmonicNeedsWorkerError' });
  });

  it('a stop asked of it is passed to what runs it', async () => {
    const stop = { limitMs: 1234 };
    let given: unknown;
    await wasm.solveHarmonic3DAsync({ solver: { nodes: nodes(2) }, frequencies: [1] }, async (_json, s) => { given = s; return { ok: true }; }, stop);
    expect(given).toBe(stop);
  });
});
