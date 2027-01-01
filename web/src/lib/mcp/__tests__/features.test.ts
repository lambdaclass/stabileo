/** The rest of the beta's tools, each with the numbers it answers checked: generators, units, sweeps, comparisons, the report, the step by step and the published examples. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withUnits } from '../units';
import { EXAMPLES } from '../knowledge';
import { GENERATOR_KINDS } from '../generators';
import { session, STEEL, ROLLER_X } from './helpers';

let root: string;
beforeAll(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-feat-'))); process.env.STABILEO_MCP_DIR = root; });
afterAll(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

describe('quantities written with their unit', () => {
  it('turn into the unit each field takes, and a unit of the wrong kind is refused', () => {
    expect(withUnits({ nodes: [{ x: '600 cm', y: '0 m', z: '12 ft' }] }).nodes[0]).toEqual({ x: 6, y: 0, z: expect.closeTo(3.6576, 9) });
    expect(withUnits({ materials: [{ e: '210 GPa', fy: '355 MPa', rho: '7850 kg/m3' }] }).materials[0]).toEqual({ e: 210000, fy: 355, rho: expect.closeTo(76.98, 2) });
    expect(withUnits({ add_nodal_loads: [{ fz: '-2 tf', fy: '500 N' }] }).add_nodal_loads[0]).toEqual({ fz: expect.closeTo(-19.6133, 4), fy: 0.5 });
    expect(withUnits({ add_member_loads: [{ qz: '-12 kN/m' }] }).add_member_loads[0].qz).toBe(-12);
    expect(withUnits({ name: '6 m beam' })).toEqual({ name: '6 m beam' });
    expect(withUnits({ params: { spanM: '2000 cm', baysX: '6; 6', baseRadius: '12 m', panels: 8 } }).params).toEqual({ spanM: 20, baysX: '6; 6', baseRadius: 12, panels: 8 });
    expect(withUnits({ add_settlements: [{ dz: '-10 mm' }], add_member_loads: [{ qz_end: '-3 kN/m' }] })).toEqual({ add_settlements: [{ dz: -0.01 }], add_member_loads: [{ qz_end: -3 }] });
    expect(() => withUnits({ nodes: [{ x: '24 kN' }] })).toThrow(/not a unit of length/);
  });

  it('build the same model as the plain numbers do', async () => {
    const a = session(), b = session();
    const model = (x: unknown, q: unknown) => ({ nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x, y: 0, z: 0 }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }], materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ nodeId: 1, type: 'fixed3d' }], loads: [{ type: 'distributed3d', data: { elementId: 1, qZI: q, qZJ: q, caseId: 1 } }] });
    const ra = await a.call('create_model', model('400 cm', '-5 kN/m'));
    const rb = await b.call('create_model', model(4, -5));
    expect(ra.provenance.model_sha256).toBe(rb.provenance.model_sha256);
  });
});

describe('generate_structure', () => {
  it('every kind generates with its defaults, solves under its self-weight and passes the app\'s checks without errors', { timeout: 120_000 }, async () => {
    for (const kind of GENERATOR_KINDS) {
      const { call } = session();
      const g = await call('generate_structure', { kind });
      expect(g.summary.members, kind).toBeGreaterThan(0);
      expect(Object.keys(g.roles).length, kind).toBeGreaterThan(0);
      const s = await call('solve', { self_weight: true });
      const weight = (g.summary.weight_kg * 9.80665) / 1000;
      const total = s.cases.reduce((sum: number, c: any) => sum + c.reactions_sum_kN.fz, 0);
      expect(Math.abs(total - weight) / weight, kind).toBeLessThan(2e-3);
    }
  });

  it('refuses a parameter the generator does not have, or a value out of its range, naming it', async () => {
    const { refusal } = session();
    expect(await refusal('generate_structure', { kind: 'dome', params: { span: 10 } })).toMatch(/params of dome: "span"/);
    expect(await refusal('generate_structure', { kind: 'latticeGirder', params: { panels: 0 } })).toMatch(/cannot be generated: panels/);
    expect(await refusal('generate_structure', { kind: 'truss', profiles: { chord: 'IPE 9999' } })).toMatch(/not in the catalogue/);
    expect(await refusal('generate_structure', { kind: 'tower' })).toMatch(/"tower" is not one of truss/);
  });
});

describe('studies', () => {
  it('parametric_sweep: deeper trusses deflect less, every row says whether its result is certified', { timeout: 60_000 }, async () => {
    const { call, ws } = session();
    const out = await call('parametric_sweep', {
      kind: 'truss', params: { kind: 'parallelChord', spanM: 12, riseM: 0, panelsPerHalf: 3 },
      vary: { param: 'depthM', values: [0.8, 1.2, 1.6] },
      loads: { add_member_loads: [{ section: 2, qz: -5, case: 'D' }] },
      combinations: [{ name: 'U', factors: { D: 1.4 } }],
    });
    expect(out.rows).toHaveLength(3);
    for (const r of out.rows) expect(r.error, JSON.stringify(r)).toBeUndefined();
    const defl = out.rows.map((r: any) => Math.abs(r.results[0].vertical_mm));
    expect(defl[0]).toBeGreaterThan(defl[1]);
    expect(defl[1]).toBeGreaterThan(defl[2]);
    expect(out.rows.every((r: any) => r.results[0].verification === 'certified')).toBe(true);
    expect(ws.models.size).toBe(0);
  });

  it('compare_models: a heavier section is heavier and stiffer, each side solved and named', async () => {
    const { call } = session();
    const beam = { nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }, { id: 3, x: 6, y: 0, z: 0 }], elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })), materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [1, 2].map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: -10, qZJ: -10, caseId: 1 } })) };
    await call('create_model', beam);
    await call('copy_model', { name: 'IPE 360' });
    await call('edit_model', { set_sections: [{ from_section: 1, section: 'IPE 360' }] });
    const c = await call('compare_models', { a: 'm1', b: 'm2' });
    expect(c.b.weight_kg).toBeGreaterThan(c.a.weight_kg);
    expect(Math.abs(c.results[0].largest_displacement_mm[1])).toBeLessThan(Math.abs(c.results[0].largest_displacement_mm[0]));
    expect(c.sections_only_in_b).toEqual(['IPE 360']);
  });
});

describe('report', () => {
  it('writes a PDF in the folder whose verification text counts the certified results instead of claiming them all', { timeout: 60_000 }, async () => {
    const { call, refusal } = session();
    await call('create_model', { nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }, { id: 3, x: 6, y: 0, z: 0 }], elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })), materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }], loads: [{ type: 'distributed3d', data: { elementId: 1, qZI: -10, qZJ: -10, caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 2, fz: -20, caseId: 2 } }] });
    expect(await refusal('report', { file: 'r.pdf', include: ['buckling'] })).toMatch(/buckling_combination/);
    const out = await call('report', { file: 'memo.pdf', language: 'en', include: ['review'] });
    const pdf = readFileSync(join(root, out.saved));
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const text = [...pdf.toString('latin1').matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]).join(' ');
    expect(text).toContain('0 of 2 static results above are certified');
    expect(text).not.toContain('Every static result above carries');
    expect(text).not.toContain('#code=');
  });
});

describe('explain_stiffness_method', () => {
  it('a plane frame step by step ends in the displacements solve gives', async () => {
    const { call } = session();
    await call('create_model', { nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 3 }, { id: 3, x: 4, y: 0, z: 3 }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 }], materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }], supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 3, type: 'fixed3d' }], loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 10, fz: -20, caseId: 1 } }] });
    const steps = await call('explain_stiffness_method', {});
    expect(steps.method).toMatch(/Plane frame/);
    await call('solve', { self_weight: false });
    const d = (await call('node_results', { nodes: [2], case: 1 })).result.displacements[0];
    const ux = steps.step7_solution_u_free.find((x: any) => /^u.*2/.test(x.dof) || x.dof === 'u2');
    expect(ux).toBeDefined();
    expect(Math.abs(ux.value * 1000 - d.ux_mm) / Math.abs(d.ux_mm)).toBeLessThan(1e-4);
  });
});

describe('the published worked examples', () => {
  it('give the answers they promise, within the tolerance they state', async () => {
    const read: Record<string, (call: (n: string, a?: Record<string, unknown>) => Promise<any>) => Promise<number[]>> = {
      'simply-supported-beam': async (call) => {
        const s = await call('solve', { self_weight: false });
        const m = await call('member_results', { members: [1, 2], case: 1 });
        const d = await call('node_results', { nodes: [2], case: 1 });
        return [s.cases[0].reactions_sum_kN.fz, Math.max(...m.result.members.map((x: any) => x.extremes.My_kNm.max)), -d.result.displacements[0].uz_mm];
      },
      'cantilever-point-load': async (call) => {
        await call('solve', { self_weight: false });
        const d = await call('node_results', { nodes: [1, 2], case: 1 });
        return [Math.abs(d.result.reactions[0].my_kNm), -d.result.displacements.find((x: any) => x.node === 2).uz_mm];
      },
    };
    expect(Object.keys(read).sort()).toEqual(EXAMPLES.map((e) => e.id).sort());
    for (const ex of EXAMPLES) {
      const { call } = session();
      for (const c of ex.calls) await call(c.tool, c.args);
      const got = await read[ex.id]!(call);
      ex.expected.forEach((e, i) => expect(Math.abs(got[i]! - e.value), `${ex.id}: ${e.quantity}`).toBeLessThanOrEqual(e.tolerance + 1e-9));
    }
  });
});

describe('create_model never drops part of a load', () => {
  const column = (load: Record<string, unknown>) => ({
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
    materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }], supports: [{ nodeId: 1, type: 'fixed3d' }],
    loads: [{ type: 'distributed3d', data: { elementId: 1, caseId: 1, ...load } }],
  });

  it('a load along global x is placed whole, an unknown field is refused, and one along the member in the local frame is taken', async () => {
    const { call, refusal } = session();
    await call('create_model', column({ qXI: 5, qXJ: 5 }));
    expect((await call('solve', { self_weight: false })).cases[0].reactions_sum_kN.fx).toBeCloseTo(-20, 6);
    expect(await refusal('create_model', column({ qZI: -1, qz: -2 }))).toMatch(/qz is not a field of a distributed3d load, and would be ignored/);
    await call('create_model', column({ qXI: -5, qXJ: -5, frame: 'local' }));
    const s = await call('solve', { self_weight: false });
    expect(Math.abs(s.cases[0].reactions_sum_kN.fz)).toBeCloseTo(20, 6);
  });
});
