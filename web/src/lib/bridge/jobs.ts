/**
 * The bridge analysis's heavy work as self-contained jobs, so it can run in the solver pool's
 * workers side by side (`analysis.ts`) and, where there are none, on the calling thread: the
 * staged solves of the dead loads, slices of the deck's influence matrix by load node, and groups
 * of live-load envelopes. Inputs and outputs are plain data: wire solver inputs, typed arrays.
 */
import { finiteObjectWire, finiteWireJson, type InfluenceTarget3D } from '../engine/wasm-solver';
import { LIVE_LOAD } from './codes';
import { liveEnvelope, type LiveOptions, type ResponseKind, type Sampling } from './live-load';
import { lm1Envelope, notionalLanes } from './lm1';
import type { BridgeCode } from './spec';

export interface CasesJob { solver: Record<string, unknown>; cases: Array<{ name: string; loads: unknown[] }> }
/** Per case: [elementId, nStart, nEnd, myStart, myEnd, vzStart, vzEnd, vyStart] per member and [nodeId, ux, uy] per node, flat. */
/** Per member: id, then N, My, Vz at its start and end, Vy at its start and end, Mz and T (Mx) at its start and end. */
export const FORCE_STRIDE = 13;

export interface CasesResult { name: string; forces: Float64Array; moves: Float64Array }
export interface InfluenceJob { solver: Record<string, unknown>; loadNodes: number[]; targets: InfluenceTarget3D[] }
export interface EnvelopeJob {
  /** The influence rows the items read, `rows[r * cols + k]`. */
  rows: Float64Array; cols: number;
  smp: Sampling; code: BridgeCode; live: Omit<LiveOptions, 'code'>;
  /** Each item: its response as a combination of rows, and the side that is negative bending. */
  /** `deflection`: loaded as 3.6.1.3.2 asks for a deflection. */
  items: Array<{ refs: Array<[number, number]>; hog: ResponseKind['hog']; deflection?: boolean }>;
}

export interface BridgeEngine {
  influenceMatrix3D?: (json: string) => string;
  multiCase3D?: (config: unknown) => unknown;
}

export function runCasesJob(job: CasesJob, solveMultiCase: (config: unknown) => any): CasesResult[] {
  const r = solveMultiCase({ solver: job.solver, loadCases: job.cases, combinations: [{ name: 'all', factors: { [job.cases[0]!.name]: 1 } }] });
  return (r.caseResults ?? []).map((cr: any): CasesResult => {
    const ef = cr.results.elementForces as any[], ds = cr.results.displacements as any[];
    const forces = new Float64Array(ef.length * FORCE_STRIDE), moves = new Float64Array(ds.length * 4);
    ef.forEach((f, i) => forces.set([
      f.elementId, f.nStart, f.nEnd, f.myStart, f.myEnd, f.vzStart, f.vzEnd, f.vyStart ?? 0,
      f.vyEnd ?? 0, f.mzStart ?? 0, f.mzEnd ?? 0, f.mxStart ?? 0, f.mxEnd ?? 0,
    ], i * FORCE_STRIDE));
    ds.forEach((d, i) => moves.set([d.nodeId, d.ux, d.uy, d.uz], i * 4));
    return { name: cr.name, forces, moves };
  });
}

/** Per item: the characteristic largest and smallest effect, then the frequent ones (Eurocode; the characteristic again otherwise). */
export const ENVELOPE_STRIDE = 4;

export function runEnvelopeJob(job: EnvelopeJob): Float64Array {
  const out = new Float64Array(job.items.length * ENVELOPE_STRIDE), combo = new Float64Array(job.cols);
  const live: LiveOptions = { ...job.live, code: LIVE_LOAD[job.code] };
  const lanes = notionalLanes(job.live.roadway ?? 0);
  job.items.forEach((it, i) => {
    combo.fill(0);
    for (const [c, r] of it.refs) { const base = r * job.cols; for (let k = 0; k < job.cols; k++) combo[k] += c * job.rows[base + k]!; }
    const e = job.code === 'eurocode'
      ? lm1Envelope(combo, job.smp, lanes)
      : (() => { const x = liveEnvelope(combo, job.smp, { hog: it.hog }, it.deflection ? { ...live, deflection: true } : live); return { ...x, freqMax: x.max, freqMin: x.min }; })();
    out.set([e.max, e.min, e.freqMax, e.freqMin], ENVELOPE_STRIDE * i);
  });
  return out;
}

/** A job as the solver worker runs it, on the WASM module's own exports. */
export function runBridgeJobInWorker(type: string, input: unknown, engine: BridgeEngine): unknown {
  if (type === 'bridge-envelopes') return runEnvelopeJob(input as EnvelopeJob);
  if (type === 'bridge-influence') {
    const fn = engine.influenceMatrix3D;
    if (!fn) throw new Error('WASM influence matrix 3D not available.');
    return Float64Array.from((JSON.parse(fn(finiteWireJson(input))) as { values: number[] }).values);
  }
  if (type === 'bridge-cases') {
    const fn = engine.multiCase3D;
    if (!fn) throw new Error('WASM multi-case 3D solver not available.');
    return runCasesJob(input as CasesJob, (config) => fn(finiteObjectWire(config)));
  }
  throw new Error(`Unknown bridge job ${type}`);
}
