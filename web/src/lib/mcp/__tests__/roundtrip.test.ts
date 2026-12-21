/**
 * A model saved as .ded and as a reproducibility bundle in one session, and opened in a new one:
 * the same geometry, the same hypotheses (cases, combinations, which case carries the self-weight,
 * axes), the same results to the last reported figure, and the provenance of the build that made it.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL } from './helpers';

let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-roundtrip-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

const portal = {
  name: 'Pórtico de ida y vuelta',
  nodes: [[1, 0, 0, 0], [2, 0, 0, 4], [3, 6, 0, 4], [4, 6, 0, 0], [5, 6, 5, 4], [6, 6, 5, 0]].map(([id, x, y, z]) => ({ id, x, y, z })),
  elements: [[1, 1, 2], [2, 2, 3], [3, 3, 4], [4, 3, 5], [5, 5, 6]].map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: id === 2 || id === 4 ? 2 : 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }, { id: 2, name: 'IPE 300' }],
  supports: [1, 4, 6].map((n, i) => ({ id: i + 1, nodeId: n, type: 'fixed3d' })),
  load_cases: [{ id: 1, name: 'G1', type: 'D' }, { id: 2, name: 'G2', type: 'D' }, { id: 3, name: 'Q', type: 'L' }],
  loads: [
    { type: 'distributed3d', data: { elementId: 2, qZI: -8, qZJ: -8, frame: 'global', caseId: 1 } },
    { type: 'distributed3d', data: { elementId: 4, qZI: -3, qZJ: -3, frame: 'global', caseId: 2 } },
    { type: 'distributed3d', data: { elementId: 2, qZI: -5, qZJ: -5, frame: 'global', caseId: 3 } },
    { type: 'nodal3d', data: { nodeId: 3, fx: 4, fy: -2, caseId: 3 } },
  ],
};

/** What names a model in its session (its id, revision and name) differs by design between the two sessions; everything else must not. */
const plain = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'model' || k === 'revision' || k === 'model_revision' || k === 'name' && typeof v === 'string' && /ida y vuelta|portico/i.test(v) ? undefined : v)));
const readBack = async (call: any) => {
  const parts: Record<string, unknown> = {};
  for (const part of ['nodes', 'members', 'supports', 'loads', 'materials', 'sections']) { const { model: _m, revision: _r, name: _n, ...rest } = await call('get_model', { part }); parts[part] = rest; }
  const summary = await call('get_model', {});
  const solved = await call('solve', {});
  const reactions = (await call('node_results', { nodes: [1, 4, 6], combination: '1.2D+1.6L' })).result.reactions;
  const forces = (await call('member_results', { members: [1, 2, 3, 4, 5], combination: '1.2D+1.6L' })).result.members.map((m: any) => [m.member, m.extremes]);
  return plain({ parts, summary, solved, reactions, forces, provenance: solved.provenance });
};

describe('saved and opened again in a new session', () => {
  it('a .ded gives the same geometry, hypotheses and results, and the bundle replays bit for bit with the build named', { timeout: 120_000 }, async () => {
    const a = session();
    await a.call('create_model', portal);
    await a.call('set_combinations', { combinations: [{ name: '1.2D+1.6L', factors: { G1: 1.2, G2: 1.2, Q: 1.6 } }, { name: '1.4D', factors: { G1: 1.4, G2: 1.4 } }] });
    const first = await readBack(a.call);
    expect(first.solved.self_weight?.case ?? first.solved.self_weight).toBeDefined();
    await a.call('export_model', { format: 'ded', file: 'portico.ded' });
    const bundle = await a.call('export_bundle', { file: 'portico.json' });

    const b = session();
    expect((await b.call('list_models')).models).toEqual([]);
    await b.call('import_model', { file: 'portico.ded' });
    const second = await readBack(b.call);
    expect(second.parts).toEqual(first.parts);
    expect(second.summary).toEqual(first.summary);
    expect(second.solved).toEqual(first.solved);
    expect(second.reactions).toEqual(first.reactions);
    expect(second.forces).toEqual(first.forces);
    expect(second.provenance).toEqual(first.provenance);
    expect(second.provenance.model_sha256).toMatch(/^[0-9a-f]{64}$/);

    const replay = await b.call('replay_bundle', { file: 'portico.json' });
    expect(replay.identical).toBe(true);
    expect(replay.results_sha256).toEqual({ bundle: bundle.results_sha256, now: bundle.results_sha256 });
    expect(replay.same_engine_build).toBe(true);
    expect(replay.server).toEqual({ bundle: first.provenance.stabileo_mcp, now: first.provenance.stabileo_mcp });
    expect(replay.digests.not_covered).toMatch(/modal, buckling and P-Delta/);
  });
});
