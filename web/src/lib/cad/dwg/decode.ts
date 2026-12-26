import createLibreDwg from '../../../../node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.js';
import { parseCadDxf } from '../parse';
import { dxfText } from '../source';
import type { CadDocument } from '../types';
import { convertDwg, type LibreDwgModule } from './convert';

/** The decoder's WebAssembly binary: only a DWG ever fetches it. */
export const LIBREDWG_WASM_URL = new URL('../../../../node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm', import.meta.url).href;

export const LIBREDWG_VERSION = '0.10.1';

export interface DwgDecodeRequest {
  bytes: Uint8Array;
  name: string;
  maxDxfBytes: number;
  /** A compiled binary to instantiate instead of fetching and compiling `wasmUrl`. */
  module?: WebAssembly.Module;
  wasmUrl?: string;
}

export type DwgDecodeResult =
  | { ok: true; doc: CadDocument; dxfBytes: number; encoding: string; warnings: number; ms: { init: number; convert: number; parse: number } }
  | { ok: false; reason: 'damaged' | 'outOfMemory' | 'tooComplex' | 'noOutput' | 'decoderUnavailable'; error?: number };

async function instantiate(req: DwgDecodeRequest): Promise<LibreDwgModule> {
  const quiet = { print: () => {}, printErr: () => {} };
  if (req.module) {
    const module = req.module;
    return (await createLibreDwg({
      ...quiet,
      instantiateWasm: (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => {
        void WebAssembly.instantiate(module, imports).then((inst) => done(inst, module));
        return {};
      },
    })) as unknown as LibreDwgModule;
  }
  const url = req.wasmUrl ?? LIBREDWG_WASM_URL;
  return (await createLibreDwg({ ...quiet, locateFile: () => url })) as unknown as LibreDwgModule;
}

/** A DWG's bytes as the same `CadDocument` its DXF would give: decoded once, written as DXF in memory, parsed. */
export async function decodeDwg(req: DwgDecodeRequest): Promise<DwgDecodeResult> {
  const t0 = performance.now();
  let mod: LibreDwgModule;
  try { mod = await instantiate(req); } catch { return { ok: false, reason: 'decoderUnavailable' }; }
  const t1 = performance.now();
  const out = convertDwg(mod, req.bytes, req.maxDxfBytes);
  const t2 = performance.now();
  if (!out.ok) return { ok: false, reason: out.reason, error: out.error };
  const { text, encoding } = dxfText(out.dxf);
  const doc = parseCadDxf(text, req.name);
  return { ok: true, doc, dxfBytes: out.dxf.length, encoding, warnings: out.warnings, ms: { init: t1 - t0, convert: t2 - t1, parse: performance.now() - t2 } };
}
