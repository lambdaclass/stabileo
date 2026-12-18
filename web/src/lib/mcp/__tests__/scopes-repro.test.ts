/** One rule for naming cases and combinations; non-convergence carried by every tool; and what the bundle digests do and do not cover. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { sha256Hex } from '../../provenance/sha256';
import { serializeProject } from '../../store/file';
import { session, STEEL, ROLLER_X } from './helpers';

let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-sr-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

const beam = (cases: Array<{ id: number; name: string; type: string }>, loads: Array<[number, number]>) => ({
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }, { id: 3, x: 6, y: 0, z: 0 }, { id: 4, x: 9, y: 0, z: 0 }, { id: 5, x: 12, y: 0, z: 0 }],
  elements: [1, 2, 3, 4].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 5, type: 'custom3d', dofRestraints: ROLLER_X }],
  load_cases: cases,
  loads: loads.map(([caseId, node]) => ({ type: 'nodal3d', data: { nodeId: node, fz: -10, caseId } })),
});

describe('naming cases and combinations', () => {
  it('refuses at creation two names that differ only in capitals, and bare numbers', async () => {
    const { call, refusal } = session();
    expect(await refusal('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'dead', type: 'L' }], [[1, 2]]))).toMatch(/Two load cases would be called "dead"/);
    expect(await refusal('create_model', beam([{ id: 1, name: '2', type: 'D' }], [[1, 2]]))).toMatch(/bare number reads as an id/);
    await call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }], [[1, 2], [2, 3]]));
    expect(await refusal('edit_model', { add_load_cases: [{ name: 'LIVE', type: 'L' }] })).toMatch(/would be called "LIVE"/);
    expect(await refusal('set_combinations', { combinations: [{ name: 'U', factors: { Dead: 1 } }, { name: 'u', factors: { Live: 1 } }] })).toMatch(/Two combinations/);
    expect(await refusal('set_combinations', { combinations: [{ name: 'Zero', factors: { Dead: 0, Live: 0 } }] })).toMatch(/every factor zero/);
  });

  it('in a model made elsewhere, a name two cases share in any capitals, a number that is an id and a name, and a shared type are each refused; ids still work', async () => {
    const { call, refusal } = session();
    await call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }, { id: 3, name: 'Wind', type: 'L' }], [[1, 2], [2, 3], [3, 4]]));
    modelStore.model.loadCases.find((c) => c.id === 2)!.name = 'DEAD';
    modelStore.model.loadCases.find((c) => c.id === 3)!.name = '1';
    writeFileSync(join(root, 'ambiguous.ded'), serializeProject());
    await call('import_model', { file: 'ambiguous.ded' });
    expect(await refusal('node_results', { nodes: [3], case: 'dead' })).toMatch(/names more than one load case/);
    expect(await refusal('node_results', { nodes: [3], case: '1' })).toMatch(/an id and another's name/);
    expect(await refusal('node_results', { nodes: [3], case: 'L' })).toMatch(/names more than one load case/);
    expect((await call('node_results', { nodes: [3], case: 3 })).result_of).toBe('case 3 "1"');
  });

  it('an empty case says it carries no load, and a combination with a zero factor keeps the others', async () => {
    const { call, refusal } = session();
    await call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Empty', type: 'L' }, { id: 3, name: 'Live', type: 'L' }], [[1, 2], [3, 3]]));
    await call('set_combinations', { combinations: [{ name: 'U', factors: { Dead: 1.2, Empty: 1.6, Live: 0 } }] });
    await call('solve', { self_weight: false });
    const empty = await call('node_results', { nodes: [2], case: 'Empty' });
    expect(empty.note).toMatch(/carries no load/);
    expect(empty.result.displacements[0].uz_mm).toBe(0);
    void refusal;
    const u = await call('node_results', { supported: true, combination: 'U' });
    expect(u.result.reactions.reduce((s: number, r: any) => s + r.fz_kN, 0)).toBeCloseTo(12, 9);
  });

  it('several dead cases with self-weight warn; settlements refuse second order but not the static solve', async () => {
    const { call, refusal } = session();
    await call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Finishes', type: 'D' }], [[1, 2], [2, 3]]));
    await call('edit_model', { add_settlements: [{ node: 5, dz: -0.002, case: 'Finishes' }] });
    const s = await call('solve', { self_weight: true });
    expect(s.self_weight_warning).toMatch(/counts it 2 times/);
    expect(await refusal('pdelta', { case: 'Finishes' })).toMatch(/Finishes/);
  });
});

describe('reproducibility: what each digest covers', () => {
  const mirrored = (node: number) => beam([{ id: 1, name: 'Dead', type: 'D' }], [[1, node]]);

  it('results_sha256 tells apart two results whose summaries and extremes are identical but whose interior values differ', async () => {
    const a = session();
    await a.call('create_model', mirrored(2));
    const sa = await a.call('solve', { self_weight: false });
    const ea = await a.call('export_bundle', { file: 'a.json' });
    const b = session();
    await b.call('create_model', mirrored(4));
    const sb = await b.call('solve', { self_weight: false });
    const eb = await b.call('export_bundle', { file: 'b.json' });
    expect(sb.cases[0].largest_displacement.total_mm).toBe(sa.cases[0].largest_displacement.total_mm);
    expect(sb.cases[0].reactions_sum_kN).toEqual(sa.cases[0].reactions_sum_kN);
    expect(Math.abs(sb.cases[0].governing_forces.My_kNm.value)).toBe(Math.abs(sa.cases[0].governing_forces.My_kNm.value));
    expect(eb.results_sha256).not.toBe(ea.results_sha256);
    expect(eb.model_sha256).not.toBe(ea.model_sha256);
  });

  it('self-weight, the axis convention, the cases and the combinations each change the digest, and replay applies the bundle\'s own settings', async () => {
    const { call } = session();
    await call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }], [[1, 2], [2, 3]]));
    await call('set_combinations', { combinations: [{ name: 'U', factors: { Dead: 1.2, Live: 1.6 } }] });
    await call('solve', { self_weight: true });
    const base = (await call('export_bundle', { file: 'base.json' })).results_sha256;
    await call('solve', { self_weight: false });
    const noWeight = (await call('export_bundle', { file: 'noweight.json' })).results_sha256;
    await call('set_combinations', { combinations: [{ name: 'U', factors: { Dead: 1.3, Live: 1.6 } }] });
    const otherCombo = (await call('export_bundle', { file: 'combo.json' })).results_sha256;
    expect(new Set([base, noWeight, otherCombo]).size).toBe(3);
    const kept = uiStore.axisConvention3D;
    uiStore.axisConvention3D = kept === 'leftHand' ? 'rightHand' : 'leftHand';
    try {
      const r = await call('replay_bundle', { file: 'base.json' });
      expect(r.identical).toBe(true);
      expect(uiStore.axisConvention3D).not.toBe(kept);
    } finally { uiStore.axisConvention3D = kept; }
    const b = JSON.parse(readFileSync(join(root, 'base.json'), 'utf8'));
    expect(b.analysis).toMatchObject({ self_weight: true, axis_convention: kept });
    expect(b.digests.not_covered).toMatch(/modal, buckling and P-Delta/);
  });

  it('a bundle from another engine build replays and says the build differs', async () => {
    const { call } = session();
    await call('create_model', mirrored(2));
    await call('export_bundle', { file: 'x.json' });
    const b = JSON.parse(readFileSync(join(root, 'x.json'), 'utf8'));
    b.engine.wasmHash = '0'.repeat(64);
    b.engine.engineVersion = '0.0.1';
    const { bundle_sha256: _, ...rest } = b;
    b.bundle_sha256 = sha256Hex(new TextEncoder().encode(JSON.stringify(rest)));
    writeFileSync(join(root, 'other-engine.json'), JSON.stringify(b));
    const r = await call('replay_bundle', { file: 'other-engine.json' });
    expect(r.same_engine_build).toBe(false);
    expect(r.engine.bundle).toBe('0.0.1');
    expect(r.identical).toBe(true);
  });

  it('a bundle whose model cannot be solved leaves the session exactly as it was', async () => {
    const { call, refusal, ws } = session();
    await call('create_model', mirrored(2));
    const unstable = { ...mirrored(2), supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: ROLLER_X }, { nodeId: 5, type: 'custom3d', dofRestraints: ROLLER_X }] };
    const s2 = session();
    await s2.call('create_model', unstable);
    await s2.raw('export_bundle', { file: 'unstable.json' });
    const snap = { ...modelStore.snapshot() };
    void snap;
    const exported = await s2.raw('export_bundle', { file: 'unstable2.json' });
    if (exported.isError) {
      const { BUNDLE_FORMAT } = await import('../tools-trust');
      const { modelFingerprint } = await import('../fingerprint');
      const { buildIdentity } = await import('../../provenance/build-identity');
      const snapshot = JSON.parse(JSON.stringify(s2.ws.models.get('m1')!.snapshot));
      const body: any = { format: BUNDLE_FORMAT, created: '', stabileo_mcp: '', engine: buildIdentity(), units: {}, model: { name: 'unstable', revision: 0, snapshot, sha256: modelFingerprint(snapshot) }, analysis: { kind: '', self_weight: false, axis_convention: uiStore.axisConvention3D, eigen_divisions: 4, load_cases: [], combinations: [] }, results: { sha256: '0', summary: { cases: [], combinations: [] } }, digests: {} };
      body.bundle_sha256 = sha256Hex(new TextEncoder().encode(JSON.stringify(body)));
      writeFileSync(join(root, 'unstable.json'), JSON.stringify(body));
    }
    const before = { models: [...ws.models.keys()], current: ws.current };
    expect(await refusal('replay_bundle', { file: 'unstable.json' })).toMatch(/session is as it was/);
    expect({ models: [...ws.models.keys()], current: ws.current }).toEqual(before);
    expect((await call('solve', { self_weight: false })).model).toBe('m1');
  });
});
