/**
 * A project file states the units and the global axes its engineer reads it in. The server answers
 * in kN, metres and z up whatever it states, for that model and for the others of the session, and
 * gives the statement back with every file and link it writes of the model.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL } from './helpers';
import { readCodeFragment } from '../../model/code/share';
import { projectSetup } from '../../store/project-setup.svelte';
import { restoreSession } from '../persist';
import { Workspace } from '../workspace';
import { callTool } from '../registry';

let root: string, state: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-reading-')));
  state = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-reading-state-')));
  process.env.STABILEO_MCP_DIR = root;
  process.env.STABILEO_MCP_STATE_DIR = state;
});
afterEach(() => {
  for (const d of [root, state]) rmSync(d, { recursive: true, force: true });
  delete process.env.STABILEO_MCP_DIR;
  delete process.env.STABILEO_MCP_STATE_DIR;
});

const frame = {
  name: 'Frame',
  nodes: [[1, 0, 0, 0], [2, 0, 0, 4], [3, 6, 0, 4], [4, 6, 0, 0]].map(([id, x, y, z]) => ({ id, x, y, z })),
  elements: [[1, 1, 2], [2, 2, 3], [3, 3, 4]].map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }], supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }],
  load_cases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'L', type: 'L' }],
  loads: [
    { type: 'distributed3d', data: { elementId: 2, qZI: -8, qZJ: -8, frame: 'global', caseId: 1 } },
    { type: 'nodal3d', data: { nodeId: 2, fx: 12, fy: 5, caseId: 2 } },
  ],
};
const STATED = { units: { system: 'SI', force: 'tf', decimals: { force: 3 } }, axes: { up: '+Y', right: '+X', hand: 'right' } };
const DRAWN = ['model', 'reactions', 'deformed', 'moment', 'shear'] as const;

async function drawings(call: (name: string, args?: Record<string, unknown>) => Promise<any>, model: string): Promise<string[]> {
  const out: string[] = [];
  for (const content of DRAWN) {
    const r = await call('figure', { model, content, case: 'L', file: `${model}-${content}.svg`, overwrite: true });
    out.push(readFileSync(join(root, r.saved), 'utf8'));
  }
  return out;
}
const stated = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8')).setup;

describe('a project read in other units and axes', () => {
  it('is drawn and answered as any other, leaves the other models as they were, and keeps what it states', { timeout: 120_000 }, async () => {
    const { ws, call } = session();
    const first = (await call('create_model', frame)).model;
    const before = await drawings(call, first);
    const [displaced, answered] = [await call('node_results', { model: first, nodes: [2, 4], case: 'L' }), await call('member_results', { model: first, members: [2], case: 'D' })];

    await call('export_model', { format: 'ded', file: 'plain.ded' });
    expect(stated('plain.ded').axes).toBeUndefined();
    const ded = JSON.parse(readFileSync(join(root, 'plain.ded'), 'utf8'));
    writeFileSync(join(root, 'theirs.ded'), JSON.stringify({ ...ded, setup: STATED }));
    const read = await call('import_model', { file: 'theirs.ded' });
    expect(read.project_setup).toContain('global axes with +Y up');
    expect(read.project_setup).toContain('units or decimals of its own');

    expect(await drawings(call, read.model)).toEqual(before);
    expect((await call('node_results', { model: read.model, nodes: [2, 4], case: 'L' })).result).toEqual(displaced.result);
    expect((await call('member_results', { model: read.model, members: [2], case: 'D' })).result).toEqual(answered.result);
    expect(await drawings(call, first)).toEqual(before);
    expect(projectSetup.capture()).toEqual({ units: { system: 'SI' } });

    await call('export_model', { model: read.model, format: 'ded', file: 'back.ded' });
    expect(stated('back.ded')).toEqual(STATED);
    const link = await call('open_in_stabileo', { model: read.model });
    expect(readCodeFragment(link.url.slice(link.url.indexOf('#'))).setup).toEqual(STATED);
    const own = await call('open_in_stabileo', { model: first });
    expect(readCodeFragment(own.url.slice(own.url.indexOf('#'))).setup).toBeUndefined();
    await call('copy_model', { model: read.model });
    await call('export_model', { format: 'ded', file: 'copy.ded' });
    expect(stated('copy.ded')).toEqual(STATED);
    expect(ws.models.get(first)!.setup).toBeUndefined();

    const again = new Workspace();
    await restoreSession(again);
    const reply = await callTool(again, 'export_model', { model: read.model, format: 'ded', file: 'restarted.ded' });
    expect(reply.isError).toBeFalsy();
    expect(stated('restarted.ded')).toEqual(STATED);
  });

  it('a file that is refused leaves the units and axes as they were', async () => {
    const { call, refusal } = session();
    await call('create_model', frame);
    await call('export_model', { format: 'ded', file: 'plain.ded' });
    const ded = JSON.parse(readFileSync(join(root, 'plain.ded'), 'utf8'));
    writeFileSync(join(root, 'plane.ded'), JSON.stringify({ ...ded, setup: STATED, analysisMode: '2d', snapshot: { ...ded.snapshot, elements: [], plates: [], quads: [] } }));
    await refusal('import_model', { file: 'plane.ded' });
    expect(projectSetup.capture()).toEqual({ units: { system: 'SI' } });
  });
});
