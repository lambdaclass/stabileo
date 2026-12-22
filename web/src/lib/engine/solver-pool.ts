/**
 * solver-pool.ts — Worker pool for off-main-thread structural solving.
 *
 * Pre-initializes a pool of Web Workers, each with its own WASM instance.
 * Serves both single solves (2D and 3D) and parallel 3D case-solving.
 * Inputs/outputs travel as plain objects (structured clone), never JSON text.
 *
 * When Workers are unavailable (e.g. Node/vitest), `solve2DInWorker` /
 * `solve3DInWorker` throw `PoolUnavailableError` so callers can fall back to
 * the synchronous main-thread solver.
 */

import { getWasmBytes, input3DToWireObject } from './wasm-solver';
import type { NonlinearStep } from './member-behaviour';
import type { SolverInput3D } from './types-3d';
import { plainDeepCopy, findUncloneablePath } from '../utils/plain-deep-copy';
import { sharesStructure } from './case-sessions';

/** Thrown when the pool cannot be used (no Worker support, init failure). */
export class PoolUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PoolUnavailableError';
  }
}

/** Minimal structural type so tests can inject an in-process fake worker. */
export interface WorkerLike {
  postMessage(msg: any): void;
  terminate(): void;
  onmessage: ((e: MessageEvent) => void) | null;
  onerror: ((e: any) => void) | null;
}

interface PendingSolve {
  resolve: (result: any) => void;
  reject: (err: Error) => void;
}

interface PoolWorker {
  worker: WorkerLike;
  ready: boolean;
  pending: Map<number, PendingSolve>;
  /**
   * Whether this worker has completed at least one job.
   *
   * The difference between a worker that has been INSTANTIATED and one that has EXECUTED, which
   * is the distinction the crash below turns on.
   */
  warmed: boolean;
  /** The largest engine memory it has reported, bytes: what its biggest job took, and keeps. */
  wasmBytes?: number;
}

let pool: PoolWorker[] = [];

/**
 * What the workers' engine memories may add up to while a model's cases run side by side. Each
 * keeps the memory its largest job grew to; eight of a large shell model's took over 10 GB and the
 * tab was lost.
 */
const PARALLEL_MEMORY_BUDGET = 2 * 1024 ** 3;

let warming: Promise<void> = Promise.resolve();

/** Chained after every warm-up asked before it: two first executions never overlap. */
function warm(pw: PoolWorker): Promise<void> {
  if (pw.warmed) return Promise.resolve();
  warming = warming.then(() => (pw.warmed || !pool.includes(pw) ? undefined : runJob('solve3d', warmUpInput(), pw, { warmUp: true }).then(() => {}, () => {})));
  return warming;
}

function warmUpInput(): Record<string, unknown> {
  const input: SolverInput3D = {
    nodes: new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 1, y: 0, z: 0 }]]),
    materials: new Map([[1, { id: 1, e: 2e8, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iy: 1e-5, iz: 1e-5, j: 1e-5 }]]),
    elements: new Map([[1, {
      id: 1, nodeI: 1, nodeJ: 2, type: 'frame', materialId: 1, sectionId: 1,
      releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
    }]]),
    supports: new Map([[1, { nodeId: 1, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }]]),
    loads: [{ type: 'nodal', data: { nodeId: 2, fx: 0, fy: 0, fz: -1, mx: 0, my: 0, mz: 0 } }],
  };
  return input3DToWireObject(input);
}
let initPromise: Promise<void> | null = null;
let nextId = 0;

/** Test seam: inject a factory producing in-process fake workers (null = real Workers). */
let workerFactory: (() => WorkerLike) | null = null;
export function setWorkerFactoryForTests(factory: (() => WorkerLike) | null): void {
  workerFactory = factory;
  destroyPool();
}

/** Maximum number of workers to create */
/*
 * ── Why the first job on each worker is run on its own ──────────────
 *
 * Several freshly-instantiated workers beginning a large solve **in the same instant** takes the
 * browser process down. Not an exception and not a rejected promise: the page dies. Chromium
 * aborts with `signal 4, ILL_ILLTRP` — the illegal instruction a failed internal CHECK emits —
 * and because the page has stopped existing, every promise pending in it never settles. The
 * symptom is a solve that "hangs" forever while the solve itself takes 60 ms.
 *
 * ── What was measured ───────────────────────────────────────────────
 *
 * Sessions of load-the-shed-and-solve (633 elements, 3 load cases, 3 workers), counting
 * `page.on('crash')`. One variable at a time, 40 sessions per arm unless noted:
 *
 *   · baseline, simultaneous dispatch ......................... 7.5-10 %
 *   · worker pool disabled entirely (main thread) ............. 0 / 40
 *   · one worker (the three cases run one after another) ...... 0 / 40
 *   · small model, three workers, same dispatch ............... 0 / 40
 *   · the shed loaded but never solved ........................ 0 / 40
 *   · workers created one at a time, then dispatched together .. 7.5 %
 *   · one compiled module per worker instead of a shared one .. 12.5 %
 *   · `--js-flags=--no-wasm-tier-up` .......................... 15 %
 *   · full Chromium channel instead of the headless shell ..... 7.5 %
 *   · Chromium 151 instead of 148 ............................. 22.5 %
 *   · **real Google Chrome** .................................. 17.5 %
 *
 * So it is not the GL backend, not memory (peak RSS differs by 63 MB between one worker and
 * three), not module sharing, not the WASM tier-up, and not the browser build — the newer one is
 * worse. It reproduces in the browser users actually run, which is why this is mitigated in the
 * product and not in the test harness.
 *
 * ── Why only the FIRST job on each worker ───────────────────────────
 *
 * 60 sessions solving three times each — 180 solves — produced 7 crashes, and **all seven were on
 * the first solve**. None of the ~113 solves with already-executed workers crashed. The trigger
 * is one worker's first execution coinciding with another's, so once a worker has completed a job
 * it is `warmed` and the pool goes back to dispatching everything at once.
 *
 * The cost is bounded and paid once per session: the first solve runs up to `workers` cases one
 * after another. On the shed that is about 60 ms against 58 ms for the parallel version.
 *
 * ── What this is, and what it is not ────────────────────────────────
 *
 * It removes the condition that was measured to trigger the crash. It does not fix the crash: the
 * fault is below this file, in the WASM execution path or in V8, and this branch may not touch
 * the solver, Rust, Cargo or the WASM sources. Treat it as a mitigation with a residual risk, not
 * as a repair.
 */
const DEFAULT_WORKER_COUNT = 4;
const MAX_WORKERS = Math.min(
  typeof navigator !== 'undefined'
    ? (navigator.hardwareConcurrency ?? DEFAULT_WORKER_COUNT)
    : DEFAULT_WORKER_COUNT,
  8,
);

/** Discard a failed worker without clearing an initialization attempt still in flight. */
function retireWorker(pw: PoolWorker, failure: Error): void {
  pw.ready = false;
  pw.worker.terminate();
  for (const p of pw.pending.values()) p.reject(failure);
  pw.pending.clear();
  const installed = pool.includes(pw);
  pool = pool.filter(candidate => candidate !== pw);
  if (installed && pool.length === 0) initPromise = null;
}

/** Create a single worker and wait for it to become ready. */
function createWorker(wasmModule: WebAssembly.Module | null): Promise<PoolWorker> {
  return new Promise((resolve, reject) => {
    const worker: WorkerLike = workerFactory
      ? workerFactory()
      : new Worker(
        new URL('./solver-worker.ts', import.meta.url),
        { type: 'module' },
      );

    const pw: PoolWorker = { worker, ready: false, warmed: false, pending: new Map() };

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg.type === 'ready') {
        pw.ready = true;
        resolve(pw);
        return;
      }
      if (msg.type === 'error') {
        const failure = new Error(msg.message);
        retireWorker(pw, failure);
        reject(failure);
        return;
      }
      if (msg.type === 'result') {
        const p = pw.pending.get(msg.id);
        if (p) {
          pw.pending.delete(msg.id);
          // It has now executed, not merely been instantiated. See COLD_START_STAGGER_MS.
          pw.warmed = true;
          if (typeof msg.wasmBytes === 'number') pw.wasmBytes = Math.max(pw.wasmBytes ?? 0, msg.wasmBytes);
          if (msg.fatal) retireWorker(pw, new Error(msg.error));
          if (msg.error) p.reject(new Error(msg.error));
          else p.resolve(msg.result);
        }
      }
    };

    worker.onerror = (err) => {
      const failure = new Error(`Worker error: ${err.message}`);
      retireWorker(pw, failure);
      reject(failure);
    };

    // Compiled module is structured-cloneable: no byte copy, no per-worker compile.
    // (Fake test workers ignore it and share the test's in-process WASM instance.)
    worker.postMessage({ type: 'init', wasmModule });
  });
}

/** Initialize the worker pool. Idempotent — safe to call multiple times. */
export async function initPool(numWorkers?: number): Promise<void> {
  if (pool.length > 0) return;
  if (initPromise) return initPromise;

  const count = numWorkers ?? MAX_WORKERS;

  initPromise = (async () => {
    try {
      // Compile once on the main thread (bytes shared with wasm-solver's init,
      // so a single fetch); workers instantiate clones of the compiled module.
      // (Fake test workers skip the compile — they share the test's WASM instance.)
      const wasmModule = workerFactory ? null : await WebAssembly.compile(await getWasmBytes());
      const settled = await Promise.allSettled(
        Array.from({ length: count }, () => createWorker(wasmModule)),
      );
      const failed = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
      const stopped = settled.some(s => s.status === 'fulfilled' && !s.value.ready);
      if (failed || stopped) {
        // Terminate the workers that DID start (Promise.all would leak them),
        // then rethrow into the reset path below.
        for (const s of settled) {
          if (s.status === 'fulfilled') s.value.worker.terminate();
        }
        throw failed?.reason ?? new Error('Worker failed during initialization');
      }
      pool = settled.map(s => (s as PromiseFulfilledResult<PoolWorker>).value);
    } catch (err) {
      // Don't poison the pool: a rejected initPromise would make every later
      // call re-await the same failure until reload. Reset so the next call
      // retries.
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

/** Check if the pool is initialized and ready. */
export function isPoolReady(): boolean {
  return pool.length > 0 && pool.every(w => w.ready);
}

/**
 * Where a job goes when none is named: the least busy worker that has executed, so a job never
 * becomes a cold worker's first execution beside another's (see above); with none warm yet, behind
 * the one already starting, or the first.
 */
function defaultWorker(): PoolWorker {
  const warm = pool.filter((pw) => pw.warmed);
  if (warm.length > 0) return warm.reduce((a, b) => (a.pending.size <= b.pending.size ? a : b));
  return pool.find((pw) => pw.pending.size > 0) ?? pool[0]!;
}

/** Whether this environment can run the pool at all. */
export function poolAvailable(): boolean {
  return workersAvailable();
}

function workersAvailable(): boolean {
  return workerFactory !== null || (typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined');
}

/** Initialize the pool or throw PoolUnavailableError. */
async function ensurePool(): Promise<void> {
  if (!workersAvailable()) {
    throw new PoolUnavailableError('Web Workers are not available in this environment');
  }
  try {
    await initPool();
  } catch (err: any) {
    throw new PoolUnavailableError(err?.message ?? 'Worker pool initialization failed');
  }
}

/**
 * Route one solve job to the least-busy worker.
 *
 * A `DataCloneError` here is a defect in the payload, not a runtime condition, and the
 * browser's own message names only the offending VALUE ("[object Array] could not be
 * cloned") on a payload with hundreds of arrays in it. It is re-thrown naming the FIELD,
 * because that is the difference between a five-minute fix and a five-hour bisect — and
 * because the caller's fallback swallows the throw, so this string may be the only trace
 * the failure ever leaves.
 */
type JobType = 'solve' | 'solve3d' | 'solve3d-case' | 'pdelta3d' | 'harmonic3d' | 'certify2d' | 'certify3d' | 'certify' | 'nonlinear-step' | 'nonlinear-free' | BridgeJob;

function postInput(pw: PoolWorker, message: { type: string; input: unknown; [field: string]: unknown }): void {
  try {
    pw.worker.postMessage(message);
  } catch (err: any) {
    if (err?.name !== 'DataCloneError') throw err;
    const path = findUncloneablePath(message.input) ?? 'input';
    throw new Error(`Solver payload is not structured-cloneable at ${path} — ${err.message}`);
  }
}

function runJob(type: JobType, input: any, target?: PoolWorker, extra: Record<string, unknown> = {}): Promise<any> {
  const pw = target ?? defaultWorker();
  const msgId = nextId++;
  return new Promise((resolve, reject) => {
    pw.pending.set(msgId, { resolve, reject });
    try {
      postInput(pw, { type, id: msgId, input, ...extra });
    } catch (err: any) {
      pw.pending.delete(msgId);
      reject(err);
    }
  });
}

/**
 * Solve a single 2D case in a worker.
 * @param input Plain-object wire form of SolverInput (see input2DToWireObject)
 * @throws PoolUnavailableError when Workers are unavailable — caller should fall back to the sync solver
 */
export async function solve2DInWorker(input: any): Promise<any> {
  await ensurePool();
  return runJob('solve', input);
}

/**
 * Solve a single 3D case in a worker.
 * @param input Plain-object wire form of SolverInput3D (see input3DToWireObject)
 * @throws PoolUnavailableError when Workers are unavailable — caller should fall back to the sync solver
 */
export async function solve3DInWorker(input: any): Promise<any> {
  await ensurePool();
  // It may run beside a dispatch of cases (Calcular's base solve), so its worker is warmed first.
  const target = pool.find((pw) => pw.warmed && pw.pending.size === 0) ?? pool.reduce((a, b) => (a.pending.size <= b.pending.size ? a : b));
  await warm(target);
  return runJob('solve3d', input, pool.includes(target) ? target : undefined);
}

/**
 * A 3D P-Delta solve of one load set in a worker.
 * @throws PoolUnavailableError when Workers are unavailable — caller should fall back to the sync solver
 */
export async function pdelta3DInWorker(input: any, maxIter: number, tol: number): Promise<any> {
  await ensurePool();
  return runJob('pdelta3d', input, undefined, { maxIter, tol });
}

/** @throws PoolUnavailableError when Workers are unavailable. */
export async function harmonic3DInWorker(json: string): Promise<any> {
  await ensurePool();
  return runJob('harmonic3d', json);
}

/**
 * Certify a linear solve (2D or 3D wire object) in a worker: `{ certificate, forceBounds }`.
 *
 * Goes to an idle worker that has already executed when there is one, so a background
 * certificate never becomes a cold worker's first execution beside a solve's (see above).
 * @throws PoolUnavailableError when Workers are unavailable — caller should fall back
 */
export async function certifyInWorker(dim: '2d' | '3d', input: any): Promise<any> {
  await ensurePool();
  const target = pool.find((pw) => pw.warmed && pw.pending.size === 0);
  const job = ({ '2d': 'certify2d', '3d': 'certify3d' } as const)[dim];
  return runJob(job, input, target);
}

/**
 * Call a certify export (`certify_*`, `export_*_bundle_*`) in a worker, as `callCertify`
 * does on the main thread; an idle warmed worker first, as `certifyInWorker`.
 * @throws PoolUnavailableError when Workers are unavailable — caller should fall back
 */
export async function certifyCallInWorker(name: string, args: unknown[]): Promise<any> {
  await ensurePool();
  const target = pool.find((pw) => pw.warmed && pw.pending.size === 0);
  return runJob('certify', args, target, { name });
}

/**
 * Solve multiple 3D cases in parallel across the worker pool.
 *
 * @param cases Array of { id, input } where input is the plain-object wire form of SolverInput3D
 * @returns Map from id to the solved result object (structured-cloned from the worker)
 */
let caseSolved: ((done: number, total: number) => void) | null = null;

/** Told after each load case a parallel solve finishes, with how many are done of how many; null stops it. */
export function onCaseSolved(listener: ((done: number, total: number) => void) | null): void {
  if (__PUBLIC_FEATURES__.proPlatesUnified) caseSolved = listener;
}

// Sessions require a supplied node count and shared references for all non-load fields.
export async function solveParallel(
  cases: Array<{ id: number; input: any }>,
  nodeCount = 0,
): Promise<Map<number, any>> {
  await ensurePool();

  const results = new Map<number, any>();
  const told = __PUBLIC_FEATURES__.proPlatesUnified ? caseSolved : null;
  const settle = (id: number, result: any) => { results.set(id, result); told?.(results.size, cases.length); };
  const queue = [...cases];

  // Serializing the first two cases costs more than it saves on small models.
  // The browser crossover for the seven-storey example was between 2k and 8k nodes.
  const structure = nodeCount >= 4096 && cases.length >= 4 ? oneConstrainedStructure(cases) : null;
  if (structure) {
    await solveOnSessions(structure, queue, settle);
    return results;
  }

  // Only the workers this dispatch reaches, each by name: left to `runJob`, every warm-up lands on worker 0.
  for (const target of pool.slice(0, cases.length)) await warm(target);

  if (queue.length === 0) return results;
  // The first case alone: the engine memory it takes says how many may run side by side.
  const lead = pool[0]!;
  const first = queue.shift()!;
  settle(first.id, await runJob('solve3d', first.input, lead));
  const each = lead.wasmBytes ?? 0;
  const lanes = Math.max(1, Math.min(pool.length, queue.length, each > 0 ? Math.floor(PARALLEL_MEMORY_BUDGET / each) : pool.length));
  let failed = false;
  await Promise.all(pool.slice(0, lanes).map(async (pw) => {
    while (queue.length > 0 && !failed) {
      const { id, input } = queue.shift()!;
      try { settle(id, await runJob('solve3d', input, pw)); } catch (e) { failed = true; throw e; }
    }
  }));
  return results;
}

/** The structure the cases share, when they are cases of one constrained structure: every field but the loads is the same value. */
function oneConstrainedStructure(cases: Array<{ id: number; input: any }>): Record<string, unknown> | null {
  const first = cases[0]?.input;
  if (cases.length < 2 || !first || typeof first !== 'object' || !sharesStructure(first)) return null;
  const fields = Object.keys(first).filter((field) => field !== 'loads');
  const same = cases.every(({ input }) => input && typeof input === 'object' && Array.isArray(input.loads)
    && Object.keys(input).filter((field) => field !== 'loads').length === fields.length
    && fields.every((field) => Object.hasOwn(input, field) && Object.is(input[field], first[field])));
  return same ? { ...first, loads: [] } : null;
}

/** The original worker keeps solving while each new one builds and solves its first case.
 * Only copy the structure for cases still outstanding at that time. */
export function additionalCaseWorkers(firstCaseMs: number, laterCaseMs: number, casesLeft: number): number {
  if (!(laterCaseMs > 0) || !Number.isFinite(laterCaseMs) || !(firstCaseMs >= 0)) return 0;
  const covered = Math.max(1, Math.floor(firstCaseMs / laterCaseMs));
  return Math.max(0, casesLeft - covered);
}

/**
 * The cases of one constrained structure. A worker builds the structure with its first case and
 * solves the rest on it, so the first two cases go to one worker, one after the other; the others
 * are given the structure only when their first result can still save time.
 */
async function solveOnSessions(
  structure: Record<string, unknown>,
  queue: Array<{ id: number; input: any }>,
  settle: (id: number, result: any) => void,
): Promise<void> {
  const key = nextId++;
  const opened: PoolWorker[] = [];
  const open = async (pw: PoolWorker) => {
    await warm(pw);
    // Another worker may have drained or cancelled the queue during warm-up.
    if (!queue.length) return;
    if (!pool.includes(pw)) throw new Error('Worker retired before its cases');
    postInput(pw, { type: 'session3d-open', key, input: structure });
    opened.push(pw);
  };
  const next = async (pw: PoolWorker) => {
    const job = queue.shift();
    if (!job) return undefined;
    const started = performance.now();
    settle(job.id, await runJob('solve3d-case', job.input.loads, pw, { key }));
    return performance.now() - started;
  };
  const drain = async (pw: PoolWorker) => { while (queue.length > 0) await next(pw); };
  try {
    const first = pool.find((pw) => pw.warmed && pw.pending.size === 0) ?? pool[0]!;
    await open(first);
    const firstCaseMs = await next(first);
    if (firstCaseMs === undefined) return;
    const laterCaseMs = await next(first);
    if (laterCaseMs === undefined) return;
    const count = additionalCaseWorkers(firstCaseMs, laterCaseMs, queue.length);
    const others = pool.filter((pw) => pw !== first).slice(0, count);
    await Promise.all([drain(first), ...others.map(async (pw) => { await open(pw); await drain(pw); })]);
  } catch (error) {
    queue.length = 0;
    throw error;
  } finally {
    for (const pw of opened) if (pool.includes(pw)) pw.worker.postMessage({ type: 'session3d-close', key });
  }
}

/** The bridge's jobs (`lib/bridge/analysis.ts`): its staged solves, slices of its influence matrix and groups of its live-load envelopes. */
export type BridgeJob = 'bridge-cases' | 'bridge-influence' | 'bridge-envelopes';

/** How many jobs the pool runs at once, to split a bridge's work into. */
export function poolWidth(): number {
  return pool.length || MAX_WORKERS;
}

/**
 * Run independent jobs of one kind across the pool, warming each cold worker on a job of its own
 * first as `solveParallel` does (`warmPool` does it ahead on a job that costs nothing); `onEach`
 * hears each one finish, in any order, until one fails.
 * @throws PoolUnavailableError when Workers are unavailable — caller should run them itself
 */
/**
 * Bring `count` workers out of their cold start one after another on `warm`, a job that costs next
 * to nothing, so that the jobs after it can all start at once.
 * @throws PoolUnavailableError when Workers are unavailable
 */
export async function warmPool(type: BridgeJob, warm: unknown, count: number): Promise<void> {
  await ensurePool();
  for (const pw of pool.slice(0, count)) if (!pw.warmed) await runJob(type, warm, pw);
}

export async function bridgeJobsInWorkers(type: BridgeJob, inputs: unknown[], onEach?: (i: number) => void): Promise<unknown[]> {
  await ensurePool();
  const out: unknown[] = new Array(inputs.length);
  const queue = inputs.map((input, i) => ({ input, i }));
  const reachable = pool.slice(0, inputs.length);
  let failed = false;
  const done = (i: number) => { if (!failed) onEach?.(i); };
  while (queue.length > 0) {
    const target = reachable.find((pw) => !pw.warmed);
    if (!target) break;
    const { input, i } = queue.shift()!;
    out[i] = await runJob(type, input, target);
    done(i);
  }
  try {
    await Promise.all(queue.map(({ input, i }) => runJob(type, input).then((r) => { out[i] = r; done(i); })));
  } catch (e) {
    failed = true;
    throw e;
  }
  return out;
}

export interface NonlinearSolveOptions {
  signal?: AbortSignal;
  isCancelled?: () => boolean;
  /** Number of native solves completed in this session. */
  onProgress?: (completed: number) => void;
}

export function checkSolveCancelled(options: NonlinearSolveOptions): void {
  if (options.signal?.aborted || options.isCancelled?.()) throw new DOMException('Solve cancelled', 'AbortError');
}

/** Keep the first factorization on one worker across all cases and combinations. */
export async function nonlinearSessionInWorker(options: NonlinearSolveOptions = {}) {
  checkSolveCancelled(options);
  try { await ensurePool(); }
  finally { checkSolveCancelled(options); }
  // Reuse a warm worker; cold sessions share worker 0 rather than start WASM concurrently.
  const target = pool.find(pw => pw.warmed && pw.pending.size === 0) ?? pool[0];
  const sessionId = nextId++;
  let completed = 0, closed = false;
  return {
    async solve(step: NonlinearStep): Promise<any> {
      checkSolveCancelled(options);
      if (closed || !pool.includes(target)) throw new Error('Nonlinear worker session has been closed');
      const input = { ...plainDeepCopy({ ...step, input: undefined }), input: input3DToWireObject(step.input as SolverInput3D) };
      const result = await runJob('nonlinear-step', input, target, { sessionId });
      checkSolveCancelled(options);
      options.onProgress?.(++completed);
      checkSolveCancelled(options);
      return result;
    },
    async free() {
      if (closed) return;
      closed = true;
      if (!pool.includes(target)) return;
      try { await runJob('nonlinear-free', null, target, { sessionId }); }
      catch (error) {
        // Cleanup must not replace a result, refusal or cancellation. Termination also
        // reclaims the WASM instance if native cleanup failed before releasing it.
        retireWorker(target, error instanceof Error ? error : new Error(String(error)));
      }
    },
  };
}

/**
 * Terminate the workers when none has a job, giving back the memory a large job grew their WASM
 * heaps to (it never shrinks); the next job starts a new pool. Returns whether it did.
 */
export function releaseIdlePool(): boolean {
  if (pool.length === 0 || pool.some((pw) => pw.pending.size > 0)) return false;
  destroyPool();
  return true;
}

/** Terminate all workers and clean up the pool. */
export function destroyPool(): void {
  warming = Promise.resolve();
  for (const pw of pool) {
    pw.worker.terminate();
    for (const p of pw.pending.values()) p.reject(new Error('Worker pool destroyed'));
    pw.pending.clear();
  }
  pool = [];
  initPromise = null;
}
