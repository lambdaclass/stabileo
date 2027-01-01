/**
 * Every tool reads a result's validity through validity.ts. Here the engine's report on one
 * combination is made "did not converge" (published results cannot be edited), and every tool
 * that reads that combination must say so.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL, ROLLER_X } from './helpers';

const engineSays = vi.hoisted(() => ({ notConverged: false }));
vi.mock('../validity', async (original) => {
  const actual = await original<typeof import('../validity')>();
  return {
    ...actual,
    validityOf: (r: Parameters<typeof actual.validityOf>[0]) => (engineSays.notConverged && r.reactions.some((x) => Math.abs(x.fz) > 13)
      ? { valid: false as const, reason: 'the tension-only or compression-only iteration did not converge in 50 iterations: these are its last iteration\'s numbers, not an equilibrium of the model', members: [3] }
      : actual.validityOf(r)),
  };
});

let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-prop-'))); process.env.STABILEO_MCP_DIR = root; engineSays.notConverged = false; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

const beam = (cases: Array<{ id: number; name: string; type: string }>, loads: Array<[number, number]>) => ({
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }, { id: 3, x: 6, y: 0, z: 0 }, { id: 4, x: 9, y: 0, z: 0 }, { id: 5, x: 12, y: 0, z: 0 }],
  elements: [1, 2, 3, 4].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 5, type: 'custom3d', dofRestraints: ROLLER_X }],
  load_cases: cases,
  loads: loads.map(([caseId, node]) => ({ type: 'nodal3d', data: { nodeId: node, fz: -10, caseId } })),
});

describe('a result that is not an equilibrium is never passed on as one', () => {
  it('every tool that reads it says so: results, verify, compare, sweep rows, report, viewer and bundles', async () => {
    const { call } = session();
    await call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }], [[1, 2], [1, 3]]));
    await call('set_combinations', { combinations: [{ name: 'U', factors: { Dead: 1.4 } }] });
    await call('solve', { self_weight: false });
    engineSays.notConverged = true;
    const s = await call('solve', { self_weight: false });
    expect(s.combinations[0].valid).toBe(false);
    expect(s.cases[0].valid).toBe(true);
    expect(s.combinations[0].warning).toMatch(/did not converge/);
    const m = await call('member_results', { members: [1], combination: 'U' });
    expect(m.valid).toBe(false);
    const n = await call('node_results', { nodes: [3], combination: 'U' });
    expect(n.warning).toMatch(/not an equilibrium/);
    const v = await call('verify_result', { claims: [{ quantity: 'reaction', node: 1, component: 'fz', combination: 'U', value: 14 }] });
    expect(v.checks[0].verdict).toBe('not_comparable');
    expect(s.view.scopes.find((x: any) => x.name === 'U').invalid).toMatch(/did not converge/);
    await call('report', { file: 'r.pdf', language: 'en', include: [] });
    const pdf = [...readFileSync(join(root, 'r.pdf')).toString('latin1').matchAll(/\((.*?)\) Tj/g)].map((x) => x[1]).join(' ');
    expect(pdf).toContain('NO EQUILIBRIUM');
    await call('copy_model', {});
    await call('solve', { self_weight: false });
    const c = await call('compare_models', { a: 'm1', b: 'm2' });
    expect(c.results.find((x: any) => x.combination === 'U').warning).toMatch(/not an equilibrium/);
    const sw = await call('parametric_sweep', { kind: 'continuousBeam', params: { spans: '6; 6' }, vary: { param: 'spans', values: ['6; 6'] }, loads: { add_nodal_loads: [{ node: 2, fz: -20, case: 'D' }] }, combinations: [{ name: 'U', factors: { D: 1.4 } }] });
    expect(sw.rows[0].results[0].valid).toBe(false);
    await call('export_bundle', { model: 'm1', file: 'b.json' });
    const replay = await call('replay_bundle', { file: 'b.json' });
    expect(replay.not_an_equilibrium).toContain('U');
  });
});

