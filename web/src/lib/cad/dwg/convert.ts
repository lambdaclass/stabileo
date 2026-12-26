/** The few calls of LibreDWG's WebAssembly module a conversion needs. */
export interface LibreDwgModule {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
    stat(path: string): { size: number };
  };
  dwg_write_dxf(input: string, output: string): number;
}

/** LibreDWG's error bits (`include/dwg.h`): from 128 up the drawing could not be read. */
export const DWG_ERR_CRITICAL = 128;
export const DWG_ERR_OUTOFMEM = 8192;

export type DwgConversion =
  | { ok: true; dxf: Uint8Array; warnings: number }
  | { ok: false; reason: 'damaged' | 'outOfMemory' | 'tooComplex' | 'noOutput'; error: number };

const IN = '/drawing.dwg';
const OUT = '/drawing.dxf';

/**
 * A DWG's bytes written out as DXF by LibreDWG, inside its own memory file system; both files are
 * removed whatever happens. The DXF is refused, not truncated, past `maxDxfBytes`.
 */
export function convertDwg(mod: LibreDwgModule, bytes: Uint8Array, maxDxfBytes: number): DwgConversion {
  try {
    mod.FS.writeFile(IN, bytes);
    let error: number;
    try {
      error = mod.dwg_write_dxf(IN, OUT);
    } catch (e) {
      return { ok: false, reason: isOutOfMemory(e) ? 'outOfMemory' : 'damaged', error: -1 };
    }
    if (error >= DWG_ERR_CRITICAL) return { ok: false, reason: error & DWG_ERR_OUTOFMEM ? 'outOfMemory' : 'damaged', error };
    let size: number;
    try { size = mod.FS.stat(OUT).size; } catch { return { ok: false, reason: 'noOutput', error }; }
    if (size === 0) return { ok: false, reason: 'noOutput', error };
    if (size > maxDxfBytes) return { ok: false, reason: 'tooComplex', error };
    return { ok: true, dxf: mod.FS.readFile(OUT), warnings: error };
  } finally {
    for (const p of [IN, OUT]) { try { mod.FS.unlink(p); } catch { /* not written */ } }
  }
}

function isOutOfMemory(e: unknown): boolean {
  const s = String((e as Error)?.message ?? e);
  return /out of memory|Cannot enlarge memory|OOM|RangeError/i.test(s) || e instanceof RangeError;
}
