/** The server's folder is the only place files are read or written, nothing is replaced unasked, and a bundle is checked whole before it is used. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, symlinkSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL, ROLLER_X } from './helpers';

let root: string;
let outside: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-root-')));
  outside = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-outside-')));
  process.env.STABILEO_MCP_DIR = root;
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
  delete process.env.STABILEO_MCP_DIR;
});

const BEAM = {
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }, { id: 3, x: 6, y: 0, z: 0 }],
  elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }],
  load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }],
  loads: [
    ...[1, 2].map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: -10, qZJ: -10, frame: 'global', caseId: 1 } })),
    { type: 'nodal3d', data: { nodeId: 2, fz: -30, caseId: 2 } },
  ],
};

async function bundled() {
  const s = session();
  await s.call('create_model', BEAM);
  await s.call('set_combinations', { combinations: [{ name: 'ULS', factors: { Dead: 1.2, Live: 1.6 } }] });
  const out = await s.call('export_bundle', { file: 'beam.json' });
  return { ...s, out, path: join(root, 'beam.json') };
}

describe('files', () => {
  it('stay inside the folder: no climbing out, no absolute path elsewhere, no link that leads out', async () => {
    const { call, refusal } = session();
    await call('create_model', BEAM);
    expect(await refusal('export_model', { format: 'ded', file: '../escape.ded' })).toMatch(/outside the folder/);
    expect(await refusal('export_model', { format: 'ded', file: join(outside, 'x.ded') })).toMatch(/outside the folder/);
    expect(existsSync(join(outside, 'x.ded'))).toBe(false);
    symlinkSync(outside, join(root, 'link'));
    expect(await refusal('export_model', { format: 'ded', file: 'link/x.ded' })).toMatch(/leads outside/);
    writeFileSync(join(outside, 'secret.txt'), 'node 1 0 0 0');
    symlinkSync(join(outside, 'secret.txt'), join(root, 'model.txt'));
    expect(await refusal('import_model', { file: 'model.txt' })).toMatch(/link to a file outside/);
    expect(await refusal('import_model', { file: '/etc/hosts' })).toMatch(/must end in|outside the folder/);
    expect(await refusal('export_model', { format: 'ded', file: 'x.exe' })).toMatch(/must end in \.ded/);
  });

  it('are not replaced unless the call says overwrite, and are written whole', async () => {
    const { call, refusal } = session();
    await call('create_model', BEAM);
    const first = await call('export_model', { format: 'stabileo_code', file: 'beam.txt' });
    expect(first.saved).toBe('beam.txt');
    const before = readFileSync(join(root, 'beam.txt'), 'utf8');
    await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -1, case: 'Dead' }] });
    expect(await refusal('export_model', { format: 'stabileo_code', file: 'beam.txt' })).toMatch(/already exists/);
    expect(readFileSync(join(root, 'beam.txt'), 'utf8')).toBe(before);
    await call('export_model', { format: 'stabileo_code', file: 'beam.txt', overwrite: true });
    expect(readFileSync(join(root, 'beam.txt'), 'utf8')).not.toBe(before);
    expect(existsSync(join(root, `beam.txt.${process.pid}.tmp`))).toBe(false);
  });

  it('are refused when larger than the cap, before being read', async () => {
    const { refusal } = session();
    writeFileSync(join(root, 'big.txt'), Buffer.alloc(65 * 1024 * 1024, 32));
    expect(await refusal('import_model', { file: 'big.txt' })).toMatch(/the most this server reads or writes is 64 MB/);
  });

  it('list_files names the folder and what is in it, nothing outside', async () => {
    const { call } = session();
    mkdirSync(join(root, 'sub'));
    writeFileSync(join(root, 'sub', 'a.ded'), '{}');
    writeFileSync(join(outside, 'b.ded'), '{}');
    const out = await call('list_files');
    expect(out.folder).toBe(root);
    expect(out.files.map((f: any) => f.name)).toEqual([join('sub', 'a.ded')]);
  });

  it('a plane (2D) project is refused on import instead of being read as 3D', async () => {
    const { refusal, ws } = session();
    const { modelStore } = await import('../../store/model.svelte');
    const { uiStore } = await import('../../store/ui.svelte');
    const { serializeProject } = await import('../../store/file');
    uiStore.analysisMode = '2d';
    modelStore.clear();
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0);
    modelStore.addElement(a, b, 'frame');
    writeFileSync(join(root, 'plane.ded'), serializeProject());
    expect(await refusal('import_model', { file: 'plane.ded' })).toMatch(/plane \(2D\) project/);
    expect(ws.models.size).toBe(0);
  });

  it('model code round trips through a file: the imported model is the exported one', async () => {
    const { call } = session();
    await call('create_model', BEAM);
    const a = await call('solve', { self_weight: false });
    await call('export_model', { format: 'stabileo_code', file: 'beam.txt' });
    const imported = await call('import_model', { file: 'beam.txt' });
    expect(imported.model).toBe('m2');
    const b = await call('solve', { self_weight: false });
    expect(b.cases.map((c: any) => c.reactions_sum_kN)).toEqual(a.cases.map((c: any) => c.reactions_sum_kN));
    expect(b.cases.map((c: any) => c.largest_displacement)).toEqual(a.cases.map((c: any) => c.largest_displacement));
  });
});

describe('reproducibility bundles', () => {
  it('carry model, engine, server, settings, cases, combinations, units, results and digests, and replay bit for bit', async () => {
    const { call, out, path } = await bundled();
    const b = JSON.parse(readFileSync(path, 'utf8'));
    expect(b.format).toBe('stabileo-bundle/2');
    expect(Object.keys(b).sort()).toEqual(['analysis', 'bundle_sha256', 'created', 'digests', 'engine', 'format', 'model', 'results', 'stabileo_mcp', 'units'].sort());
    expect(b.digests.results_sha256).toMatch(/twelve end forces of every member/);
    expect(b.engine.wasmHash).toMatch(/^[0-9a-f]{64}$/);
    expect(b.analysis.combinations[0].name).toBe('ULS');
    expect(b.results.summary.combinations[0].verification.status).toBe('certified');
    expect(out.bundle_sha256).toBe(b.bundle_sha256);
    const r = await call('replay_bundle', { file: 'beam.json' });
    expect(r.identical).toBe(true);
    expect(r.same_engine_build).toBe(true);
    expect(r.integrity).toMatch(/checked/);
  });

  it('changed after export are refused before anything is restored: a result, the model, or the digest itself', async () => {
    const { call, refusal, path, ws } = await bundled();
    const original = readFileSync(path, 'utf8');
    const edit = (fn: (b: any) => void, name: string) => { const b = JSON.parse(original); fn(b); writeFileSync(join(root, name), JSON.stringify(b)); };
    edit((b) => { b.results.summary.combinations[0].reactions_sum_kN.fz = 1; }, 'result.json');
    edit((b) => { b.model.snapshot.nodes[1][1].x = 3.5; }, 'model.json');
    edit((b) => { b.model.snapshot.nodes[1][1].x = 3.5; b.bundle_sha256 = '0'.repeat(64); }, 'digest.json');
    const models = ws.models.size;
    expect(await refusal('replay_bundle', { file: 'result.json' })).toMatch(/changed after it was made/);
    expect(await refusal('replay_bundle', { file: 'model.json' })).toMatch(/changed after it was made/);
    expect(await refusal('replay_bundle', { file: 'digest.json' })).toMatch(/changed after it was made/);
    expect(ws.models.size).toBe(models);
    await call('list_models');
  });

  it('a model edited consistently with a recomputed digest is still caught by the model fingerprint', async () => {
    const { refusal, path } = await bundled();
    const b = JSON.parse(readFileSync(path, 'utf8'));
    b.model.snapshot.nodes[1][1].x = 3.5;
    const { sha256Hex } = await import('../../provenance/sha256');
    const { bundle_sha256: _, ...rest } = b;
    b.bundle_sha256 = sha256Hex(new TextEncoder().encode(JSON.stringify(rest)));
    writeFileSync(join(root, 'forged.json'), JSON.stringify(b));
    expect(await refusal('replay_bundle', { file: 'forged.json' })).toMatch(/does not match its SHA-256/);
  });

  it('damaged, foreign or incomplete files are refused with the reason', async () => {
    const { refusal, path } = await bundled();
    const text = readFileSync(path, 'utf8');
    writeFileSync(join(root, 'cut.json'), text.slice(0, text.length / 2));
    writeFileSync(join(root, 'foreign.json'), JSON.stringify({ hello: 1 }));
    const b = JSON.parse(text); delete b.results;
    writeFileSync(join(root, 'partial.json'), JSON.stringify(b));
    expect(await refusal('replay_bundle', { file: 'cut.json' })).toMatch(/not valid JSON/);
    expect(await refusal('replay_bundle', { file: 'foreign.json' })).toMatch(/not a Stabileo bundle/);
    expect(await refusal('replay_bundle', { file: 'partial.json' })).toMatch(/incomplete/);
    expect(await refusal('replay_bundle', { file: 'missing.json' })).toMatch(/There is no file/);
  });
});
