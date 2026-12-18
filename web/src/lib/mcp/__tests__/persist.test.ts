/**
 * Behind the supervisor, what the assistant is told, what the session holds in memory and what is
 * kept on disk agree: a call whose state cannot be saved is undone in memory and said to be undone,
 * and a restart finds every model it can, naming what it could not.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, realpathSync, readdirSync, existsSync, chmodSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ctl = vi.hoisted(() => ({ full: false }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const writeSync = ((fd: number, buf: Buffer, off: number, len: number, pos: number) => {
    if (ctl.full && (real.fstatSync(fd).mode & 0o777) === 0o600) return 0;
    return real.writeSync(fd, buf, off, len, pos);
  }) as typeof real.writeSync;
  return { ...real, default: { ...real, writeSync }, writeSync };
});

const { session, STEEL } = await import('./helpers');
const { restoreSession } = await import('../persist');
const { Workspace } = await import('../workspace');

let root: string;
let state: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-persist-files-')));
  state = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-persist-state-')));
  process.env.STABILEO_MCP_DIR = root;
  process.env.STABILEO_MCP_STATE_DIR = state;
  ctl.full = false;
});
afterEach(() => {
  try { chmodSync(state, 0o700); } catch { /* gone */ }
  rmSync(root, { recursive: true, force: true });
  rmSync(state, { recursive: true, force: true });
  delete process.env.STABILEO_MCP_DIR;
  delete process.env.STABILEO_MCP_STATE_DIR;
});

const beam = (name: string) => ({
  name,
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
  materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ nodeId: 1, type: 'fixed3d' }],
  loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -1, caseId: 1 } }],
});

const shape = (ws: any) => [...ws.models.values()].map((m: any) => [m.id, m.name, m.revision, m.history.length]);

describe('a call whose state cannot be saved is undone and said to be undone', () => {
  it('a full disk: the edit, the new model and the exported file are not kept, and the next call works', async () => {
    const { call, raw, ws } = session();
    await call('create_model', beam('kept'));
    await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -2 }] });
    const before = shape(ws);
    ctl.full = true;
    for (const [name, args] of [['edit_model', { add_nodal_loads: [{ node: 2, fz: -5 }] }], ['create_model', beam('lost')], ['export_model', { format: 'ded', file: 'lost.ded' }]] as const) {
      const r = await raw(name, args);
      expect(r.isError, name).toBe(true);
      expect(r.content[0]!.text).toMatch(new RegExp(`^${name} was not kept: the session could not be saved for a restart \\(the session state could not be written whole`));
      expect(shape(ws), name).toEqual(before);
    }
    expect(existsSync(join(root, 'lost.ded'))).toBe(false);
    ctl.full = false;
    await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -3 }] });
    expect(shape(ws)[0]![2]).toBe(2);
    const back = new Workspace();
    await restoreSession(back);
    expect(shape(back)).toEqual(shape(ws));
  });

  it('a state folder without write permission: the same', async () => {
    if (process.getuid?.() === 0) return;
    const { call, raw, ws } = session();
    await call('create_model', beam('kept'));
    const before = shape(ws);
    chmodSync(state, 0o500);
    const r = await raw('edit_model', { add_nodal_loads: [{ node: 2, fz: -5 }] });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toMatch(/was not kept.*(EACCES|permission)/);
    expect(shape(ws)).toEqual(before);
    chmodSync(state, 0o700);
    await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -5 }] });
    expect(shape(ws)[0]![2]).toBe(1);
  });
});

describe('a restart finds every model it can, and names what needs attention', () => {
  async function saved() {
    const { call } = session();
    await call('create_model', beam('a'));
    await call('create_model', beam('b'));
    await call('edit_model', { model: 'm2', add_nodal_loads: [{ node: 2, fz: -2 }] });
    await call('create_model', beam('c'));
    return JSON.parse(readFileSync(join(state, 'session.json'), 'utf8'));
  }

  it('intact: every model, its revision and its history', async () => {
    await saved();
    const ws = new Workspace();
    const r = await restoreSession(ws);
    expect(r!.attention).toEqual([]);
    expect(shape(ws)).toEqual([['m1', 'a', 0, 0], ['m2', 'b', 1, 1], ['m3', 'c', 0, 0]]);
  });

  it('one damaged model is set aside and named; the others come back', async () => {
    const s = await saved();
    writeFileSync(join(state, s.files.m2), '{"format":"stabileo-mcp-state/1","model":');
    const ws = new Workspace();
    const r = await restoreSession(ws);
    expect(shape(ws).map((x) => x[0])).toEqual(['m1', 'm3']);
    expect(r!.attention.join(' ')).toMatch(/Model m2: its file .* is damaged and was set aside/);
    expect(readdirSync(state).some((f) => f === `damaged-${s.files.m2}`)).toBe(true);
  });

  it('session.json lost, or damaged, or interrupted while being renamed: rebuilt from the model files, and said', async () => {
    await saved();
    const keep = readFileSync(join(state, 'session.json'), 'utf8');
    rmSync(join(state, 'session.json'));
    let ws = new Workspace();
    let r = await restoreSession(ws);
    expect(shape(ws).map((x) => x[0])).toEqual(['m1', 'm2', 'm3']);
    expect(r!.attention.join(' ')).toMatch(/was missing; the models were recovered from their own files/);
    writeFileSync(join(state, 'session.json'), 'not json');
    ws = new Workspace();
    r = await restoreSession(ws);
    expect(shape(ws).map((x) => x[0])).toEqual(['m1', 'm2', 'm3']);
    expect(r!.attention.join(' ')).toMatch(/damaged; it was set aside as damaged-session\.json/);
    writeFileSync(join(state, 'session.json'), keep);
    writeFileSync(join(state, `.session.json.${process.pid}.tmp`), keep.slice(0, 20));
    ws = new Workspace();
    r = await restoreSession(ws);
    expect(shape(ws).map((x) => x[0])).toEqual(['m1', 'm2', 'm3']);
    expect(r!.attention.join(' ')).toMatch(/unfinished write of the session state/);
    expect(readdirSync(state).some((f) => f.endsWith('.tmp'))).toBe(false);
  });

  it('with session.json lost and two versions of a model on disk, the newest is used and both are named', async () => {
    const s = await saved();
    const older = JSON.parse(readFileSync(join(state, s.files.m2), 'utf8'));
    older.model.revision = 0;
    writeFileSync(join(state, 'model-m2-1-1.json'), JSON.stringify(older));
    rmSync(join(state, 'session.json'));
    const ws = new Workspace();
    const r = await restoreSession(ws);
    expect(shape(ws).find((x) => x[0] === 'm2')![2]).toBe(1);
    expect(r!.attention.join(' ')).toMatch(/Model m2: 2 saved versions were found \(revisions 1, 0\); the newest is used/);
  });
});
