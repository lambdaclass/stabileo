/**
 * Joint studies taken from the model: a 4 m IPE cantilever from the top of a 3 m column, loaded
 * at its tip. The study reads the members with their axes and the forces of each combination,
 * joins them as the design says or as their place suggests, is analysed one combination at a time
 * with how far each has got, and rides the project's snapshot and share link.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import { resultsStore } from '../results.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { profileToSectionFull, PROFILE_FAMILIES } from '../../data/steel-profiles';
import { publishCombinations3D } from '../active-results';
import { jointDesignStore } from '../joint-design.svelte';
import { defaultParams } from '../../connection/typology';
import { jointStudies, modelJoints } from '../joint-studies.svelte';
import { governingCase } from '../../joint-study/run';
import { compressSnapshot, decompressSnapshot } from '../../utils/url-sharing';
import { sectionBending } from '../../joint-study/stiffness';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear(); jointStudies.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

function cantileverOnColumn(tipLoad: number, factors: number[], combinationsSolved = true) {
  const ipe = PROFILE_FAMILIES.IPE[10]!;
  const sid = modelStore.addSection({ name: ipe.name, profileFamily: ipe.family, ...profileToSectionFull(ipe) } as never);
  const mid = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 250, fu: 400 } as never);
  const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 3), tip = modelStore.addNode(4, 0, 3);
  const column = modelStore.addElement(base, top, 'frame'), beam = modelStore.addElement(top, tip, 'frame');
  for (const id of [column, beam]) { modelStore.updateElementSection(id, sid); modelStore.updateElementMaterial(id, mid); }
  modelStore.addSupport(base, 'fixed3d');
  const D = modelStore.model.loadCases[0]!.id;
  modelStore.addNodalLoad3D(tip, 0, 0, -tipLoad, 0, 0, 0, D);
  const combos = factors.map((f) => modelStore.addCombination(`${f}D`, [{ caseId: D, factor: f }]));
  const all = modelStore.solve3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  resultsStore.setResults3D(all);
  resultsStore.activeView = 'single';
  if (!combinationsSolved) return { base, top, column, beam, combos };
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (!solved || typeof solved === 'string') throw new Error(String(solved));
  publishCombinations3D(solved);
  resultsStore.activeView = 'single';
  return { base, top, column, beam, combos };
}

const take = (nodeId: number) => {
  const joint = modelJoints().find((j) => j.nodeId === nodeId)!;
  return jointStudies.addFromModel([joint], (n) => `N${n}`)[0]!;
};

describe('a joint study taken from the model', () => {
  it('is taken from a model solved without its combinations, with the forces of its loads', () => {
    const { top, beam } = cantileverOnColumn(10, [1.5], false);
    const id = take(top);
    expect(id).toBeDefined();
    const study = jointStudies.get(id)!;
    expect(study.cases).toHaveLength(1);
    expect(Math.abs(study.cases[0]!.forces[beam]![2])).toBeCloseTo(10, 6);
  });

  it('reads the members, their sections and the forces of each combination', () => {
    const { top, column, beam, combos } = cantileverOnColumn(10, [1, 1.5]);
    const id = take(top);
    const study = jointStudies.get(id)!;
    expect(study.source).toEqual({ nodeId: top, elementIds: [column, beam].sort((a, b) => a - b) });
    expect(study.members.map((m) => m.id).sort()).toEqual([column, beam].sort());
    expect(study.members.every((m) => m.section?.shape === 'i')).toBe(true);
    expect(study.cases.map((c) => c.id)).toEqual(combos.map(String));
    const root = study.cases[1]!.forces[beam]!;
    expect(Math.abs(root[2])).toBeCloseTo(15, 6);
    expect(Math.abs(root[4])).toBeCloseTo(60, 6);
    expect(study.connections.map((c) => [c.kind, c.member])).toEqual([['endPlate', beam]]);
    expect(jointStudies.addFromModel([modelJoints().find((j) => j.nodeId === top)!], String)).toEqual([]);
  });

  it('joins the members as the design says when it has a typology for the joint', () => {
    const { top, beam } = cantileverOnColumn(10, [1]);
    jointDesignStore.set(top, { typology: { kind: 'shearTab', params: { ...defaultParams('shearTab'), rows: 4, plateT: 12 } } });
    const study = jointStudies.get(take(top))!;
    expect(study.connections).toMatchObject([{ kind: 'finPlate', member: beam, plateT: 12, join: { by: 'bolts', rows: 4 } }]);
  });

  it('stands the base of the column on a plate', () => {
    const { base, column } = cantileverOnColumn(10, [1]);
    const study = jointStudies.get(take(base))!;
    expect(study.connections).toMatchObject([{ kind: 'basePlate', member: column }]);
    expect('input' in jointStudies.build(study.id)!).toBe(true);
  });

  it('analyses every combination, telling how far each has got, in balance at the joint', async () => {
    const { top, beam } = cantileverOnColumn(5, [1, 1.5]);
    const id = take(top);
    jointStudies.update(id, { quality: 'fast', findLimit: false });
    const seen: number[] = [];
    const watch = setInterval(() => { const r = jointStudies.runOf(id); if (r?.status === 'running') seen.push(r.cases.filter(Boolean).length); }, 5);
    await jointStudies.analyze(id);
    clearInterval(watch);
    const run = jointStudies.runOf(id)!;
    expect(run.status).toBe('done');
    expect(run.cases.every((c) => c !== null)).toBe(true);
    expect(jointStudies.current(id)).toBe(true);
    const worst = governingCase(run.cases)!;
    expect(worst.id).toBe(jointStudies.get(id)!.cases[1]!.id);
    expect(worst.analysis.stop).toBe('completed');
    for (const c of run.cases) {
      expect(Math.hypot(...c!.unbalancedForce)).toBeLessThan(1e-6);
      expect(Math.hypot(...c!.unbalancedMoment)).toBeLessThan(1e-6);
    }
    expect(seen.length).toBeGreaterThan(0);
    jointStudies.update(id, { connections: jointStudies.get(id)!.connections.map((c) => ({ ...c, plateT: 25 }) as never) });
    expect(jointStudies.current(id)).toBe(false);
    expect(beam).toBeGreaterThan(0);
  }, 240_000);

  it('reads the forces again after the model is solved anew, keeping what was stated', () => {
    const { top, beam } = cantileverOnColumn(10, [1]);
    const id = take(top);
    jointStudies.update(id, {
      connections: jointStudies.get(id)!.connections.map((c) => ({ ...c, plateT: 30 }) as never),
      cases: [...jointStudies.get(id)!.cases, { id: 'mine', name: 'Mine', forces: { [beam]: [0, 0, 1, 0, 2, 0] } }],
    });
    const D = modelStore.model.loadCases[0]!.id;
    modelStore.addNodalLoad3D(modelStore.nodes.size, 0, 0, -10, 0, 0, 0, D);
    const solved = modelStore.solveCombinations3D(false, false, true);
    if (!solved || typeof solved === 'string') throw new Error(String(solved));
    publishCombinations3D(solved);
    expect(jointStudies.refresh(id)).toBe(true);
    const study = jointStudies.get(id)!;
    expect(Math.abs(study.cases[0]!.forces[beam]![4])).toBeCloseTo(80, 6);
    expect(study.cases.map((c) => c.id)).toContain('mine');
    expect((study.connections[0] as { plateT: number }).plateT).toBe(30);
  });
});

describe('the stability and stiffness of a joint taken from the model', () => {
  it('finds its modes of buckling and the stiffness of the beam’s connection, and gives the model that stiffness', async () => {
    const { top, beam, column } = cantileverOnColumn(5, [1]);
    const id = take(top);
    jointStudies.update(id, { quality: 'fast', findLimit: false, analyses: { buckling: true, stiffness: { member: beam, axis: 'y', span: 4, braced: false } } });
    expect(jointStudies.applyStiffness(id)).toBe('none');
    await jointStudies.analyze(id);
    const run = jointStudies.stabilityOf(id)!;
    expect(run.status, run.message).toBe('done');
    expect(jointStudies.stabilityCurrent(id)).toBe(true);
    expect(run.buckling!.cases[0]!.modes[0]!.factor).toBeGreaterThan(1);
    const s = run.stiffness!;
    expect(s.member).toBe(beam);
    expect(s.initial).toBeGreaterThan(0);
    expect(Number.isFinite(s.initial)).toBe(true);
    expect(s.limit).not.toBeNull();

    const tipBefore = modelStore.solve3D(false, false, true);
    expect(jointStudies.applyStiffness(id)).toBe('applied');
    const end = modelStore.elements.get(beam)!.semiRigid!;
    expect(end.j).toBeUndefined();
    expect(end.i!.ky).toBeCloseTo(s.initial, 6);
    const weak = sectionBending(jointStudies.get(id)!.members.find((m) => m.id === beam)!.section!, 'z').i;
    expect(end.i!.kz / ((200_000e3 * weak) / 4)).toBeCloseTo(1e4, 6);
    expect(modelStore.elements.get(column)!.semiRigid).toBeUndefined();
    const after = modelStore.solve3D(false, false, true);
    if (!after || typeof after === 'string' || !tipBefore || typeof tipBefore === 'string') throw new Error('solve');
    const drop = (r: typeof after) => Math.max(...r.displacements.map((d) => Math.abs(d.uz)));
    expect(drop(after)).toBeGreaterThan(drop(tipBefore));
    historyStore.undo();
    expect(modelStore.elements.get(beam)!.semiRigid).toBeUndefined();

    jointStudies.update(id, { analyses: { buckling: true, stiffness: { member: beam, axis: 'y', span: 5, braced: false } } });
    expect(jointStudies.stabilityCurrent(id)).toBe(false);
  }, 300_000);
});

describe('the mesh study of a joint taken from the model', () => {
  it('studies the combination shown on the mesh in use and three finer ones, and is stale once the joint changes', async () => {
    const { top } = cantileverOnColumn(5, [1]);
    const id = take(top);
    jointStudies.update(id, { quality: 'fast', findLimit: false });
    await jointStudies.analyze(id);
    const caseId = jointStudies.runOf(id)!.cases[0]!.id;
    await jointStudies.verifyMesh(id, caseId);
    const mesh = jointStudies.meshOf(id)!;
    expect(mesh.status, mesh.message).toBe('done');
    expect(mesh.caseId).toBe(caseId);
    expect(mesh.meshes).toHaveLength(4);
    expect(mesh.meshes.every((m, k) => k === 0 || (m.size < mesh.meshes[k - 1]!.size && m.elements > mesh.meshes[k - 1]!.elements))).toBe(true);
    expect(mesh.meshes[0]!.elements).toBe(jointStudies.runOf(id)!.cases[0]!.analysis.plates.reduce((n, p) => n + p.quads.length, 0));
    const utilization = mesh.quantities.find((q) => q.key === 'utilization')!;
    expect(utilization.grids).toHaveLength(4);
    expect(utilization.study).not.toBeNull();
    expect(jointStudies.meshCurrent(id)).toBe(true);
    jointStudies.update(id, { quality: 'normal' });
    expect(jointStudies.meshCurrent(id)).toBe(false);
  }, 600_000);
});

describe('joint studies with the project', () => {
  it('ride a snapshot, an undo and a share link', () => {
    const id = jointStudies.addScratch('base', 'Base', { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' }, 'C1');
    jointStudies.update(id, { analyses: { geometric: true, imperfection: { mode: 1, amplitude: 2, reversed: true }, buckling: true, stiffness: { member: 1, axis: 'z', span: 3.5, braced: true } } });
    const saved = modelStore.snapshot();
    expect(saved.jointStudies?.studies[0]?.analyses).toEqual({ geometric: true, imperfection: { mode: 1, amplitude: 2, reversed: true }, buckling: true, stiffness: { member: 1, axis: 'z', span: 3.5, braced: true } });
    expect(saved.jointStudies?.studies.map((s) => s.id)).toEqual([id]);
    jointStudies.remove(id);
    expect(jointStudies.list()).toEqual([]);
    modelStore.restore(saved);
    expect(jointStudies.list().map((s) => s.name)).toEqual(['Base']);
    const shared = decompressSnapshot(compressSnapshot(modelStore.snapshot()));
    expect(shared?.jointStudies?.studies[0]).toEqual(jointStudies.get(id));
    modelStore.clear();
    expect(jointStudies.list()).toEqual([]);
  });
});
