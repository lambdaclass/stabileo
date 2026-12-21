/** No result is called certified without the engine's proof for that very result, and no case is picked for the caller. */
import { describe, it, expect } from 'vitest';
import { session, STEEL, ROLLER_X } from './helpers';

const twoCases = {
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

const column = (n = 10, L = 5) => ({
  nodes: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: 0, y: 0, z: (L * i) / n })),
  elements: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
  supports: [{ nodeId: 1, type: 'fixed3d' }],
});

describe('verification is evidence, never a default', () => {
  it('with several cases and no combinations nothing is certified, and verify_result says so for each check', async () => {
    const { call } = session();
    await call('create_model', twoCases);
    const s = await call('solve', { self_weight: false });
    expect(s.cases.map((c: any) => c.verification.status)).toEqual(['not_computed', 'not_computed']);
    expect(s.cases[0].verification.reason).toMatch(/set_combinations/);
    const v = await call('verify_result', { claims: [{ quantity: 'reactions_sum', component: 'fz', case: 'Dead', value: 60 }] });
    expect(v.checks[0].agrees).toBe(true);
    expect(v.checks[0].evidence.status).toBe('not_computed');
    expect(v.every_compared_value_certified).toBe(false);
  });

  it('once combined the same results are certified, each with its own bound, and verify_result names the result it compared', async () => {
    const { call } = session();
    await call('create_model', twoCases);
    await call('set_combinations', { combinations: [{ name: 'ULS', factors: { D: 1.2, L: 1.6 } }] });
    await call('solve', { self_weight: false });
    const v = await call('verify_result', { claims: [{ quantity: 'reaction', node: 1, component: 'fz', combination: 'ULS', value: 1.2 * 30 + 1.6 * 15 }] });
    expect(v.checks[0].agrees).toBe(true);
    expect(v.checks[0].result_of).toBe('combination 1 "ULS"');
    expect(v.checks[0].evidence.status).toBe('certified');
    expect(v.checks[0].evidence.certificate).toBe('reaction');
    expect(v.checks[0].evidence.bound).toBeGreaterThan(0);
    expect(v.every_compared_value_certified).toBe(true);
    expect(v.revision).toBe(1);
  });

  it('a claim without its case is refused by name when the model has several, and nothing is certified on an empty set', async () => {
    const { call, refusal } = session();
    await call('create_model', twoCases);
    const v = await call('verify_result', { claims: [{ quantity: 'reaction', node: 1, component: 'fz', value: 30 }] });
    expect(v.checks[0].error).toMatch(/Say which load case or combination/);
    expect(v.agree + v.disagree).toBe(0);
    expect(v.every_compared_value_certified).toBeNull();
    expect(await refusal('verify_result', { claims: [] })).toMatch(/at least one claim/);
    expect(await refusal('member_results', { members: [1] })).toMatch(/Say which load case or combination/);
  });

  it('a component is never guessed, a zero needs an absolute tolerance, and a match with the opposite sign is not an agreement', async () => {
    const { call } = session();
    await call('create_model', { ...twoCases, load_cases: undefined, loads: twoCases.loads.slice(0, 2) });
    await call('solve', { self_weight: false });
    const v = await call('verify_result', { claims: [
      { quantity: 'reaction', node: 1, value: 30 },
      { quantity: 'reaction', node: 1, component: 'fx', value: 0.0001, tolerance_abs: 0.001 },
      { quantity: 'reaction', node: 1, component: 'fz', value: 40 },
      { quantity: 'reaction', node: 1, component: 'fz', value: -30 },
    ] });
    expect(v.checks[0].error).toMatch(/component/);
    expect(v.checks[1].agrees).toBe(true);
    expect(v.checks[2].agrees).toBe(false);
    expect(v.checks[3].agrees).toBe(false);
    expect(v.checks[3].verdict).toBe('opposite_sign');
    expect(v.checks[2].stabileo).toBe(v.checks[3].stabileo);
  });

  it('a load type two cases share is refused as ambiguous instead of taking the first', async () => {
    const { call, refusal } = session();
    await call('create_model', { ...twoCases, load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Finishes', type: 'D' }] });
    expect(await refusal('node_results', { nodes: [2], case: 'D' })).toMatch(/more than one load case/);
    const ok = await call('node_results', { nodes: [2], case: 'Finishes' });
    expect(ok.result_of).toBe('case 2 "Finishes"');
  });
});

describe('buckling and second order under a defined load state', () => {
  it('refuse to run without a named case or combination, and factor a combination as the loads of one case would', { timeout: 60_000 }, async () => {
    const a = session();
    await a.call('create_model', { ...column(), load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }], loads: [{ type: 'nodal3d', data: { nodeId: 11, fz: -100, caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 11, fz: -50, fx: 2, caseId: 2 } }] });
    expect(await a.refusal('buckling', {})).toMatch(/load case or a combination/);
    expect(await a.refusal('pdelta', {})).toMatch(/load case or a combination/);
    await a.call('set_combinations', { combinations: [{ name: 'ULS', factors: { Dead: 1.2, Live: 1.6 } }] });
    const viaCombo = await a.call('buckling', { combination: 'ULS', self_weight: false, modes: 2 });
    const b = session();
    await b.call('create_model', { ...column(), loads: [{ type: 'nodal3d', data: { nodeId: 11, fz: -(1.2 * 100 + 1.6 * 50), fx: 1.6 * 2, caseId: 1 } }] });
    const viaCase = await b.call('buckling', { case: 1, self_weight: false, modes: 2 });
    expect(viaCombo.loads_of).toBe('combination 1 "ULS"');
    expect(viaCombo.load_factors[0]).toBeCloseTo(viaCase.load_factors[0], 9);
    const pd = await a.call('pdelta', { combination: 'ULS', self_weight: false });
    const pdCase = await b.call('pdelta', { case: 1, self_weight: false });
    expect(pd.largest_displacement.second_order.ux_mm).toBeCloseTo(pdCase.largest_displacement.second_order.ux_mm, 6);
  });

  it('second order above the critical load says it is unstable and gives no displacement as if it were a solution', async () => {
    const { call } = session();
    await call('create_model', { ...column(), loads: [{ type: 'nodal3d', data: { nodeId: 11, fz: -5000, fx: 1, caseId: 1 } }] });
    const out = await call('pdelta', { case: 1, self_weight: false });
    expect(out.stable).toBe(false);
    expect(out.converged, 'no second-order solution exists, so none converged').toBe(false);
    expect(out.verification.status).toBe('not_computed');
    expect(out.largest_displacement).toBeNull();
    expect(out.b2).toBeNull();
    expect(out.warning).toMatch(/not a second-order solution/);
  });
});

describe('the model is changed only by the calls that say they change it', () => {
  it('modal with a mass source leaves the model, its revision and its fingerprint as they were', { timeout: 60_000 }, async () => {
    const { call } = session();
    await call('create_model', twoCases);
    const before = await call('get_model');
    const m = await call('modal', { mass_from_cases: { Dead: 1, Live: 0.25 }, modes: 2 });
    expect(m.mass_source).toEqual(['members by density', 'Dead × 1', 'Live × 0.25']);
    const after = await call('get_model');
    expect(after.revision).toBe(before.revision);
    expect(after.provenance.model_sha256).toBe(before.provenance.model_sha256);
  });

  it('an edit that fails part way leaves the model exactly as it was', async () => {
    const { call, refusal } = session();
    await call('create_model', twoCases);
    const before = await call('get_model');
    const why = await refusal('edit_model', { add_nodes: [{ x: 9, y: 0, z: 0 }], add_members: [{ node_i: 3, node_j: 99, section: 'IPE 300' }] });
    expect(why).toMatch(/no node 99/);
    const after = await call('get_model');
    expect(after.revision).toBe(before.revision);
    expect(after.summary.nodes).toBe(3);
    expect(after.provenance.model_sha256).toBe(before.provenance.model_sha256);
  });

  it('results answer for the revision they were computed on, and a model built after another does not read the other\'s results', async () => {
    const { call } = session();
    await call('create_model', twoCases);
    await call('set_combinations', { combinations: [{ name: 'D', factors: { Dead: 1 } }] });
    await call('solve', { self_weight: false });
    const a = await call('member_results', { members: [1], combination: 'D' });
    await call('copy_model', { name: 'heavier' });
    await call('edit_model', { add_member_loads: [{ members: [1, 2], qz: -10, case: 'Dead' }] });
    const b = await call('member_results', { members: [1], combination: 'D' });
    expect(b.model).toBe('m2');
    expect(b.result.members[0].extremes.My_kNm.max).toBeCloseTo(2 * a.result.members[0].extremes.My_kNm.max, 4);
    const again = await call('member_results', { model: 'm1', members: [1], combination: 'D' });
    expect(again.result.members[0].extremes.My_kNm.max).toBe(a.result.members[0].extremes.My_kNm.max);
  });
});

describe('self-weight is stated, never silently dropped or doubled', () => {
  it('names the one case it went into, says the second dead-load case does not carry it, and that with no D case the first case does', async () => {
    const a = session();
    await a.call('create_model', { ...twoCases, load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Finishes', type: 'D' }] });
    const two = await a.call('solve', { self_weight: true });
    expect(two.self_weight.in_cases).toEqual(['1 "Dead"']);
    expect(two.self_weight_warning).toMatch(/Only the first dead-load case carries the self-weight; 2 "Finishes" does not/);
    const b = session();
    await b.call('create_model', { ...twoCases, load_cases: [{ id: 1, name: 'Live', type: 'L' }, { id: 2, name: 'Wind', type: 'W' }] });
    const none = await b.call('solve', { self_weight: true });
    expect(none.self_weight.in_cases).toEqual(['1 "Live"']);
    expect(none.self_weight_warning).toMatch(/no dead-load \(D\) case/);
  });
});

