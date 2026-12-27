import type { DwgDecodeResult } from './decode';
import { LIBREDWG_WASM_URL } from './version';

export type DwgWorkerResult = DwgDecodeResult | { ok: false; reason: 'timeout' | 'workerFailed' };

let compiled: Promise<WebAssembly.Module> | null = null;

/** The decoder compiled once per page; each read instantiates it in a worker of its own. */
function compiledDecoder(): Promise<WebAssembly.Module> {
  compiled ??= (async () => {
    const res = await fetch(LIBREDWG_WASM_URL);
    if (!res.ok) throw new Error(`decoder ${res.status}`);
    try {
      return await WebAssembly.compileStreaming(res.clone());
    } catch {
      return WebAssembly.compile(await res.arrayBuffer());
    }
  })().catch((e) => { compiled = null; throw e; });
  return compiled;
}

/**
 * A DWG decoded in a worker that is terminated when it answers, fails, runs past `timeoutMs` or is
 * aborted, so the decoder's memory goes with it every time. `bytes` is transferred, not copied.
 */
export async function decodeDwgInWorker(bytes: ArrayBuffer, name: string, opts: { maxDxfBytes: number; timeoutMs: number; signal?: AbortSignal }): Promise<DwgWorkerResult> {
  if (opts.signal?.aborted) throw new DOMException('aborted', 'AbortError');
  let module: WebAssembly.Module | undefined;
  try { module = await compiledDecoder(); } catch { return { ok: false, reason: 'decoderUnavailable' }; }
  if (opts.signal?.aborted) throw new DOMException('aborted', 'AbortError');
  const worker = new Worker(new URL('./dwg.worker.ts', import.meta.url), { type: 'module' });
  let onAbort: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await new Promise<DwgWorkerResult>((resolve, reject) => {
      onAbort = () => reject(new DOMException('aborted', 'AbortError'));
      opts.signal?.addEventListener('abort', onAbort, { once: true });
      timer = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), opts.timeoutMs);
      worker.onmessage = (e: MessageEvent<DwgDecodeResult>) => resolve(e.data);
      worker.onerror = (e) => { e.preventDefault(); resolve({ ok: false, reason: 'workerFailed' }); };
      worker.onmessageerror = () => resolve({ ok: false, reason: 'workerFailed' });
      worker.postMessage({ bytes: new Uint8Array(bytes), name, maxDxfBytes: opts.maxDxfBytes, module, wasmUrl: LIBREDWG_WASM_URL }, [bytes]);
    });
  } finally {
    worker.terminate();
    if (timer) clearTimeout(timer);
    if (onAbort) opts.signal?.removeEventListener('abort', onAbort);
  }
}
