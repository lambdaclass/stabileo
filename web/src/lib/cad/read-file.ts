import { parseCadDxf } from './parse';
import { cadFormatOfName, dxfText, sniffCadBytes, type CadFormat } from './source';
import type { CadDocument } from './types';
import type { DwgDecodeResult } from './dwg/decode';
import { LIBREDWG_VERSION } from './dwg/version';

export const CAD_LIMITS = {
  /** A DWG past this is refused before it is decoded. */
  maxDwgBytes: 40 * 1024 * 1024,
  /** A DXF, or the DXF a DWG is written out as, past this is refused before it is parsed. */
  maxDxfBytes: 200 * 1024 * 1024,
  /** A DWG still decoding after this is stopped. */
  dwgTimeoutMs: 120_000,
};
export type CadLimits = typeof CAD_LIMITS;

export type CadReadFailure =
  | 'empty' | 'notCad' | 'binaryDxf' | 'dwgTooOld' | 'dwgUnknownVersion'
  | 'tooLarge' | 'tooComplex' | 'damaged' | 'outOfMemory' | 'timeout' | 'decoderUnavailable' | 'readError';

export interface CadOrigin {
  format: CadFormat;
  fileName: string;
  bytes: number;
  encoding: string;
  /** DWG only: the version string of its header and the release it names, and the decoder that read it. */
  version?: string;
  release?: string;
  decoder?: string;
  /** DWG only: the size of the DXF it was written out as, and LibreDWG's non-critical error bits. */
  dxfBytes?: number;
  decoderWarnings?: number;
  ms: { read: number; decode?: number; parse: number };
}

export type CadRead =
  | { ok: true; doc: CadDocument; origin: CadOrigin }
  | { ok: false; failure: CadReadFailure; fileName: string; format: CadFormat | null; version?: string };

export interface DwgBackend {
  (bytes: ArrayBuffer, name: string, opts: { maxDxfBytes: number; timeoutMs: number; signal?: AbortSignal }): Promise<DwgDecodeResult | { ok: false; reason: 'timeout' | 'workerFailed' }>;
}

/** In a browser, a worker of its own per read; where there are no workers (tests), the same decoder in process. */
const defaultDwgBackend: DwgBackend = async (bytes, name, opts) => {
  if (typeof Worker !== 'undefined' && typeof window !== 'undefined') {
    const { decodeDwgInWorker } = await import('./dwg/client');
    return decodeDwgInWorker(bytes, name, opts);
  }
  const { decodeDwg } = await import('./dwg/decode');
  return decodeDwg({ bytes: new Uint8Array(bytes), name, maxDxfBytes: opts.maxDxfBytes });
};

export interface CadReadOptions { signal?: AbortSignal; limits?: Partial<CadLimits>; dwg?: DwgBackend }

const aborted = () => new DOMException('aborted', 'AbortError');

/**
 * A DXF or DWG file read into a `CadDocument`, told apart by its bytes. A DWG is decoded by
 * LibreDWG in a worker loaded only then. The result is a document, possibly with problems of its
 * own for `cadImportProblem`, or the reason none could be made. Only an abort rejects, with `AbortError`:
 * whatever else is thrown on the way is a file that could not be read.
 */
export async function readCadFile(file: Blob & { name: string }, opts: CadReadOptions = {}): Promise<CadRead> {
  try {
    return await readFile(file, opts);
  } catch (e) {
    if (opts.signal?.aborted) throw aborted();
    console.error(e);
    return { ok: false, failure: 'readError', fileName: file.name, format: cadFormatOfName(file.name) };
  }
}

async function readFile(file: Blob & { name: string }, opts: CadReadOptions): Promise<CadRead> {
  const limits = { ...CAD_LIMITS, ...opts.limits };
  const named = cadFormatOfName(file.name);
  const fail = (failure: CadReadFailure, format: CadFormat | null = named, version?: string): CadRead => ({ ok: false, failure, fileName: file.name, format, ...(version ? { version } : {}) });
  if (opts.signal?.aborted) throw aborted();
  if (file.size === 0) return fail('empty');
  if (file.size > Math.max(limits.maxDwgBytes, limits.maxDxfBytes)) return fail('tooLarge');
  const t0 = performance.now();
  let buffer: ArrayBuffer;
  try { buffer = await file.arrayBuffer(); } catch { return fail('readError'); }
  if (opts.signal?.aborted) throw aborted();
  const read = performance.now() - t0;
  const bytes = new Uint8Array(buffer);
  const kind = sniffCadBytes(bytes);
  switch (kind.kind) {
    case 'empty': return fail('empty');
    case 'binaryDxf': return fail('binaryDxf', 'dxf');
    case 'dwgTooOld': return fail('dwgTooOld', 'dwg', kind.version);
    case 'dwgUnknown': return fail('dwgUnknownVersion', 'dwg', kind.version);
    case 'unknown':
      // A file named .dxf goes to the DXF parser whatever it holds, which says what is wrong with it.
      if (named !== 'dxf') return fail('notCad');
    // falls through
    case 'dxf': {
      if (bytes.length > limits.maxDxfBytes) return fail('tooLarge', 'dxf');
      const t1 = performance.now();
      const { text, encoding } = dxfText(bytes);
      const doc = parseCadDxf(text, file.name);
      return { ok: true, doc, origin: { format: 'dxf', fileName: file.name, bytes: bytes.length, encoding, ms: { read, parse: performance.now() - t1 } } };
    }
    case 'dwg': {
      const size = bytes.length;
      if (size > limits.maxDwgBytes) return fail('tooLarge', 'dwg', kind.version);
      const t1 = performance.now();
      const r = await (opts.dwg ?? defaultDwgBackend)(buffer, file.name, { maxDxfBytes: limits.maxDxfBytes, timeoutMs: limits.dwgTimeoutMs, signal: opts.signal });
      if (opts.signal?.aborted) throw aborted();
      if (!r.ok) {
        const failure: CadReadFailure = r.reason === 'noOutput' ? 'damaged' : r.reason === 'workerFailed' ? 'outOfMemory' : r.reason;
        return fail(failure, 'dwg', kind.version);
      }
      const doc: CadDocument = { ...r.doc, origin: { format: 'dwg', version: kind.version, release: kind.release } };
      return {
        ok: true, doc,
        origin: {
          format: 'dwg', fileName: file.name, bytes: size, encoding: r.encoding, version: kind.version, release: kind.release,
          decoder: `LibreDWG (libredwg-web ${LIBREDWG_VERSION})`, dxfBytes: r.dxfBytes, decoderWarnings: r.warnings,
          ms: { read, decode: performance.now() - t1 - r.ms.parse, parse: r.ms.parse },
        },
      };
    }
  }
}

/** The `t()` key that tells the reader why a file could not be read. */
export const cadReadFailureKey = (f: CadReadFailure): string => `cad.read.${f}`;
