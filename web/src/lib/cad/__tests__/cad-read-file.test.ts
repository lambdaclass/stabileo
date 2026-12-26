import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { readCadFile, type CadRead } from '../read-file';
import { cadImportProblem } from '../parse';
import type { CadDocument, CadEntity } from '../types';
import { HOUSE } from './fixtures/reference/truth';

const fixture = (name: string) => new File([readFileSync(new URL(`./fixtures/reference/${name}`, import.meta.url))], name);
const ok = (r: CadRead): Extract<CadRead, { ok: true }> => { if (!r.ok) throw new Error(`refused: ${r.failure}`); return r; };

const lines = (doc: CadDocument, layer: string) => doc.entities.filter((e): e is Extract<CadEntity, { kind: 'line' }> => e.kind === 'line' && e.layer === layer);
const round = (v: number) => Math.round(v * 1e6) / 1e6;
const key = (l: Extract<CadEntity, { kind: 'line' }>) => {
  const p = [[round(l.a.x), round(l.a.y)], [round(l.b.x), round(l.b.y)]].sort((u, v) => u[0]! - v[0]! || u[1]! - v[1]!);
  return JSON.stringify(p);
};

describe('readCadFile: the reference house as DWG and DXF', () => {
  it('reads the DXF in its declared code page, so accented text survives', async () => {
    const r = ok(await readCadFile(fixture('house-AC1018.dxf')));
    expect(r.origin.format).toBe('dxf');
    expect(r.origin.encoding).toBe('windows-1252');
    const texts = r.doc.entities.flatMap((e) => (e.kind === 'text' ? [e.value] : []));
    expect(texts.sort()).toEqual([...HOUSE.texts].sort());
    expect(r.doc.origin).toBeUndefined();
  });

  for (const [file, version] of [['house-AC1015.dwg', 'AC1015'], ['house-AC1018.dwg', 'AC1018'], ['house-AC1024.dwg', 'AC1024'], ['house-AC1032.dwg', 'AC1032']] as const) {
    it(`reads ${file} with the drawing the DXF holds`, async () => {
      const r = ok(await readCadFile(fixture(file)));
      expect(r.origin).toMatchObject({ format: 'dwg', version });
      expect(r.doc.origin).toMatchObject({ format: 'dwg', version });
      expect(cadImportProblem(r.doc)).toBeNull();
      expect(r.doc.suggestedUnit).toBe('m');
      expect(r.doc.layers.map((l) => l.name).sort()).toEqual([...HOUSE.layers].sort());
      expect(r.doc.layers.find((l) => l.name === HOUSE.frozenLayer)?.hidden).toBe('frozen');
      expect(r.doc.entities.filter((e) => e.kind === 'insert')).toHaveLength(HOUSE.modelInserts);
      expect(lines(r.doc, 'A-MUROS')).toHaveLength(HOUSE.wallFaceLines.model);
      expect(r.doc.blocks?.NUCLEO?.entities.filter((e) => e.kind === 'line')).toHaveLength(HOUSE.wallFaceLines.core);
      const texts = r.doc.entities.flatMap((e) => (e.kind === 'text' ? [e.value] : []));
      expect(texts.sort()).toEqual([...HOUSE.texts].sort());
      const dxf = ok(await readCadFile(fixture('house-AC1018.dxf'))).doc;
      expect(lines(r.doc, 'A-MUROS').map(key).sort()).toEqual(lines(dxf, 'A-MUROS').map(key).sort());
    });
  }
});

describe('readCadFile: what it refuses, and why', () => {
  const bytes = (name: string, b: Uint8Array | string) => new File([typeof b === 'string' ? b : new Uint8Array(b)], name);

  it('tells an empty file, a binary DXF, a file that is no drawing and an old or unknown DWG apart', async () => {
    expect(await readCadFile(bytes('a.dwg', new Uint8Array(0)))).toMatchObject({ ok: false, failure: 'empty' });
    expect(await readCadFile(bytes('a.dxf', 'AutoCAD Binary DXF\r\n\x1a\0rest'))).toMatchObject({ ok: false, failure: 'binaryDxf' });
    expect(await readCadFile(bytes('a.dwg', 'hello, world'))).toMatchObject({ ok: false, failure: 'notCad' });
    expect(await readCadFile(bytes('a.dwg', 'AC1009' + '\0'.repeat(100)))).toMatchObject({ ok: false, failure: 'dwgTooOld', version: 'AC1009' });
    expect(await readCadFile(bytes('a.dwg', 'AC1099' + '\0'.repeat(100)))).toMatchObject({ ok: false, failure: 'dwgUnknownVersion', version: 'AC1099' });
  });

  it('reads a file by what it holds, not by its name', async () => {
    const dwg = readFileSync(new URL('./fixtures/reference/house-AC1032.dwg', import.meta.url));
    expect(ok(await readCadFile(bytes('plano.dxf', dwg))).origin.format).toBe('dwg');
  });

  it('calls a cut-off DWG damaged rather than reading part of it', async () => {
    const dwg = readFileSync(new URL('./fixtures/reference/house-AC1018.dwg', import.meta.url));
    const r = await readCadFile(bytes('cut.dwg', dwg.subarray(0, 2048)));
    expect(r).toMatchObject({ ok: false, failure: 'damaged', version: 'AC1018' });
  });

  it('refuses a DWG over the size limit before decoding it, and one whose DXF would be over the limit', async () => {
    const dwg = readFileSync(new URL('./fixtures/reference/house-AC1018.dwg', import.meta.url));
    let decoded = 0;
    const counting = async (...args: Parameters<NonNullable<Parameters<typeof readCadFile>[1]>['dwg'] & object>) => {
      decoded++;
      const { decodeDwg } = await import('../dwg/decode');
      return decodeDwg({ bytes: new Uint8Array(args[0]), name: args[1], maxDxfBytes: args[2].maxDxfBytes });
    };
    expect(await readCadFile(bytes('big.dwg', dwg), { limits: { maxDwgBytes: dwg.length - 1 }, dwg: counting })).toMatchObject({ ok: false, failure: 'tooLarge' });
    expect(decoded).toBe(0);
    expect(ok(await readCadFile(bytes('fits.dwg', dwg), { limits: { maxDwgBytes: dwg.length }, dwg: counting })).origin.format).toBe('dwg');
    expect(await readCadFile(bytes('wide.dwg', dwg), { limits: { maxDxfBytes: 30_000 }, dwg: counting })).toMatchObject({ ok: false, failure: 'tooComplex' });
  });

  it('says a file could not be read when anything else goes wrong on the way, and never rejects for it', async () => {
    const dwg = readFileSync(new URL('./fixtures/reference/house-AC1018.dwg', import.meta.url));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = async (): Promise<never> => { throw new TypeError('worker gone'); };
    expect(await readCadFile(bytes('a.dwg', dwg), { dwg: broken })).toEqual({ ok: false, failure: 'readError', fileName: 'a.dwg', format: 'dwg' });
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
    const ac = new AbortController();
    const cut = async (): Promise<never> => { ac.abort(); throw new TypeError('worker gone'); };
    await expect(readCadFile(bytes('a.dwg', dwg), { signal: ac.signal, dwg: cut })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects with AbortError when aborted, before or while decoding', async () => {
    const dwg = readFileSync(new URL('./fixtures/reference/house-AC1018.dwg', import.meta.url));
    const before = new AbortController(); before.abort();
    await expect(readCadFile(bytes('a.dwg', dwg), { signal: before.signal })).rejects.toThrow(/aborted/);
    const during = new AbortController();
    const slow = async () => { during.abort(); return { ok: false as const, reason: 'timeout' as const }; };
    await expect(readCadFile(bytes('a.dwg', dwg), { signal: during.signal, dwg: slow })).rejects.toMatchObject({ name: 'AbortError' });
  });
});
