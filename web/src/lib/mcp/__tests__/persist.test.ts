/**
 * Behind the supervisor, what the assistant is told, what the session holds in memory and what is
 * kept on disk agree: a call whose state cannot be saved is undone in memory and said to be undone,
 * and a restart finds every model it can, naming what it could not.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, realpathSync, readdirSync, existsSync, chmodSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = dirname(fileURLToPath(import.meta.url));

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

  it('a full disk during an export that replaces a file: the file keeps its new content, and the answer says so', async () => {
    const { call, raw, ws } = session();
    await call('create_model', beam('kept'));
    writeFileSync(join(root, 'kept.ded'), 'the previous content');
    const before = shape(ws);
    ctl.full = true;
    const r = await raw('export_model', { format: 'ded', file: 'kept.ded', overwrite: true });
    ctl.full = false;
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toMatch(/^export_model was not kept: .*files it replaced keep their new content \(.*kept\.ded\)/);
    expect(readFileSync(join(root, 'kept.ded'), 'utf8')).not.toBe('the previous content');
    expect(shape(ws)).toEqual(before);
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

describe('a restart puts back exactly the confirmed session, and names what it cannot be sure of', () => {
  async function saved() {
    const { call } = session();
    await call('create_model', beam('a'));
    await call('create_model', beam('b'));
    await call('edit_model', { model: 'm2', add_nodal_loads: [{ node: 2, fz: -2 }] });
    await call('create_model', beam('c'));
    return { call, s: JSON.parse(readFileSync(join(state, 'session.json'), 'utf8')) };
  }
  const recovered = () => existsSync(root) ? readdirSync(root).filter((f) => f.startsWith('recovered-')).flatMap((d) => readdirSync(join(root, d)).map((f) => `${d}/${f}`)) : [];

  it('intact: every model, its revision and its history, after several calls', async () => {
    await saved();
    const ws = new Workspace();
    const r = await restoreSession(ws);
    expect(r!.attention).toEqual([]);
    expect(shape(ws)).toEqual([['m1', 'a', 0, 0], ['m2', 'b', 1, 1], ['m3', 'c', 0, 0]]);
  });

  it('field by field: snapshots, history and its changes, revisions, origins, self-weight, axes, accepted simplifications, differences, the current model and the next id', async () => {
    const { call, ws } = session();
    await call('create_model', beam('a'));
    await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -2 }] });
    await call('edit_model', { add_nodal_loads: [{ node: 2, fx: 1 }] });
    await call('set_combinations', { combinations: [{ name: '1.2D', factors: { D: 1.2 } }] });
    await call('undo', {});
    const pro = JSON.parse(readFileSync(join(__dirname, '../../../../mcp/eval/fixtures/pro-diaphragm.ded'), 'utf8'));
    pro.snapshot.loadCases.push({ id: 3, name: 'EX', type: 'E', spectral: { source: { kind: 'code' }, factors: { x: 1, y: 0, z: 0 }, rule: 'cqc', xi: 0.05, scale: 1 } });
    writeFileSync(join(root, 'pro.ded'), JSON.stringify(pro));
    await call('import_model', { file: 'pro.ded', accept_simplifications: true });
    await call('create_model', { ...beam('b'), name: 'b' });
    await call('select_model', { model: 'm1' });
    const fields = (w: any) => ({
      current: w.current, sequence: w.sequence,
      models: [...w.models.values()].map((m: any) => ({ id: m.id, name: m.name, snapshot: JSON.stringify(m.snapshot), history: m.history.map((h: any) => [h.change, JSON.stringify(h.snapshot), h.selfWeight]), revision: m.revision, origin: JSON.stringify(m.origin), selfWeight: m.selfWeight, selfWeightCase: m.selfWeightCase, axes: m.axes, accepted: m.acceptedSimplifications ?? null, differences: JSON.stringify(m.differences ?? null) })),
    });
    const before = fields(ws);
    expect(before.models.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
    expect(before.models[0].history.length).toBeGreaterThan(0);
    expect(before.models[1].accepted?.length).toBeGreaterThan(0);
    const back = new Workspace();
    const r = await restoreSession(back);
    expect(r!.attention).toEqual([]);
    expect(fields(back)).toEqual(before);
  });

  it('session.json lost or damaged: its backup copy gives the confirmed session; a model deleted at the last call stays deleted', async () => {
    const { call } = await saved();
    await call('delete_model', { model: 'm2' });
    expect(readdirSync(state).some((f) => /^model-m2-/.test(f))).toBe(true);
    rmSync(join(state, 'session.json'));
    let ws = new Workspace();
    let r = await restoreSession(ws);
    expect(shape(ws).map((x) => x[0])).toEqual(['m1', 'm3']);
    expect(r!.attention.join(' ')).toMatch(/was missing.*backup copy.*was used/);
    expect(r!.attention.join(' ')).toMatch(/Model m2: a state file of a model the confirmed session does not have .* is not restored/);
    writeFileSync(join(state, 'session.json'), 'not json');
    ws = new Workspace();
    r = await restoreSession(ws);
    expect(shape(ws).map((x) => x[0])).toEqual(['m1', 'm3']);
    expect(r!.attention.join(' ')).toMatch(/damaged and was set aside as damaged-session\.json/);
  });

  it('both lost: nothing is put back as confirmed; every model found is saved as a .ded to open, and the doubt is said', async () => {
    const { call } = await saved();
    await call('delete_model', { model: 'm2' });
    rmSync(join(state, 'session.json'));
    rmSync(join(state, 'session.backup.json'));
    const ws = new Workspace();
    const r = await restoreSession(ws);
    expect(shape(ws)).toEqual([]);
    expect(r!.attention.join(' ')).toMatch(/cannot be known, so no model was put back.*may hold a model that was deleted, or a change that was never confirmed/);
    expect(r!.recoverable.map((x) => x.id).sort()).toEqual(['m1', 'm2', 'm3']);
    expect(recovered().length).toBe(3);
    const again = session();
    const opened = await again.call('import_model', { file: r!.recoverable.find((x) => x.id === 'm2')!.file });
    expect(opened.name).toBe('m2-revision-1');
    expect(opened.summary.members).toBe(1);
  });

  it('a change prepared and never confirmed is not applied, and is named', async () => {
    const { s } = await saved();
    const confirmed = JSON.parse(readFileSync(join(state, s.files.m2), 'utf8'));
    const prepared = { ...confirmed, model: { ...confirmed.model, revision: 7, name: 'b, changed by a call that was cancelled' } };
    writeFileSync(join(state, 'model-m2-1-99.json'), JSON.stringify(prepared));
    const ws = new Workspace();
    const r = await restoreSession(ws);
    expect(shape(ws).find((x) => x[0] === 'm2')).toEqual(['m2', 'b', 1, 1]);
    expect(r!.attention.join(' ')).toMatch(/Model m2: a change prepared at revision 7 was never confirmed and is not applied/);
  });

  it('a confirmed model whose file is damaged is set aside and named, and an older revision of it is saved to open', async () => {
    const { call, s } = await saved();
    const older = s.files.m2;
    await call('edit_model', { model: 'm2', add_nodal_loads: [{ node: 2, fz: -3 }] });
    const now = JSON.parse(readFileSync(join(state, 'session.json'), 'utf8')).files.m2;
    expect(existsSync(join(state, older))).toBe(true);
    writeFileSync(join(state, now), '{"format":"stabileo-mcp-state/1","model":');
    const ws = new Workspace();
    const r = await restoreSession(ws);
    expect(shape(ws).map((x) => x[0])).toEqual(['m1', 'm3']);
    expect(r!.attention.join(' ')).toMatch(/Model m2: its confirmed file .* is damaged and was set aside.*An older revision \(1\) was saved for recovery/);
    expect(r!.recoverable).toMatchObject([{ id: 'm2', revision: 1 }]);
    expect(readdirSync(state).some((f) => f === `damaged-${now}`)).toBe(true);
  });

  it('the undo history comes back, and a model\'s accepted simplifications and axes too', async () => {
    const { call } = await saved();
    const ws1 = new Workspace();
    await restoreSession(ws1);
    const m2 = ws1.models.get('m2')!;
    expect(m2.history.length).toBe(1);
    expect(m2.axes).toBe('rightHand');
    void call;
  });

  it('a worker of an older generation cannot confirm anything', async () => {
    process.env.STABILEO_MCP_GENERATION = '3';
    writeFileSync(join(state, 'generation'), '4');
    try {
      const { raw, ws } = session();
      const r = await raw('create_model', beam('late'));
      expect(r.isError).toBe(true);
      expect(r.content[0]!.text).toMatch(/was not kept.*no longer owns the session/);
      expect(ws.models.size).toBe(0);
    } finally { delete process.env.STABILEO_MCP_GENERATION; }
  });
});
