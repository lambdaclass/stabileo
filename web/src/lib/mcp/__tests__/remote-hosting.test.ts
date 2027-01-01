/** What the server says and gives when it runs behind the remote gateway, against what it says on the engineer's machine. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL } from './helpers';
import { MCP_INSTRUCTIONS, remoteInstructions } from '../registry';

const column = { nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }], materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], supports: [{ nodeId: 1, type: 'fixed3d' }] };
let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-host-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); for (const k of ['STABILEO_MCP_DIR', 'STABILEO_MCP_FILES_URL', 'STABILEO_MCP_KEPT_FOR']) delete process.env[k]; });

describe('files', () => {
  it('carry a download link behind the gateway, and none on the engineer\'s machine', async () => {
    const { call, refusal } = session();
    await call('create_model', column);
    expect(await call('export_model', { format: 'ded', file: 'a.ded' })).not.toHaveProperty('download');
    expect((await call('list_files')).folder).toBe(root);
    process.env.STABILEO_MCP_FILES_URL = 'https://mcp.example/files/tok/';
    expect((await call('export_model', { format: 'ded', file: 'sub/viga ñ.ded' })).download).toBe('https://mcp.example/files/tok/sub/viga%20%C3%B1.ded');
    const listed = await call('list_files');
    expect(listed.folder).not.toContain(root);
    expect(listed.files.map((f: { download: string }) => f.download)).toContain('https://mcp.example/files/tok/a.ded');
    expect(await refusal('import_model', { file: '../x.ded' })).not.toContain(root);
  });

  it('a project given as text is the project the file holds', async () => {
    const { call } = session();
    await call('create_model', column);
    await call('edit_model', { add_nodal_loads: [{ node: 2, fx: 7 }] });
    await call('export_model', { format: 'ded', file: 'a.ded' });
    await call('import_model', { text: readFileSync(join(root, 'a.ded'), 'utf8'), name: 'from text' });
    expect((await call('solve', { self_weight: false })).cases[0].reactions_sum_kN.fx).toBeCloseTo(-7, 6);
    expect((await call('list_models')).models).toHaveLength(2);
  });
});

it('a remote assistant is not told that nothing leaves the machine, and is told how long its models are kept', () => {
  process.env.STABILEO_MCP_KEPT_FOR = '24 hours';
  const remote = remoteInstructions();
  expect(MCP_INSTRUCTIONS).toMatch(/on this machine; nothing is sent anywhere/);
  expect(remote).not.toMatch(/on this machine|nothing is sent anywhere/);
  expect(remote).toMatch(/deleted 24 hours after its last use/);
  expect(remote).toMatch(/download link/);
  for (const shared of [/Design code checks/, /Name the load case or combination/]) { expect(remote).toMatch(shared); expect(MCP_INSTRUCTIONS).toMatch(shared); }
});
