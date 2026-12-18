/**
 * verify_result's tolerance belongs to the number checked, and each number is backed only by the
 * certificate of its own kind. The cases a magnitude elsewhere in the model used to hide.
 */
import { describe, it, expect } from 'vitest';
import { judge } from '../judgement';
import { session, STEEL, ROLLER_X } from './helpers';

describe('judge: the tolerance of the quantity asked about', () => {
  const base = { tolerancePct: 2, toleranceAbs: 0, bound: null, scale: 1000 };
  it('Codex\'s case: +1 kN claimed as −1 kN where the largest reaction is 1000 kN is not an agreement', () => {
    const j = judge({ ...base, claimed: -1, value: 1 });
    expect(j.verdict).toBe('opposite_sign');
    expect(j.allowed.total).toBeCloseTo(0.02, 12);
    expect(judge({ ...base, claimed: 1.5, value: 1 }).verdict).toBe('disagrees');
    expect(judge({ ...base, claimed: 1.01, value: 1 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: -3, value: 1 }).verdict).toBe('disagrees');
  });

  it('is the same at every order of magnitude, from 1e-6 to 1e6', () => {
    for (const k of [1e-6, 1e-3, 1, 1e3, 1e6]) {
      const at = (claimed: number) => judge({ tolerancePct: 2, toleranceAbs: 0, bound: null, scale: 1000 * k, claimed: claimed * k, value: k }).verdict;
      expect([at(1.01), at(1.03), at(-1), at(-1.5)], String(k)).toEqual(['agrees', 'disagrees', 'opposite_sign', 'disagrees']);
    }
  });

  it('a zero value needs an absolute tolerance in the quantity\'s unit, and takes the engine\'s bound as its precision', () => {
    expect(judge({ ...base, claimed: 0.001, value: 0 }).verdict).toBe('disagrees');
    expect(judge({ ...base, claimed: 0.001, value: 0, toleranceAbs: 0.01 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 0, value: 1e-12 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 0.0004, value: 0.0001, bound: 0.001 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 0.5, value: 0.0001, bound: 0.001 }).verdict).toBe('disagrees');
  });

  it('a proven bound widens the tolerance by exactly the bound, and a result that is not an equilibrium is not compared', () => {
    const j = judge({ ...base, claimed: 103, value: 100, bound: 1.5 });
    expect(j.allowed).toEqual({ relative: 2, absolute: 0, numerical_bound: 1.5, total: 3.5 });
    expect(j.verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 100, value: 100, invalid: 'did not converge' }).verdict).toBe('not_comparable');
  });
});

/** A beam whose two reactions are 1000 kN and 1 kN: P = 1001 kN at 0.01 m from the pin of a 10.01 m span. */
const lopsided = (k = 1) => ({
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0.01, y: 0, z: 0 }, { id: 3, x: 10.01, y: 0, z: 0 }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 }],
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }],
  load_cases: [{ id: 1, name: 'P', type: 'L' }],
  loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -1001 * k, caseId: 1 } }],
});

describe('verify_result on a model where one quantity is a thousand times another', () => {
  it('reactions: the 1 kN reaction is judged on its own size, with its own certificate', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    await call('solve', { self_weight: false });
    const v = await call('verify_result', { claims: [
      { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: -1 },
      { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.5 },
      { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.01 },
      { quantity: 'reaction', node: 1, component: 'fz', combination: 'P', value: 1000 },
      { quantity: 'reactions_sum', component: 'fz', combination: 'P', value: 1001 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['opposite_sign', 'disagrees', 'agrees', 'agrees', 'agrees']);
    expect(v.checks[0].stabileo).toBeCloseTo(1, 9);
    expect(v.checks[0].sign_convention).toMatch(/support exerts on the structure/);
    expect(v.checks[3].evidence.certificate).toBe('reaction');
    expect(v.checks[4].evidence.certificate).toBe('reaction_sum');
    expect(v.checks[4].evidence.bound).toBeGreaterThanOrEqual(v.checks[3].evidence.bound);
  });

  it('member forces and moments: end values take the end-force bound, extremes the diagram bound; a small shear is not hidden by a large one', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    await call('solve', { self_weight: false });
    const m = await call('member_results', { members: [1, 2], combination: 'P' });
    const short = m.result.members.find((x: any) => x.member === 2);
    const vz = short.ends.Vz_kN[1];
    expect(Math.abs(vz)).toBeCloseTo(1, 6);
    expect(short.ends_evidence.certificate).toBe('member_end_force');
    expect(short.extremes_evidence.certificate).toBe('diagram_extreme');
    const v = await call('verify_result', { claims: [
      { quantity: 'member_force', member: 2, component: 'Vz', at: 'end', combination: 'P', value: -vz },
      { quantity: 'member_force', member: 2, component: 'Vz', at: 'end', combination: 'P', value: vz * 1.01 },
      { quantity: 'member_force', member: 2, component: 'My', at: 'absmax', combination: 'P', value: 1000 * 0.01 * 0.999 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['opposite_sign', 'agrees', 'agrees']);
    expect(v.checks[0].evidence.certificate).toBe('member_end_force');
    expect(v.checks[2].evidence.certificate).toBe('diagram_extreme');
  });

  it('displacements and rotations: a node near the pin is judged on its own small value, in mm and mrad', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    await call('solve', { self_weight: false });
    const d = (await call('node_results', { nodes: [2, 3], combination: 'P' })).result.displacements;
    const uz2 = d.find((x: any) => x.node === 2).uz_mm, ry3 = d.find((x: any) => x.node === 3).ry_mrad;
    const v = await call('verify_result', { claims: [
      { quantity: 'displacement', node: 2, component: 'uz', combination: 'P', value: -uz2 },
      { quantity: 'displacement', node: 2, component: 'uz', combination: 'P', value: uz2 * 1.05 },
      { quantity: 'displacement', node: 3, component: 'ry', combination: 'P', value: ry3 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['opposite_sign', 'disagrees', 'agrees']);
    expect(v.checks[0].evidence.certificate).toBe('displacement');
    expect(v.checks[2].unit).toBe('mrad');
  });

  it('the verdicts do not change when every load is scaled by 1e-3 or 1e3', async () => {
    const verdicts = [];
    for (const k of [1e-3, 1, 1e3]) {
      const { call } = session();
      await call('create_model', lopsided(k));
      await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
      await call('solve', { self_weight: false });
      const v = await call('verify_result', { claims: [
        { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: -k },
        { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.5 * k },
        { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.01 * k },
      ] });
      verdicts.push(v.checks.map((c: any) => c.verdict));
    }
    expect(verdicts).toEqual(Array(3).fill(['opposite_sign', 'disagrees', 'agrees']));
  });
});

describe('frequencies and buckling factors', () => {
  const column = (n = 10, L = 5) => ({
    nodes: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: 0, y: 0, z: (L * i) / n })),
    elements: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
    materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
    supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } }, { nodeId: n + 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } }],
    loads: [{ type: 'nodal3d', data: { nodeId: n + 1, fz: -100, caseId: 1 } }],
  });

  it('a frequency is compared at full precision against its own enclosure, and a 5 % error disagrees', { timeout: 60_000 }, async () => {
    const { call } = session();
    await call('create_model', column());
    const m = await call('modal', { modes: 2 });
    const f = m.global_modes[0];
    const v = await call('verify_result', { claims: [
      { quantity: 'frequency', mode: f.mode, value: f.frequency_hz },
      { quantity: 'frequency', mode: f.mode, value: f.frequency_hz * 1.05 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['agrees', 'disagrees']);
    expect(Math.abs(v.checks[0].stabileo - f.frequency_hz)).toBeLessThanOrEqual(Math.abs(f.frequency_hz) * 5e-6);
    if (m.verification.status === 'certified' && f.enclosure_hz?.[1] !== null) expect(v.checks[0].evidence.certificate).toBe('frequency_enclosure');
    else expect(v.checks[0].evidence.status).not.toBe('certified');
  });

  it('only the first buckling factor can carry a certificate; the second never claims one', async () => {
    const { call } = session();
    await call('create_model', column());
    const b = await call('buckling', { case: 1, modes: 2, self_weight: false });
    expect(b.verification.covers).toMatch(/first load factor only/);
    const v = await call('verify_result', { claims: [
      { quantity: 'buckling_factor', case: 1, mode: 1, value: b.load_factors[0] },
      { quantity: 'buckling_factor', case: 1, mode: 2, value: b.load_factors[1] },
      { quantity: 'buckling_factor', case: 1, mode: 1, value: b.load_factors[0] * 1.1 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['agrees', 'agrees', 'disagrees']);
    expect(v.checks[1].evidence.status).toBe('not_certified');
    expect(v.checks[1].evidence.reason).toMatch(/first buckling factor only/);
  });
});

describe('evidence never borrows another kind\'s certificate', () => {
  it('solve lists the displacement bound for displacements, reaction bounds for reaction sums, diagram bounds for the governing forces', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    const s = await call('solve', { self_weight: false });
    const c = s.combinations[0];
    expect(c.verification.covers).toMatch(/displacements of every node; reactions and forces carry their own evidence/);
    expect(c.largest_displacement.evidence.certificate).toBe('displacement');
    expect(c.reactions_sum_evidence.fz.certificate).toBe('reaction_sum');
    for (const g of Object.values(c.governing_forces) as any[]) expect(g.evidence.certificate).toBe('diagram_extreme');
  });

  it('with several cases and no combinations every number says it is not certified, and why', async () => {
    const { call } = session();
    const twoCases = { ...lopsided(), load_cases: [{ id: 1, name: 'P', type: 'L' }, { id: 2, name: 'Q', type: 'L' }], loads: [...lopsided().loads, { type: 'nodal3d', data: { nodeId: 2, fz: -1, caseId: 2 } }] };
    await call('create_model', twoCases);
    await call('solve', { self_weight: false });
    const n = await call('node_results', { nodes: [1], case: 'P' });
    expect(n.result.reactions[0].evidence.status).toBe('not_computed');
    expect(n.result.reactions[0].evidence.reason).toMatch(/add combinations/);
    expect(n.result.displacements_evidence.translations.status).toBe('not_computed');
  });
});
