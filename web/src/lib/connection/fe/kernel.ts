/** The engine's `analyze_joint` and `preview_joint` entry points, registered by WASM initialisation. */
import { EngineCheckError, EngineUnavailableError } from '../../engine/engine-unavailable';
import type { FeBuckling, FeGridConvergence, FeGridStudyInput, FeJointGeometry, FeJointInput, FeJointResult } from './types';

type JsonFn = (json: string) => string;
type BuckleFn = (json: string, modes: number) => string;

let analyze: JsonFn | null = null;
let preview: JsonFn | null = null;
let buckle: BuckleFn | null = null;
let grid: JsonFn | null = null;

export function registerJointFeKernel(fns: { analyze: JsonFn | null; preview: JsonFn | null; buckle?: BuckleFn | null; grid?: JsonFn | null }): void {
  analyze = fns.analyze;
  preview = fns.preview;
  buckle = fns.buckle ?? null;
  grid = fns.grid ?? null;
}

export function jointFeAvailable(): boolean { return analyze !== null && preview !== null; }

const ANALYSIS = 'the finite element analysis of the joint';

/** The input as the engine reads it; a number that is not finite is refused here, where it can be named. */
export function jointFeJson(input: FeJointInput, what = ANALYSIS): string {
  const nonFinite: string[] = [];
  const json = JSON.stringify(input, (key, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) nonFinite.push(`${key} = ${v}`);
    return v;
  });
  if (nonFinite.length) throw new EngineCheckError(what, `non-finite input: ${nonFinite.join(', ')}`);
  return json;
}

function call<T>(fn: JsonFn | null, what: string, input: FeJointInput): T {
  if (!fn) throw new EngineUnavailableError(what);
  const json = jointFeJson(input, what);
  let raw: string;
  try { raw = fn(json); }
  catch (e) { throw new EngineCheckError(what, e instanceof Error ? e.message : String(e)); }
  return JSON.parse(raw) as T;
}

/** Assemble the joint and analyse it under every combination. */
export function analyzeJointFe(input: FeJointInput): FeJointResult {
  return call<FeJointResult>(analyze, ANALYSIS, input);
}

/** The joint as the engine assembles it, without analysing it. */
export function previewJointFe(input: FeJointInput): FeJointGeometry {
  return call<FeJointGeometry>(preview, 'the geometry of the joint', input);
}

/** The first `modes` modes of buckling of the joint, its steel kept elastic, under every combination. */
export function buckleJointFe(input: FeJointInput, modes: number): FeBuckling {
  const what = 'the buckling analysis of the joint';
  if (!buckle) throw new EngineUnavailableError(what);
  const json = jointFeJson(input, what);
  let raw: string;
  try { raw = buckle(json, modes); }
  catch (e) { throw new EngineCheckError(what, e instanceof Error ? e.message : String(e)); }
  return JSON.parse(raw) as FeBuckling;
}

/** Whether a quantity found on three or four meshes has stopped depending on the mesh (the engine's grid convergence index). */
export function gridConvergenceFe(input: FeGridStudyInput): FeGridConvergence {
  const what = 'the mesh convergence study';
  if (!grid) throw new EngineUnavailableError(what);
  let raw: string;
  try { raw = grid(JSON.stringify(input)); }
  catch (e) { throw new EngineCheckError(what, e instanceof Error ? e.message : String(e)); }
  return JSON.parse(raw) as FeGridConvergence;
}
