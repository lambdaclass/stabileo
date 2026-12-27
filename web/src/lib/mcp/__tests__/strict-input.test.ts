/** What a caller writes is either understood or refused: no field, unit or parameter is dropped in silence. */
import { describe, it, expect } from 'vitest';
import { session, STEEL, ROLLER_X } from './helpers';
import { withUnits } from '../units';

const beam = (extra: Record<string, unknown> = {}) => ({
  name: 'beam', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }], materials: [STEEL],
  sections: [{ id: 1, name: 'IPE 300' }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 2, type: 'custom3d', dofRestraints: ROLLER_X }], ...extra,
});

describe('arguments', () => {
  it('a misspelled or unknown field is refused with the nearest one, and the model stays as it was', async () => {
    const s = session();
    await s.call('create_model', beam());
    const before = await s.call('get_model');
    const said = await s.refusal('edit_model', { add_member_loads: [{ members: [1], q: -12 }] });
    expect(said).toMatch(/"q"/);
    expect(await s.refusal('solve', { selfweight: false })).toMatch(/did you mean "self_weight"/);
    expect((await s.call('get_model')).model_sha256).toBe(before.model_sha256);
  });

  it('a load with no component is refused, and one written as zero is kept', async () => {
    const s = session();
    await s.call('create_model', beam());
    expect(await s.refusal('edit_model', { add_member_loads: [{ members: [1] }] })).toMatch(/no component/);
    expect(await s.refusal('edit_model', { add_nodal_loads: [{ node: 2 }] })).toMatch(/no component/);
    await s.call('edit_model', { add_nodal_loads: [{ node: 2, fz: 0 }] });
  });

  it('lists sent as JSON text and numbers sent as text give the same model', async () => {
    const a = session(), b = session();
    const m = beam();
    await a.call('create_model', m);
    await b.call('create_model', { ...m, nodes: JSON.stringify(m.nodes) });
    await a.call('edit_model', { add_member_loads: [{ members: [1], qz: -12 }] });
    await b.call('edit_model', { add_member_loads: JSON.stringify([{ members: [1], qz: '-12' }]) });
    expect((await b.call('get_model')).model_sha256).toBe((await a.call('get_model')).model_sha256);
  });

  it('a generator refuses a parameter it does not have, nested ones too', async () => {
    const s = session();
    expect(await s.refusal('generate_structure', { kind: 'truss', params: { span: 20 } })).toMatch(/did you mean "spanM"/);
    expect(await s.refusal('generate_structure', { kind: 'shed', params: { column: { hight: 3 } } })).toMatch(/params\.column/);
  });

  it('a member of no length is refused, and a doubled one is pointed out', async () => {
    const s = session();
    await s.call('create_model', beam());
    expect(await s.refusal('edit_model', { move_nodes: [{ id: 2, x: 0, y: 0, z: 0 }] })).toMatch(/no length/);
    const r = await s.call('edit_model', { add_members: [{ node_i: 2, node_j: 1, section: 'IPE 300', material: 1 }] });
    expect(JSON.stringify(r)).toMatch(/joins the same nodes as member 1/);
  });
});

describe('quantities', () => {
  const load = (qz: string) => withUnits({ add_member_loads: [{ qz }] }).add_member_loads[0].qz;
  const force = (fz: string) => withUnits({ add_nodal_loads: [{ fz }] }).add_nodal_loads[0].fz;

  it('in US units', () => {
    expect(load('-1 klf')).toBeCloseTo(-14.5939, 4);
    expect(load('-1000 plf')).toBeCloseTo(-14.5939, 4);
    expect(force('10 kips')).toBeCloseTo(44.4822, 4);
    expect(withUnits({ add_nodal_loads: [{ my: '1 kip-ft' }] }).add_nodal_loads[0].my).toBeCloseTo(1.355818, 6);
    expect(withUnits({ nodes: [{ x: `12'-6"` }] }).nodes[0].x).toBeCloseTo(3.81, 9);
    expect(withUnits({ materials: [{ e: '29000 ksi' }] }).materials[0].e).toBeCloseTo(199948, 0);
    expect(withUnits({ materials: [{ rho: '490 pcf' }] }).materials[0].rho).toBeCloseTo(76.97, 2);
  });

  it('a thousands separator that could be a decimal is refused, and one that cannot is read', () => {
    expect(() => force('1,200 kN')).toThrow(/two ways/);
    expect(force('1,200,000 N')).toBeCloseTo(1200, 9);
    expect(force('1,200.5 kN')).toBeCloseTo(1200.5, 9);
    expect(force('1.200,5 kN')).toBeCloseTo(1200.5, 9);
    expect(force('12,5 kN')).toBeCloseTo(12.5, 9);
    expect(force('1.5e3 N')).toBeCloseTo(1.5, 9);
  });
});

describe('session state', () => {
  it('naming another model does not change the current one', async () => {
    const s = session();
    const a = await s.call('create_model', beam({ name: 'a' }));
    const b = await s.call('create_model', beam({ name: 'b' }));
    await s.call('get_model', { model: a.model });
    expect((await s.call('get_model')).model).toBe(b.model);
    await s.call('select_model', { model: a.model });
    expect((await s.call('get_model')).model).toBe(a.model);
  });

  it('a refused analysis leaves the self-weight as it was', async () => {
    const s = session();
    await s.call('create_model', beam());
    await s.call('edit_model', { add_member_loads: [{ members: [1], qz: -10 }] });
    await s.call('solve', { self_weight: false });
    await s.refusal('buckling', { self_weight: true });
    const r = await s.call('node_results', { supported: true, case: 'D' });
    expect(r.self_weight).toBe(false);
    expect(r.result.reactions.reduce((n: number, x: any) => n + x.fz_kN, 0)).toBeCloseTo(60, 6);
  });
});

describe('deflection between nodes', () => {
  it('the vertical one is reported when a larger horizontal nodal movement governs, and equals 5qL⁴/384EI', async () => {
    const s = session();
    await s.call('create_model', beam());
    await s.call('edit_model', { add_member_loads: [{ members: [1], qz: -10 }], add_nodal_loads: [{ node: 2, fx: 20000 }] });
    const r = await s.call('solve', { self_weight: false });
    const c = r.cases?.[0] ?? r.results?.[0];
    const iy = (await s.call('get_model', { part: 'sections' })).entries[0];
    const I = iy.as_solved.iy;
    const want = 5 * 10 * 6 ** 4 / (384 * 200e6 * I) * 1000;
    expect(c.largest_displacement.total_mm).toBeGreaterThan(want);
    expect(Math.abs(c.largest_vertical_between_nodes.uz_mm)).toBeCloseTo(want, 1);
  });

  it('a claim about it alone can be verified, in another unit too', async () => {
    const s = session();
    await s.call('create_model', beam());
    await s.call('edit_model', { add_member_loads: [{ members: [1], qz: -10 }] });
    const solved = await s.call('solve', { self_weight: false });
    const mm = Math.abs((solved.cases?.[0] ?? solved.results?.[0]).largest_vertical_between_nodes.uz_mm);
    const claim = { quantity: 'member_deflection', member: 1, case: 'D' };
    const r = await s.call('verify_result', { claims: [{ ...claim, value: mm }, { ...claim, value: mm / 25.4, unit: 'in' }] });
    expect(JSON.stringify(r)).not.toMatch(/carries no load/);
    expect(r.checks.map((c: any) => c.verdict)).toEqual(['agrees', 'agrees']);
  });
});

describe('the answer of solve', () => {
  it('is one line per result when there are many, with the same numbers and the governing ones over all', async () => {
    const s = session();
    await s.call('create_model', beam());
    await s.call('edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }], add_member_loads: [{ members: [1], qz: -10, case: 'Dead load' }, { members: [1], qz: -4, case: 'Live' }] });
    await s.call('set_combinations', { combinations: Array.from({ length: 24 }, (_, k) => ({ name: `C${k}`, factors: { 'Dead load': 1 + k / 100, Live: 1.6 } })) });
    const compact = await s.raw('solve', { self_weight: false });
    const full = await s.raw('solve', { self_weight: false, detail: 'full' });
    expect(compact.content[0]!.text.length).toBeLessThan(0.5 * full.content[0]!.text.length);
    const [c, f] = [JSON.parse(compact.content[0]!.text), JSON.parse(full.content[0]!.text)];
    for (const [k, x] of c.combinations.entries()) {
      expect(x.governing_forces.My_kNm.value).toBe(f.combinations[k].governing_forces.My_kNm.value);
      expect(x.verification).toBe(f.combinations[k].verification.status);
    }
    expect(c.governing_over_all.forces.My_kNm).toEqual({ member: 1, result: 'C23', value: expect.closeTo((10 * 1.23 + 4 * 1.6) * 36 / 8, 3) });
  });
});
