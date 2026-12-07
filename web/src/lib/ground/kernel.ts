/** The engine's `analyze_soil` and `preview_soil` entry points, registered by WASM initialisation. */
import { EngineCheckError, EngineUnavailableError } from '../engine/engine-unavailable';
import type { SoilInput, SoilMesh, SoilResult } from './engine-types';

type JsonFn = (json: string) => string;

let analyze: JsonFn | null = null;
let preview: JsonFn | null = null;

export function registerGroundKernel(fns: { analyze: JsonFn | null; preview: JsonFn | null }): void {
  analyze = fns.analyze;
  preview = fns.preview;
}

export function groundKernelAvailable(): boolean { return analyze !== null && preview !== null; }

const ANALYSIS = 'the finite element analysis of the ground';

/** The input as the engine reads it; a number that is not finite is refused here, where it can be named. */
export function groundJson(input: SoilInput, what = ANALYSIS): string {
  const nonFinite: string[] = [];
  const json = JSON.stringify(input, (key, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) nonFinite.push(`${key} = ${v}`);
    return v;
  });
  if (nonFinite.length) throw new EngineCheckError(what, `non-finite input: ${nonFinite.join(', ')}`);
  return json;
}

function call<T>(fn: JsonFn | null, what: string, input: SoilInput): T {
  if (!fn) throw new EngineUnavailableError(what);
  const json = groundJson(input, what);
  let raw: string;
  try { raw = fn(json); }
  catch (e) { throw new EngineCheckError(what, e instanceof Error ? e.message : String(e)); }
  return JSON.parse(raw) as T;
}

export function analyzeGround(input: SoilInput): SoilResult {
  return call<SoilResult>(analyze, ANALYSIS, input);
}

/** The mesh of the ground model, without analysing it. */
export function previewGround(input: SoilInput): SoilMesh {
  return call<SoilMesh>(preview, 'the mesh of the ground', input);
}
