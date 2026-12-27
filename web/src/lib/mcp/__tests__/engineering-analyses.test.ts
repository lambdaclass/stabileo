/** What edit_model and create_model set, honoured by every analysis and carried by every file, each against its closed form. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL } from './helpers';

const E = 200e6, L = 6, P = 200, H = 5;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));
const FOOT = { tx: true, ty: true, tz: true, rx: true, ry: false, rz: true };

const column = (support: Record<string, unknown> = { type: 'fixed3d' }) => ({
  name: 'column', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: L }], materials: [STEEL],
  sections: [{ id: 1, name: 'square', shape: 'rectangle', b: 0.2, h: 0.2 }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
  supports: [{ nodeId: 1, ...support }], loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: H, fz: -P, caseId: 1 } }],
});
const I = 0.2 ** 4 / 12;

describe('stiffness factors', () => {
  it('scale the buckling load and the frequency as EI does', async () => {
    const read = async (factor?: number) => {
      const s = session();
      await s.call('create_model', column());
      if (factor) await s.call('edit_model', { set_stiffness: [{ members: [1], iy: factor, iz: factor }] });
      const b = await s.call('buckling', { case: 1, modes: 1, self_weight: false }), m = await s.call('modal', { modes: 2 });
      return { p: b.load_factors[0] * P, f: m.first_global_mode.x.frequency_hz };
    };
    const whole = await read(), cracked = await read(0.35);
    expect(rel(whole.p, Math.PI ** 2 * E * I / (4 * L * L))).toBeLessThan(0.01);
    expect(rel(cracked.p / whole.p, 0.35)).toBeLessThan(0.01);
    expect(rel(cracked.f / whole.f, Math.sqrt(0.35))).toBeLessThan(0.01);
  });
});

describe('a rotational spring at the foot', () => {
  const kry = 4000;
  const spring = { type: 'custom3d', dofRestraints: FOOT, kry };

  it('lowers the critical load to the root of kL·tan(kL) = k_θL/EI', async () => {
    const s = session();
    await s.call('create_model', column(spring));
    let lo = 0, hi = Math.PI / 2 - 1e-9;
    for (let i = 0; i < 80; i++) { const x = (lo + hi) / 2; if (x * Math.tan(x) < kry * L / (E * I)) lo = x; else hi = x; }
    const b = await s.call('buckling', { case: 1, modes: 1, self_weight: false });
    expect(rel(b.load_factors[0] * P, E * I * (lo / L) ** 2)).toBeLessThan(0.01);
  });

  it('enters the second-order sway', async () => {
    const s = session();
    await s.call('create_model', column(spring));
    await s.call('edit_model', { divide_members: [{ members: [1], parts: 4 }] });
    const k = Math.sqrt(P / (E * I)), sin = Math.sin(k * L), cos = Math.cos(k * L);
    const sway = (H * sin / (k * P)) / (cos - P * sin / (k * kry)) - H * L / P;
    const out = await s.call('pdelta', { case: 1, self_weight: false });
    expect(out.converged).toBe(true);
    expect(rel(out.largest_displacement.second_order.ux_mm / 1000, sway)).toBeLessThan(0.01);
  });
});

describe('temperature', () => {
  it('buckles a bar held at both ends at N = EAαΔT', async () => {
    const s = session();
    await s.call('create_model', { ...column(), supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 2, type: 'fixed3d' }], loads: [] });
    await s.call('edit_model', { add_thermal_loads: [{ members: [1], dt_c: 50 }] });
    const N = Math.abs((await s.call('node_results', { nodes: [1], case: 1 })).result.reactions[0].fz_kN);
    expect(N).toBeGreaterThan(1);
    const b = await s.call('buckling', { case: 1, modes: 1, self_weight: false });
    expect(rel(b.load_factors[0] * N, 4 * Math.PI ** 2 * E * I / (L * L))).toBeLessThan(0.03);
  });

  it('lengthens a free column by the same amount in first and second order', async () => {
    const s = session();
    await s.call('create_model', { ...column(), loads: [] });
    await s.call('edit_model', { add_thermal_loads: [{ members: [1], dt_c: 40 }] });
    const r = await s.call('pdelta', { case: 1, self_weight: false });
    const uz = (await s.call('node_results', { nodes: [2], case: 1 })).result.displacements[0].uz_mm;
    expect(uz).toBeGreaterThan(1);
    expect(r.largest_displacement.second_order.uz_mm).toBeCloseTo(uz, 6);
  });
});

describe('the files', () => {
  let root: string;
  beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-eng-'))); process.env.STABILEO_MCP_DIR = root; });
  afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

  it('a .ded, a bundle and the report carry springs, factors, turns, temperature and area loads', async () => {
    const s = session();
    const nodes = [[0, 0], [6, 0], [0, 4], [6, 4]].map(([x, y], i) => ({ id: i + 1, x, y, z: 0 }));
    await s.call('create_model', {
      name: 'floor', nodes, materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
      elements: [[1, 2], [3, 4], [1, 3], [2, 4]].map(([a, b], i) => ({ id: i + 1, type: 'frame', nodeI: a, nodeJ: b, materialId: 1, sectionId: 1 })),
      supports: nodes.map((n) => ({ nodeId: n.id, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: false, rx: true, ry: true, rz: true }, kz: 9000 })),
    });
    await s.call('edit_model', {
      set_stiffness: [{ members: [1], iy: 0.5 }], set_orientation: [{ members: [2], roll_deg: 90 }],
      add_thermal_loads: [{ members: [1], dt_c: 10, dt_gradient_c: 5 }], add_area_loads: [{ members: [1, 2, 3, 4], q: 3 }],
    });
    const read = async (model?: string) => (await s.call('node_results', { nodes: [1, 2, 3, 4], case: 1, ...(model ? { model } : {}) })).result;
    const before = await read();
    expect(before.reactions.reduce((n: number, r: { fz_kN: number }) => n + r.fz_kN, 0)).toBeGreaterThan(72);
    const file = await s.call('export_model', { file: 'floor.ded', format: 'ded' });
    expect(file).toBeTruthy();
    await s.call('import_model', { file: 'floor.ded' });
    expect(await read()).toEqual(before);
    await s.call('export_bundle', { file: 'floor-bundle.json' });
    const replay = await s.call('replay_bundle', { file: 'floor-bundle.json' });
    expect(replay.identical).toBe(true);
    expect((await s.raw('report', { file: 'floor.pdf' })).isError).toBeFalsy();
    expect((await s.raw('open_in_stabileo')).isError).toBeFalsy();
  });
});
