/**
 * A joint modelled from scratch: the frame it generates, solved by the app's solver, returns at
 * the joint the forces typed, and the joint then lays out and analyses as one of a model does.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import { resultsStore } from '../../../store/results.svelte';
import '../../../store/index';
import { initSolver } from '../../../engine/wasm-solver';
import { publishCombinations3D } from '../../../store/active-results';
import { jointDesignStore } from '../../../store/joint-design.svelte';
import { loadFixture, validateFixtureReferences } from '../../../templates/load-fixture';
import { apartJoints, feJoints, jointFeSetup, proposeFeJoint, setJointApart } from '../../../store/joint-fe.svelte';
import { analyzeJointFe } from '../kernel';
import { SCRATCH_KINDS, SCRATCH_TYPOLOGY, scratchDefaults, scratchJointModel, type ScratchSpec } from '../scratch';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; });
afterEach(() => { uiStore.analysisMode = '3d'; });

function build(spec: ScratchSpec) {
  const model = scratchJointModel(spec);
  if ('problemKey' in model) throw new Error(model.problemKey);
  validateFixtureReferences(model.json);
  modelStore.batch(() => { modelStore.clear(); loadFixture(model.json, modelStore.fixtureApi() as never); });
  modelStore.refreshCanonicalSections();
  const all = modelStore.solve3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  resultsStore.setResults3D(all);
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (!solved || typeof solved === 'string') throw new Error(String(solved));
  publishCombinations3D(solved);
  resultsStore.activeView = 'single';
  const joint = [...modelStore.nodes.values()].find((n) => Math.abs(n.x) < 1e-9 && Math.abs((n.z ?? 0) - (spec.kind === 'base' ? 0 : 3)) < 1e-9)!.id;
  const tipLoaded = modelStore.elements.get(model.member)!;
  return { joint, member: tipLoaded.id, elements: [...modelStore.elements.values()].filter((e) => e.nodeI === joint || e.nodeJ === joint).map((e) => e.id) };
}

describe('a joint modelled from scratch', () => {
  it.each(SCRATCH_KINDS)('%s: the frame returns the forces typed at the joint, case by case', (kind) => {
    const spec: ScratchSpec = { ...scratchDefaults(kind), cases: [{ name: 'A', forces: [12, -3, 25, 1.5, 40, -6] }, { name: 'B', forces: [-80, 0, -10, 0, -15, 0] }] };
    const { member } = build(spec);
    const combos = [...resultsStore.perCombo3D.values()];
    expect(combos).toHaveLength(2);
    combos.forEach((r, k) => {
      const f = r.elementForces.find((x) => x.elementId === member)!;
      const got = [f.nStart, f.vyStart, f.vzStart, f.mxStart, f.myStart, f.mzStart];
      spec.cases[k]!.forces.forEach((typed, i) => expect(got[i], `${kind} case ${k} component ${i}`).toBeCloseTo(typed, 6));
    });
  });

  it.each(SCRATCH_KINDS)('%s: lays out with its typology and carries its default forces', (kind) => {
    const spec = scratchDefaults(kind);
    const { joint, member, elements } = build(spec);
    expect(feJoints().map((j) => j.nodeId), kind).toContain(joint);
    expect(proposeFeJoint({ nodeId: joint, elementIds: elements }), kind).toBeNull();
    const choice = jointDesignStore.choicesFor(joint).typology!;
    expect(choice.kind, kind).toBe(SCRATCH_TYPOLOGY[kind](spec));
    expect(choice.mainId, kind).toBe(member);
    const setup = jointFeSetup(joint, elements, 'fast');
    if (!('input' in setup)) throw new Error(`${kind}: ${setup.blockedKey} ${setup.message ?? ''}`);
    expect(setup.input.cases.map((c) => c.id)).toHaveLength(1);
    const c = analyzeJointFe(setup.input).cases[0]!;
    expect(c.analysis.stop, `${kind}: ${c.analysis.failure}`).toBe('completed');
    expect(Math.hypot(...c.unbalancedForce), kind).toBeLessThan(1e-6);
    expect(Math.hypot(...c.unbalancedMoment), kind).toBeLessThan(1e-6);
  }, 240_000);

  it('says what is missing', () => {
    expect(scratchJointModel({ ...scratchDefaults('knee'), member: 'no such profile' })).toEqual({ problemKey: 'jointFe.scratch.noProfile' });
    expect(scratchJointModel({ ...scratchDefaults('knee'), cases: [] })).toEqual({ problemKey: 'jointFe.scratch.noCases' });
    expect(scratchJointModel({ ...scratchDefaults('knee'), cases: [{ name: 'x', forces: [0, 0, NaN, 0, 0, 0] }] })).toEqual({ problemKey: 'jointFe.scratch.badForces' });
  });

  it('keeps which joints are set apart with the project\'s joint choices', () => {
    const { joint } = build(scratchDefaults('beamColumn'));
    expect(apartJoints()).toEqual([]);
    setJointApart(joint, true);
    expect(apartJoints().map((j) => j.nodeId)).toEqual([joint]);
    expect(modelStore.model.jointDesigns!.joints.find((j) => j.nodeId === joint)!.choices.fe).toEqual({ apart: true });
    setJointApart(joint, false);
    expect(apartJoints()).toEqual([]);
  });
});
