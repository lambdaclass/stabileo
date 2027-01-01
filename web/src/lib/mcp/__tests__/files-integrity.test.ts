/**
 * A file is published only after every byte reached the disk and read back the same, and one
 * limit holds for reading and writing, so whatever this server writes it can read again.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, realpathSync, readdirSync, existsSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const ctl = vi.hoisted(() => ({ mode: 'normal' as 'normal' | 'short' | 'zero' | 'corrupt' | 'truncate', writes: 0, onWrite: undefined as (() => void) | undefined, onAppend: undefined as (() => void) | undefined }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const writeSync = ((fd: number, buf: Buffer, off: number, len: number, pos: number) => {
    ctl.writes++;
    ctl.onWrite?.();
    if (ctl.mode === 'zero') return 0;
    if (ctl.mode === 'short') return real.writeSync(fd, buf, off, Math.min(len, 777), pos);
    if (ctl.mode === 'truncate') { const n = real.writeSync(fd, buf, off, len, pos); real.ftruncateSync(fd, Math.max(0, off + n - 3)); return n; }
    return real.writeSync(fd, buf, off, len, pos);
  }) as typeof real.writeSync;
  const readFileSync = ((p: string, ...rest: unknown[]) => {
    const b = (real.readFileSync as (...a: unknown[]) => Buffer)(p, ...rest);
    if (ctl.mode === 'corrupt' && String(p).endsWith('.tmp') && Buffer.isBuffer(b) && b.length) b[b.length - 1] ^= 1;
    return b;
  }) as typeof real.readFileSync;
  const appendFileSync = ((...args: Parameters<typeof real.appendFileSync>) => { ctl.onAppend?.(); real.appendFileSync(...args); }) as typeof real.appendFileSync;
  return { ...real, default: { ...real, writeSync, readFileSync, appendFileSync }, writeSync, readFileSync, appendFileSync };
});

const { writeInRoot, readInRoot, maxFileBytes } = await import('../files');

let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-integrity-'))); process.env.STABILEO_MCP_DIR = root; ctl.mode = 'normal'; ctl.writes = 0; ctl.onWrite = ctl.onAppend = undefined; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; delete process.env.STABILEO_MCP_FILE_MB; });

const leftovers = () => readdirSync(root).filter((f) => f.startsWith('.'));
const payload = (n: number) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 31 + 7) % 251));

describe('a write is published whole or not at all', () => {
  it('short writes are continued until every byte is written, and the file reads back identical', async () => {
    ctl.mode = 'short';
    const data = payload(50_000);
    await writeInRoot('short.json', ['.json'], data, false);
    expect(ctl.writes).toBe(Math.ceil(50_000 / 777));
    ctl.mode = 'normal';
    expect(Buffer.from((await readInRoot('short.json', ['.json'])).bytes).equals(data)).toBe(true);
    expect(leftovers()).toEqual([]);
  });

  it('a write of nothing (a full disk) is refused, and neither the file nor a temporary is left', async () => {
    ctl.mode = 'zero';
    await expect(writeInRoot('full.json', ['.json'], payload(1000), false)).rejects.toThrow(/could not be written whole \(0 of 1000 bytes\).*Nothing was saved/);
    expect(existsSync(join(root, 'full.json'))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('a file shorter on disk than what was handed over is refused before it gets its name', async () => {
    ctl.mode = 'truncate';
    await expect(writeInRoot('cut.json', ['.json'], payload(1000), false)).rejects.toThrow(/written with 997 bytes instead of 1000/);
    expect(existsSync(join(root, 'cut.json'))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('a file that does not read back byte for byte is refused, and an existing file it would replace is kept', async () => {
    writeFileSync(join(root, 'keep.json'), 'old');
    ctl.mode = 'corrupt';
    await expect(writeInRoot('keep.json', ['.json'], payload(1000), true)).rejects.toThrow(/did not read back as it was written/);
    ctl.mode = 'normal';
    expect(Buffer.from((await readInRoot('keep.json', ['.json'])).bytes).toString()).toBe('old');
    expect(leftovers()).toEqual([]);
  });
});

describe('what a worker stopped half way leaves to the supervisor', () => {
  it('the temporary is empty until its record says which file it is, and the record names it before it exists', async () => {
    const state = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-state-test-')));
    process.env.STABILEO_MCP_STATE_DIR = state;
    try {
      const record = () => { const dir = join(state, 'temporaries'), [f] = readdirSync(dir); return readFileSync(join(dir, f!), 'utf8').split('\n').map((l) => JSON.parse(l)); };
      const seen: string[] = [];
      ctl.onAppend = () => {
        const [named, identity] = record();
        expect(identity).toBeUndefined();
        expect(leftovers()).toEqual([basename(named.path)]);
        expect(statSync(named.path).size).toBe(0);
        seen.push('named, empty');
      };
      ctl.onWrite = () => {
        const [named, identity] = record(), st = statSync(named.path, { bigint: true });
        expect(identity).toEqual({ ino: String(st.ino), dev: String(st.dev), birth: String(st.birthtimeNs) });
        seen.push('identified');
      };
      await writeInRoot('a.json', ['.json'], payload(1000), false);
      expect(seen).toEqual(['named, empty', 'identified']);
      expect(readdirSync(join(state, 'temporaries'))).toEqual([]);
      expect(leftovers()).toEqual([]);
    } finally {
      delete process.env.STABILEO_MCP_STATE_DIR;
      rmSync(state, { recursive: true, force: true });
    }
  });
});

describe('one limit for reading and writing', () => {
  it('defaults to 64 MB for both, and follows STABILEO_MCP_FILE_MB', () => {
    expect(maxFileBytes()).toBe(64 * 1024 * 1024);
    process.env.STABILEO_MCP_FILE_MB = '0.05';
    expect(maxFileBytes()).toBe(Math.round(0.05 * 1024 * 1024));
  });

  it('every size accepted for writing is accepted for reading, and the first one refused is refused before anything is written', async () => {
    process.env.STABILEO_MCP_FILE_MB = '0.02';
    const max = maxFileBytes();
    for (const n of [1, max - 1, max]) {
      await writeInRoot(`f${n}.json`, ['.json'], payload(n), false);
      expect((await readInRoot(`f${n}.json`, ['.json'])).bytes.length).toBe(n);
    }
    await expect(writeInRoot('over.json', ['.json'], payload(max + 1), false)).rejects.toThrow(/so it is not written/);
    expect(existsSync(join(root, 'over.json'))).toBe(false);
    writeFileSync(join(root, 'foreign.json'), payload(max + 1));
    await expect(readInRoot('foreign.json', ['.json'])).rejects.toThrow(/the most this server reads or writes/);
    expect(leftovers()).toEqual([]);
  });
});
