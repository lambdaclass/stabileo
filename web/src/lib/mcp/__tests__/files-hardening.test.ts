/** files.ts under attack in a temporary folder: links, folders on the way, races on the same name, temporary files, sizes; and the session's memory budget. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, symlinkSync, existsSync, mkdirSync, realpathSync, readdirSync, readFileSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readInRoot, resolveInRoot, writeInRoot, listRoot } from '../files';
import { session, STEEL } from './helpers';

let root: string;
let outside: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-fs-root-')));
  outside = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-fs-out-')));
  process.env.STABILEO_MCP_DIR = root;
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
  delete process.env.STABILEO_MCP_DIR;
  delete process.env.STABILEO_MCP_SESSION_MB;
});

const refused = async (p: Promise<unknown>, re: RegExp) => { await expect(p).rejects.toThrow(re); };

describe('confinement', () => {
  it('refuses climbing out, absolute paths elsewhere, the root itself, NUL bytes and very long names', async () => {
    await refused(resolveInRoot('../x.json', ['.json']), /outside the folder/);
    await refused(resolveInRoot('a/../../x.json', ['.json']), /outside the folder/);
    await refused(resolveInRoot(join(outside, 'x.json'), ['.json']), /outside the folder/);
    await refused(resolveInRoot('x\0.json', ['.json']), /not valid/);
    await refused(resolveInRoot(`${'a'.repeat(1100)}.json`, ['.json']), /not valid/);
    await refused(resolveInRoot('x.exe', ['.json']), /must end in/);
  });

  it('refuses a linked folder on the way, at any depth, before making anything', async () => {
    mkdirSync(join(root, 'a'));
    symlinkSync(outside, join(root, 'a', 'out'));
    await refused(writeInRoot('a/out/deeper/x.json', ['.json'], '{}', false), /leads outside/);
    expect(readdirSync(outside)).toEqual([]);
  });

  it('refuses a link as the file, whether it points out or dangles, for reading and for replacing', async () => {
    writeFileSync(join(outside, 'secret.json'), '{"x":1}');
    symlinkSync(join(outside, 'secret.json'), join(root, 'out.json'));
    symlinkSync(join(root, 'nowhere.json'), join(root, 'dangling.json'));
    await refused(readInRoot('out.json', ['.json']), /link to a file outside/);
    await refused(writeInRoot('out.json', ['.json'], '{}', true), /link to a file outside/);
    await refused(writeInRoot('dangling.json', ['.json'], '{}', true), /link to a file outside/);
    expect(readFileSync(join(outside, 'secret.json'), 'utf8')).toBe('{"x":1}');
  });

  it('reads a link that stays inside, and writes through new folders it makes itself', async () => {
    writeFileSync(join(root, 'real.json'), '{"ok":true}');
    symlinkSync(join(root, 'real.json'), join(root, 'alias.json'));
    expect(new TextDecoder().decode((await readInRoot('alias.json', ['.json'])).bytes)).toBe('{"ok":true}');
    const w = await writeInRoot('x/y/z/new.json', ['.json'], '{}', false);
    expect(w.saved).toBe(join('x', 'y', 'z', 'new.json'));
    expect(lstatSync(join(root, 'x', 'y')).isDirectory()).toBe(true);
  });

  it('refuses a folder where a file is expected', async () => {
    mkdirSync(join(root, 'dir.json'));
    await refused(readInRoot('dir.json', ['.json']), /not a file/);
  });
});

describe('no overwrite, even in a race', () => {
  it('of twenty writers of the same new name exactly one succeeds, and no temporary file is left', async () => {
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => writeInRoot('race.json', ['.json'], `{"w":${i}}`, false)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected').every((r) => /already exists/.test(String((r as PromiseRejectedResult).reason)))).toBe(true);
    expect(readdirSync(root).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    expect(JSON.parse(readFileSync(join(root, 'race.json'), 'utf8')).w).toBeTypeOf('number');
  });

  it('a file that appears after the check is not replaced', async () => {
    const p = writeInRoot('late.json', ['.json'], '{"mine":1}', false);
    writeFileSync(join(root, 'late.json'), '{"theirs":1}');
    await p.catch(() => undefined);
    expect(JSON.parse(readFileSync(join(root, 'late.json'), 'utf8'))).toEqual({ theirs: 1 });
    expect(readdirSync(root).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('overwrite replaces whole, leaving no temporary file', async () => {
    await writeInRoot('o.json', ['.json'], '{"v":1}', false);
    await writeInRoot('o.json', ['.json'], '{"v":2}', true);
    expect(readFileSync(join(root, 'o.json'), 'utf8')).toBe('{"v":2}');
    expect(readdirSync(root).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('list_files does not follow links and does not show temporary files', async () => {
    writeFileSync(join(outside, 'a.json'), '{}');
    symlinkSync(outside, join(root, 'linked'));
    writeFileSync(join(root, '.x.json.1.abc.tmp'), '');
    writeFileSync(join(root, 'mine.json'), '{}');
    expect((await listRoot()).files.map((f) => f.name)).toEqual(['mine.json']);
  });
});

describe('the session\'s memory', () => {
  const chain = (n: number) => ({
    nodes: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: i, y: 0, z: 0 })),
    elements: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
    materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ nodeId: 1, type: 'fixed3d' }],
  });

  it('drops the oldest undo history first, and refuses a new model only when the models alone do not fit', async () => {
    process.env.STABILEO_MCP_SESSION_MB = '2';
    const { call, refusal, ws } = session();
    await call('create_model', chain(2000));
    const one = ws.bytes();
    for (let i = 0; i < 6; i++) await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -1 }] });
    expect(ws.bytes()).toBeLessThanOrEqual(2 * 1024 * 1024);
    let made = 1;
    let why = '';
    for (; made < 40; made++) {
      const out = await (async () => { try { await call('copy_model', {}); return null; } catch (e) { return String(e); } })();
      if (out) { why = out; break; }
    }
    expect(why).toMatch(/more than the 2 MB a session keeps/);
    expect(made).toBeGreaterThan(2);
    expect(ws.bytes()).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(one).toBeGreaterThan(100_000);
    expect(await refusal('copy_model', {})).toMatch(/delete_model/);
  });
});
