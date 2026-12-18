/** files.ts under attack in a temporary folder: links, folders on the way, races on the same name, temporary files, sizes; and the session's memory budget. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, symlinkSync, mkdirSync, realpathSync, readdirSync, readFileSync, lstatSync, existsSync } from 'node:fs';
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
  delete process.env.STABILEO_MCP_MAX_RSS_MB;
  delete process.env.STABILEO_MCP_FILE_MB;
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
    expect(why).toMatch(/more than the 2\.0 MB budget for them \(STABILEO_MCP_SESSION_MB\)/);
    expect(made).toBeGreaterThan(2);
    expect(ws.bytes()).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(one).toBeGreaterThan(100_000);
    expect(await refusal('copy_model', {})).toMatch(/delete_model/);
  });

  it('counts each snapshot once, and the count matches the snapshots after edits, undo and copies', async () => {
    const { call, ws } = session();
    await call('create_model', chain(50));
    for (let i = 0; i < 4; i++) await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -1 }] });
    await call('undo', {});
    await call('copy_model', {});
    let fresh = 0;
    for (const m of ws.models.values()) { fresh += JSON.stringify(m.snapshot).length; for (const h of m.history) fresh += JSON.stringify(h.snapshot).length; }
    expect(ws.bytes()).toBe(fresh);
  });

  it('list_models tells the snapshot estimate apart from the heap, the engine\'s buffers and the resident size', async () => {
    const { call } = session();
    await call('create_model', chain(50));
    await call('solve', { self_weight: false });
    const { memory } = await call('list_models', {});
    expect(memory.snapshots_estimated_bytes).toBeGreaterThan(0);
    expect(memory.snapshots_budget_bytes).toBe(512 * 1024 * 1024);
    expect(memory.rss_bytes).toBeGreaterThan(memory.js_heap_used_bytes);
    expect(memory.external_and_array_buffers_bytes).toBeGreaterThan(0);
    expect(memory.rss_limit_bytes).toBeNull();
    expect(memory.reading).toMatch(/not given back while the process lives/);
  });

  it('with STABILEO_MCP_MAX_RSS_MB set below the process\'s size, no new model is made and nothing new is solved', async () => {
    const { call, refusal } = session();
    await call('create_model', chain(10));
    process.env.STABILEO_MCP_MAX_RSS_MB = '1';
    expect(await refusal('solve', { self_weight: false })).toMatch(/more than the 1 MB set in STABILEO_MCP_MAX_RSS_MB/);
    expect(await refusal('create_model', chain(10))).toMatch(/Restart the server/);
    delete process.env.STABILEO_MCP_MAX_RSS_MB;
    expect((await call('solve', { self_weight: false })).cases.length).toBeGreaterThan(0);
  });

  it('a bundle above the file limit is not written at all; one within it is read back and replayed', async () => {
    const { call, refusal } = session();
    await call('create_model', chain(200));
    process.env.STABILEO_MCP_FILE_MB = '0.01';
    expect(await refusal('export_bundle', { file: 'big.json' })).toMatch(/so it is not written/);
    expect(existsSync(join(root, 'big.json'))).toBe(false);
    expect(readdirSync(root).filter((f) => f.startsWith('.'))).toEqual([]);
    delete process.env.STABILEO_MCP_FILE_MB;
    const out = await call('export_bundle', { file: 'ok.json' });
    process.env.STABILEO_MCP_FILE_MB = String(out.bytes / 1048576 + 1e-6);
    expect((await call('replay_bundle', { file: 'ok.json' })).identical).toBe(true);
  });

  const historyOf = (ws: any) => Object.fromEntries([...ws.models.values()].map((m: any) => [m.id, m.history.map((h: any) => h.change)]));
  const setBudget = (bytes: number) => { process.env.STABILEO_MCP_SESSION_MB = String(bytes / 1048576); };

  it('the oldest undo entry of the session goes first, not the longest history', async () => {
    const { call, ws } = session();
    await call('create_model', chain(100));
    for (const fz of [-1, -2]) await call('edit_model', { add_nodal_loads: [{ node: 2, fz }] });
    await call('create_model', chain(100));
    for (const fz of [-1, -2, -3, -4]) await call('edit_model', { add_nodal_loads: [{ node: 3, fz }] });
    const before = historyOf(ws);
    const m1 = ws.models.get('m1')!;
    setBudget(ws.bytes() + m1.history[0]!.bytes - 1);
    await call('edit_model', { model: 'm2', add_nodal_loads: [{ node: 4, fz: -5 }] });
    const after = historyOf(ws);
    expect(after.m1).toEqual(before.m1.slice(1));
    expect(after.m2!.length).toBe(5);
  });

  it('a creation, an edit or a replay refused for room leaves every model and every undo history as it was', { timeout: 60_000 }, async () => {
    const { call, refusal, ws } = session();
    await call('create_model', chain(250));
    await call('export_bundle', { file: 'big.json' });
    await call('delete_model', { model: 'm1' });
    await call('create_model', chain(60));
    for (const fz of [-1, -2]) await call('edit_model', { add_nodal_loads: [{ node: 2, fz }] });
    await call('create_model', chain(30));
    await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -1 }] });
    const before = historyOf(ws);
    const snapshots = [...ws.models.values()].map((m: any) => [m.id, m.revision, m.bytes]);
    setBudget(ws.bytes() + 1000);
    expect(await refusal('create_model', chain(400))).toMatch(/even without any undo history.*Nothing was changed, the undo history included/);
    expect(await refusal('edit_model', { model: 'm3', add_nodes: Array.from({ length: 4000 }, (_, i) => ({ x: i, y: 1, z: 0 })) })).toMatch(/Nothing was changed/);
    expect(await refusal('replay_bundle', { file: 'big.json' })).toMatch(/session is as it was|Nothing was changed/);
    expect(historyOf(ws)).toEqual(before);
    expect([...ws.models.values()].map((m: any) => [m.id, m.revision, m.bytes])).toEqual(snapshots);
    delete process.env.STABILEO_MCP_SESSION_MB;
    await call('undo', { model: 'm3' });
    expect((await call('list_models', {})).models.map((m: any) => m.id)).toEqual(['m2', 'm3']);
  });
});
