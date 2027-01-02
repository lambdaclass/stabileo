/**
 * A project whose assumptions this server would change is never solved as if it were the same:
 * refused, or solved only after the import accepts the simplifications, which every answer then
 * repeats. Each model keeps its own global axes, whatever was imported or replayed last.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, realpathSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { serializeProject } from '../../store/file';
import { differencesOf } from '../fidelity';
import { session, STEEL } from './helpers';

let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-fidelity-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

const frame = {
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 3 }, { id: 3, x: 4, y: 0, z: 3 }, { id: 4, x: 4, y: 0, z: 0 }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 }, { id: 3, type: 'frame', nodeI: 3, nodeJ: 4, sectionId: 1, materialId: 1 }],
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
  supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }],
  load_cases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'L', type: 'L' }],
  loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 5, fz: -10, caseId: 1 } }, { type: 'distributed3d', data: { elementId: 2, qYI: -2, qYJ: -2, frame: 'local', caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 3, fz: -20, caseId: 2 } }],
};

/** A response-spectrum case on a code's spectrum: what this server does not compute. */
const CODE = { source: { kind: 'code' }, factors: { x: 1, y: 0, z: 0 }, rule: 'cqc', xi: 0.05, scale: 1 };

/** The frame as a project file, changed in the stores by `edit` before it is written. */
async function project(file: string, edit: () => void): Promise<void> {
  const { call } = session();
  await call('create_model', frame);
  edit();
  uiStore.analysisMode = 'pro';
  writeFileSync(join(root, file), serializeProject());
}

describe('what a project can hold that the Basic solve would change', () => {
  it('constraints, connectors and stated self-weight are solved as they are, and so are shells; supports in local axes (#2949) are refused; project settings are said', async () => {
    const { call } = session();
    await call('create_model', frame);
    expect(differencesOf()).toEqual([]);
    modelStore.model.constraints = [{ type: 'equalDOF', masterNode: 2, slaveNode: 3, dofs: [0] }] as never;
    modelStore.model.connectors = new Map([[1, { id: 1, nodeI: 2, nodeJ: 3, kAxial: 1e6 }]]) as never;
    modelStore.model.analysis = { selfWeight: [{ caseId: 2, direction: 'Z', factor: -1 }], perCombination: 'pdelta', shearDeformation: 'none' } as never;
    uiStore.axisConvention3D = 'leftHand';
    const d = differencesOf();
    expect(d.map((x) => [x.feature, x.kind])).toEqual([
      ['combinations_pdelta', 'kept'], ['shear_deformation', 'kept'], ['left_hand_axes', 'kept'],
    ]);
    modelStore.model.plates = new Map([[1, { id: 1, nodes: [1, 2, 3], materialId: 1, thickness: 0.1 }]]) as never;
    const sup = modelStore.supports.get([...modelStore.supports.keys()][0]!)!;
    Object.assign(sup, { type: 'custom3d', dofFrame: 'local', dofLocalElementId: 1, dofRestraints: { tx: true, ty: false, tz: false, rx: false, ry: false, rz: false } });
    const r = differencesOf().filter((x) => x.kind === 'refused').map((x) => x.feature);
    expect(r).toEqual(['local_axis_supports']);
    expect(differencesOf().find((x) => x.feature === 'local_axis_supports')!.detail).toMatch(/#2949/);
    uiStore.axisConvention3D = 'rightHand';
  });

  it('an imported project with response-spectrum cases of a code is not solved until its simplification is accepted, and then every answer says so', async () => {
    await project('spectral.ded', () => { modelStore.updateLoadCaseFields(2, { spectral: CODE } as never); });
    const a = session();
    const plain = await a.call('import_model', { file: 'spectral.ded' });
    expect(plain.analysable).toMatch(/^not yet/);
    expect(plain.differs_from_project.differences[0].feature).toBe('spectral_cases');
    expect(await a.refusal('solve', {})).toMatch(/changes assumptions of the project: Response-spectrum case/);
    expect(await a.refusal('modal', { modes: 2 })).toMatch(/accept_simplifications: true/);
    expect(await a.refusal('pdelta', { case: 'D' })).toMatch(/changes assumptions/);

    const b = session();
    const ok = await b.call('import_model', { file: 'spectral.ded', accept_simplifications: true });
    expect(ok.analysable).toMatch(/^yes, with the simplifications listed/);
    const s = await b.call('solve', {});
    expect(s.differs_from_project).toMatchObject({ accepted: true, differences: [{ feature: 'spectral_cases', kind: 'simplified' }] });
    expect(s.view.note).toMatch(/^Not the project as Stabileo PRO solves it: spectral cases/);
    const v = await b.call('verify_result', { claims: [{ quantity: 'reactions_sum', component: 'fz', case: 'D', value: 18 }] });
    expect(v.differs_from_project.accepted).toBe(true);
    const n = await b.call('node_results', { nodes: [1], case: 'D' });
    expect(n.differs_from_project.differences).toHaveLength(1);
    const r = await b.call('report', { file: 'r.pdf' });
    expect(r.differs_from_project.accepted).toBe(true);
    const e = await b.call('export_bundle', { file: 'b.json' });
    const bundle = JSON.parse(readFileSync(join(root, e.saved), 'utf8'));
    expect(bundle.analysis).toMatchObject({ simplifications_accepted: ['spectral_cases'], differences_from_project: [{ feature: 'spectral_cases' }] });
    const replay = await session().call('replay_bundle', { file: 'b.json' });
    expect(replay.identical).toBe(true);
    expect(replay.differs_from_project.accepted).toBe(true);
  });

  it('a project in local-axis supports is refused even when simplifications are accepted', async () => {
    await project('local.ded', () => {
      const sup = modelStore.supports.get([...modelStore.supports.keys()][1]!)!;
      Object.assign(sup, { type: 'custom3d', dofFrame: 'local', dofLocalElementId: 3, dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: false } });
    });
    const { call, refusal } = session();
    const m = await call('import_model', { file: 'local.ded', accept_simplifications: true });
    expect(m.analysable).toMatch(/^no/);
    expect(await refusal('solve', {})).toMatch(/cannot be analysed here: .*#2949/);
    expect((await call('get_model', {})).model).toBe(m.model);
  });

  it('a stated self-weight rule is solved as stated', async () => {
    await project('other.ded', () => { modelStore.model.analysis = { selfWeight: [{ caseId: 1, direction: 'Z', factor: -1 }, { caseId: 2, direction: 'Z', factor: -1 }] } as never; });
    const { call, refusal } = session();
    expect((await call('import_model', { file: 'other.ded' })).analysable).toBe('yes, as the project');
    const fz = Object.fromEntries((await call('solve', {})).cases.map((c: any) => [c.name, c.reactions_sum_kN.fz]));
    expect(fz.L).toBeGreaterThan(21);
    expect(fz.D - 10).toBeCloseTo(fz.L - 20, 3);
    expect(await refusal('solve', { self_weight: false })).toMatch(/states its own self-weight/);
  });
});

describe('an acceptance covers what it listed, and goes with the model', () => {
  it('a spectrum of the project\'s own is computed, on rigid floors too, with nothing to accept', async () => {
    await project('own.ded', () => {
      modelStore.model.dynamics = { spectra: [{ id: 1, name: 'flat', points: [[0, 3], [4, 3]], ordinate: 'Sa', unit: 'm/s2', interpolation: 'linear' }] } as never;
      modelStore.updateLoadCaseFields(2, { spectral: { ...CODE, source: { kind: 'user', spectrumId: 1 } } } as never);
    });
    const { call } = session();
    const m = await call('import_model', { file: 'own.ded', accept_simplifications: true });
    expect(m.differs_from_project.accepted_features).toEqual([]);
    expect((await call('solve', {})).cases.map((c: any) => c.name)).toContain('L');
    await call('export_bundle', { file: 'own.json' });
    const replay = await session().call('replay_bundle', { file: 'own.json' });
    expect(replay.identical).toBe(true);
    await call('select_model', { model: m.model });
    await call('set_project_rules', { add_diaphragms: [{ nodes: [2, 3] }] });
    expect((await call('solve', {})).cases.map((c: any) => c.name)).toContain('L');
  });

  it('a case given its own spectrum needs no acceptance; undoing it asks for one again', async () => {
    let id = 0;
    await project('code.ded', () => { id = modelStore.addLoadCase('E', 'E'); modelStore.updateLoadCaseFields(id, { spectral: CODE } as never); });
    const { call, refusal } = session();
    await call('import_model', { file: 'code.ded' });
    expect(await refusal('solve', {})).toMatch(/spectrum of a seismic code/);
    await call('set_project_rules', { spectral_cases: [{ case: id, spectrum: [[0, 3], [4, 3]], unit: 'm/s2', directions: { x: 1 } }] });
    expect((await call('solve', {})).cases.map((c: any) => c.name)).toContain('E');
    await call('undo', {});
    expect(await refusal('solve', {})).toMatch(/spectrum of a seismic code/);
  });

  it('it holds when another model is used in between, and export and bundle answers carry it', async () => {
    await project('spectral2.ded', () => { modelStore.updateLoadCaseFields(2, { spectral: CODE } as never); });
    const { call } = session();
    const m = await call('import_model', { file: 'spectral2.ded', accept_simplifications: true });
    const other = await call('create_model', frame);
    await call('solve', { model: other.model });
    const again = await call('solve', { model: m.model });
    expect(again.differs_from_project.accepted).toBe(true);
    expect((await call('solve', { model: other.model })).differs_from_project).toBeUndefined();
    const ex = await call('export_model', { model: m.model, format: 'ded', file: 'out.ded' });
    expect(ex.differs_from_project.differences[0].feature).toBe('spectral_cases');
    const reopened = await call('import_model', { file: ex.saved });
    expect(reopened.analysable).toMatch(/^not yet/);
  });
});

describe('each model keeps its own global axes', () => {
  it('importing, replaying and switching between a left-hand and a right-hand model never changes the other\'s results', async () => {
    await project('left.ded', () => { uiStore.axisConvention3D = 'leftHand'; });
    uiStore.axisConvention3D = 'rightHand';
    const { call } = session();
    const right = await call('create_model', frame);
    const r1 = (await call('node_results', { model: right.model, nodes: [2], case: 'D' })).result.displacements[0];
    const left = await call('import_model', { file: 'left.ded' });
    expect(left.differs_from_project.differences.map((x: any) => x.feature)).toEqual(['left_hand_axes']);
    const l1 = (await call('node_results', { model: left.model, nodes: [2], case: 'D' })).result.displacements[0];
    const mr = (await call('member_results', { model: right.model, members: [2], case: 'D' })).result.members[0].ends;
    const ml = (await call('member_results', { model: left.model, members: [2], case: 'D' })).result.members[0].ends;
    expect(uiStore.axisConvention3D).toBe('leftHand');
    void mr; void ml;
    const fy = async (model: string) => (await call('solve', { model })).cases.find((c: any) => c.name === 'D').reactions_sum_kN.fy;
    const [fr, fl] = [await fy(right.model), await fy(left.model)];
    expect(Math.abs(fr)).toBeCloseTo(8, 9);
    expect(fl).toBeCloseTo(-fr, 9);
    expect(l1.uy_mm).toBeCloseTo(-r1.uy_mm, 9);
    expect(Math.abs(r1.uy_mm)).toBeGreaterThan(0.1);
    expect((await call('node_results', { model: right.model, nodes: [2], case: 'D' })).result.displacements[0]).toEqual(r1);
    expect(uiStore.axisConvention3D).toBe('rightHand');
    const eb = await call('export_bundle', { model: left.model, file: 'left.json' });
    expect(JSON.parse(readFileSync(join(root, eb.saved), 'utf8')).analysis.axis_convention).toBe('leftHand');
    const replay = await call('replay_bundle', { file: 'left.json' });
    expect(replay.identical).toBe(true);
    expect(uiStore.axisConvention3D).toBe('leftHand');
    expect((await call('node_results', { model: right.model, nodes: [2], case: 'D' })).result.displacements[0]).toEqual(r1);
    await call('edit_model', { model: right.model, add_nodal_loads: [{ node: 3, fx: 0, case: 'D' }] });
    expect((await call('node_results', { model: right.model, nodes: [2], case: 'D' })).result.displacements[0]).toEqual(r1);
    const er = await call('export_bundle', { model: right.model, file: 'right.json' });
    expect(JSON.parse(readFileSync(join(root, er.saved), 'utf8')).analysis.axis_convention).toBe('rightHand');
    expect((await call('node_results', { model: replay.model, nodes: [2], case: 'D' })).result.displacements[0]).toEqual(l1);
    expect((await call('replay_bundle', { file: 'right.json' })).identical).toBe(true);
  });
});
