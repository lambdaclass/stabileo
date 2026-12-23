/**
 * Web Worker for structural solving (2D and 3D).
 * Each worker loads its own WASM instance and solves independently.
 *
 * Messages:
 *   { type: 'init', wasmModule: WebAssembly.Module }  → initialize WASM (pre-compiled module, structured-cloned)
 *   { type: 'solve',   id: number, input: object }    → 2D solve (SolverInput wire object)
 *   { type: 'solve3d', id: number, input: object }    → 3D solve (SolverInput3D wire object)
 *   { type: 'pdelta3d', id, input, maxIter, tol }      → 3D P-Delta, one load set
 *   { type: 'harmonic3d', id, input: string }           → 3D harmonic sweep (its JSON config)
 *   { type: 'certify2d' | 'certify3d', id, input }      → certificate of a linear solve
 *                                                         ({ certificate, forceBounds, …bounds }, no results)
 *   { type: 'bridge-cases' | 'bridge-influence' | 'bridge-envelopes', id, input }
 *                                                       → a job of the bridge analysis (`lib/bridge/jobs.ts`),
 *                                                         its typed arrays transferred back
 *   { type: 'certify', id, name, input: args }          → any export of the registry in `wasm-solver.ts`
 *                                                         (`isCertifyExport`: certificates, bundles, the
 *                                                         discretization estimate), its results dropped
 *   { type: 'joint', id, input: string }               → finite element analysis of a joint, JSON in and out
 *   { type: 'jointBuckle', id, input: string, modes }  → the modes of buckling of a joint, JSON in and out
 *   { type: 'ground', id, input: string }              → finite element analysis of a ground model, JSON in and out
 * Inputs/outputs are plain JS objects — structured-cloned both ways, no JSON text.
 */

import { finiteObjectWire, certificateOnly, isCertifyExport, readCertifyAnswer, solvePDelta3DWire, HARMONIC_WORKER_UNAVAILABLE } from './wasm-solver';
import { nonlinearWorkerReply, nonlinearWorkerSession } from './nonlinear-worker-session';
import { finishSolve3D } from './solve-finish';
import { runBridgeJobInWorker, type BridgeEngine } from '../bridge/jobs';

let solve_2d: ((input: any) => any) | null = null;
let solve_3d: ((input: any) => any) | null = null;
let solve_pdelta_3d: ((json: string, maxIter: number, tol: number) => string) | null = null;
let certify_linear_2d: ((input: any) => any) | null = null;
let certify_linear_3d: ((input: any) => any) | null = null;
let ready = false;
/** The engine's linear memory: it grows to the largest job and never shrinks, so the pool reads it to know what a job costs. */
let wasmMemory: WebAssembly.Memory | null = null;
const nonlinearSessions = new Map<number, ReturnType<typeof nonlinearWorkerSession>>();
/** The module's exports, for the named `certify` jobs. */
let wasmExports: Record<string, unknown> = {};
let bridgeEngine: BridgeEngine = {};

type Watched = (json: string, watcher?: { progress(json: string): void }) => string;

const PROGRESS_EVERY_MS = 80;

/** Posts an analysis's progress to the page: every change of stage or combination, and otherwise no more often than the page can draw it. */
function watcher(id: number): { progress(json: string): void } {
  let last = -Infinity;
  let part: unknown;
  return {
    progress(json) {
      const at = JSON.parse(json) as { stage?: number; case?: number };
      const now = performance.now();
      const here = at.stage ?? at.case;
      if (here === part && now - last < PROGRESS_EVERY_MS) return;
      part = here;
      last = now;
      self.postMessage({ type: 'progress', id, progress: at });
    },
  };
}

function handleSolve(msg: any, solveFn: ((input: any) => any) | null): void {
  if (!ready || !solveFn) {
    self.postMessage({ type: 'result', id: msg.id, error: 'Worker not initialized' });
    return;
  }
  try {
    // The finiteness guard preserves the old JSON-boundary semantics (NaN/Inf rejected).
    const raw = solveFn(finiteObjectWire(msg.input));
    /* Finished as the main thread finishes it (`solve-finish.ts`). */
    const result = msg.type === 'solve3d' ? finishSolve3D(raw, msg.input) : raw;
    self.postMessage({ type: 'result', id: msg.id, result, wasmBytes: wasmMemory?.buffer.byteLength });
  } catch (err: any) {
    // Engine errors cross the boundary as plain strings (JsValue::from_str),
    // which have no .message — fall back to String() so they are not lost.
    self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
  }
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;

  if (msg.type === 'init') {
    try {
      // Dynamic import so the build doesn't fail when WASM files are absent
      const wasm = await import(/* @vite-ignore */ '../wasm/dedaliano_engine.js');
      solve_2d = wasm.solve_2d;
      solve_3d = wasm.solve_3d;
      solve_pdelta_3d = (wasm as { solve_pdelta_3d?: typeof solve_pdelta_3d }).solve_pdelta_3d ?? null;
      certify_linear_2d = (wasm as { certify_linear_2d?: typeof certify_linear_2d }).certify_linear_2d ?? null;
      certify_linear_3d = (wasm as { certify_linear_3d?: typeof certify_linear_3d }).certify_linear_3d ?? null;

      wasmExports = wasm as unknown as Record<string, unknown>;
      const bridgeExports = wasm as { compute_influence_matrix_3d?: BridgeEngine['influenceMatrix3D']; solve_multi_case_3d?: BridgeEngine['multiCase3D'] };
      bridgeEngine = { influenceMatrix3D: bridgeExports.compute_influence_matrix_3d, multiCase3D: bridgeExports.solve_multi_case_3d };

      const instance = wasm.initSync({ module: msg.wasmModule }) as { memory?: WebAssembly.Memory } | undefined;
      wasmMemory = instance?.memory ?? null;
      ready = true;
      self.postMessage({ type: 'ready' });
    } catch (err: any) {
      self.postMessage({ type: 'error', message: `Worker init failed: ${err.message}` });
    }
    return;
  }

  if (msg.type === 'nonlinear-step' || msg.type === 'nonlinear-free') {
    try {
      if (!ready) throw new Error('Worker not initialized');
      self.postMessage({ type: 'result', id: msg.id, ...nonlinearWorkerReply(nonlinearSessions, wasmExports, msg) });
    } catch (err: any) {
      const cleanup = nonlinearWorkerReply(nonlinearSessions, wasmExports, { type: 'nonlinear-free', sessionId: msg.sessionId });
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err), fatal: cleanup.fatal });
    }
    return;
  }

  if (msg.type === 'bridge-cases' || msg.type === 'bridge-influence' || msg.type === 'bridge-envelopes') {
    try {
      if (!ready) throw new Error('Worker not initialized');
      const result = runBridgeJobInWorker(msg.type, msg.input, bridgeEngine);
      const transfer = result instanceof Float64Array ? [result.buffer]
        : Array.isArray(result) ? result.flatMap((r: { forces?: Float64Array; moves?: Float64Array }) => [r.forces?.buffer, r.moves?.buffer].filter((b): b is ArrayBuffer => !!b)) : [];
      (self as unknown as Worker).postMessage({ type: 'result', id: msg.id, result }, transfer as Transferable[]);
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }

  if (msg.type === 'solve') {
    handleSolve(msg, solve_2d);
    return;
  }

  if (msg.type === 'solve3d') {
    handleSolve(msg, solve_3d);
    return;
  }

  if (msg.type === 'certify2d' || msg.type === 'certify3d') {
    const certify = msg.type === 'certify2d' ? certify_linear_2d : certify_linear_3d;
    if (!ready || !certify) {
      self.postMessage({ type: 'result', id: msg.id, error: 'Worker certificate not available' });
      return;
    }
    try {
      // Only the certificate crosses back: the results are the solve's, already on screen.
      self.postMessage({ type: 'result', id: msg.id, result: certificateOnly(certify(finiteObjectWire(msg.input))) });
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }

  if (msg.type === 'certify') {
    const name = String(msg.name ?? '');
    // The main thread's registry, not a name pattern of our own (`isCertifyExport`).
    const fn = isCertifyExport(name) ? wasmExports[name] : undefined;
    if (!ready || typeof fn !== 'function') {
      self.postMessage({ type: 'result', id: msg.id, error: `Worker certificate ${name} not available` });
      return;
    }
    try {
      const args: unknown[] = Array.isArray(msg.input) ? msg.input : [];
      const wireArgs = args.map(a => a && typeof a === 'object' ? finiteObjectWire(a) : a);
      self.postMessage({ type: 'result', id: msg.id, result: readCertifyAnswer(name, (fn as (...a: unknown[]) => unknown)(...wireArgs)) });
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }

  if (msg.type === 'harmonic3d') {
    const harmonic = wasmExports.solve_harmonic_3d as ((json: string) => string) | undefined;
    if (!ready || !harmonic) {
      self.postMessage({ type: 'result', id: msg.id, error: HARMONIC_WORKER_UNAVAILABLE });
      return;
    }
    try {
      self.postMessage({ type: 'result', id: msg.id, result: JSON.parse(harmonic(msg.input)) });
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }

  if (__PUBLIC_FEATURES__.proGroundFe && msg.type === 'ground') {
    const analyze = wasmExports.analyze_soil;
    if (!ready || typeof analyze !== 'function') {
      self.postMessage({ type: 'result', id: msg.id, error: 'Worker ground analysis not available' });
      return;
    }
    try {
      self.postMessage({ type: 'result', id: msg.id, result: (analyze as Watched)(msg.input, msg.watch ? watcher(msg.id) : undefined) });
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }

  if (__PUBLIC_FEATURES__.proJointFe && msg.type === 'joint') {
    const analyze = wasmExports.analyze_joint;
    if (!ready || typeof analyze !== 'function') {
      self.postMessage({ type: 'result', id: msg.id, error: 'Worker joint analysis not available' });
      return;
    }
    try {
      self.postMessage({ type: 'result', id: msg.id, result: (analyze as Watched)(msg.input, msg.watch ? watcher(msg.id) : undefined) });
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }

  if (__PUBLIC_FEATURES__.proJointFe && msg.type === 'jointBuckle') {
    const buckle = wasmExports.buckle_joint;
    if (!ready || typeof buckle !== 'function') {
      self.postMessage({ type: 'result', id: msg.id, error: 'Worker joint buckling not available' });
      return;
    }
    try {
      self.postMessage({ type: 'result', id: msg.id, result: (buckle as (json: string, modes: number) => string)(msg.input, msg.modes) });
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }

  if (msg.type === 'pdelta3d') {
    if (!ready || !solve_pdelta_3d) {
      self.postMessage({ type: 'result', id: msg.id, error: 'Worker P-Delta not available' });
      return;
    }
    try {
      const { maxIter, tol: tolerance } = msg;
      const result = solvePDelta3DWire(msg.input, maxIter, tolerance, solve_pdelta_3d);
      self.postMessage({ type: 'result', id: msg.id, result });
    } catch (err: any) {
      self.postMessage({ type: 'result', id: msg.id, error: err?.message ?? String(err) });
    }
    return;
  }
};
