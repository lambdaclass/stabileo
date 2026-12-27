/** Loads, supports and member properties an engineer sets, each against its closed form or its resultant. */
import { describe, it, expect } from 'vitest';
import { session, STEEL, ROLLER_X } from './helpers';
import { modelStore } from '../../store/model.svelte';

const E = 200e6;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));
type Case = Record<string, any>;

const column = (extra: Record<string, unknown> = {}) => ({
  name: 'column', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 6 }], materials: [STEEL],
  sections: [{ id: 1, name: 'HEB 200' }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
  supports: [{ nodeId: 1, type: 'fixed3d' }], ...extra,
});
const beam = (extra: Record<string, unknown> = {}) => ({
  name: 'beam', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }], materials: [STEEL],
  sections: [{ id: 1, name: 'IPE 300' }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 2, type: 'custom3d', dofRestraints: ROLLER_X }], ...extra,
});
const solved = async (s: ReturnType<typeof session>): Promise<Case> => (await s.call('solve', { self_weight: false })).cases[0];
const nodes = async (s: ReturnType<typeof session>, ids: number[]) => (await s.call('node_results', { nodes: ids, case: '1' })).result;
const inertia = async (s: ReturnType<typeof session>) => (await s.call('get_model', { part: 'sections' })).entries[0].as_solved;

describe('loads along members', () => {
  it('wind along global x on a column: base shear qh and moment qh²/2', async () => {
    const s = session();
    await s.call('create_model', column());
    await s.call('edit_model', { add_member_loads: [{ members: [1], qx: 2, qx_end: 5 }] });
    await solved(s);
    const r = (await nodes(s, [1])).reactions[0];
    expect(r.fx_kN).toBeCloseTo(-(2 + 5) / 2 * 6, 6);
    expect(Math.abs(r.my_kNm)).toBeCloseTo(2 * 18 + 3 * 6 / 2 * 4, 5);
    expect(r.fz_kN).toBeCloseTo(0, 6);
  });

  it('snow per metre of plan on a rafter adds up to q times the plan length', async () => {
    const s = session();
    await s.call('create_model', { ...beam(), nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 3 }] });
    await s.call('edit_model', { add_member_loads: [{ members: [1], qz: -2, frame: 'projected' }] });
    expect((await solved(s)).reactions_sum_kN.fz).toBeCloseTo(12, 6);
  });

  it('a uniform temperature on a bar held at both ends gives EAαΔT, and on a free one αΔTL', async () => {
    const held = session();
    await held.call('create_model', beam({ supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 2, type: 'fixed3d' }] }));
    await held.call('edit_model', { add_thermal_loads: [{ members: [1], dt_c: 30 }] });
    const r = await solved(held);
    const { a } = await inertia(held);
    expect(rel(Math.abs(r.governing_forces.N_kN.value), E * a * 1.2e-5 * 30)).toBeLessThan(1e-3);
    const free = session();
    await free.call('create_model', beam());
    await free.call('edit_model', { add_thermal_loads: [{ members: [1], dt_c: 30 }] });
    await solved(free);
    expect((await nodes(free, [2])).displacements[0].ux_mm).toBeCloseTo(1.2e-5 * 30 * 6000, 4);
  });
});

describe('loads per area', () => {
  const grid = (z: (x: number, y: number) => number, nx = 4, ny = 3, lx = 6, ly = 4) => {
    const at = (i: number, j: number) => 1 + i + j * nx;
    const list = Array.from({ length: nx * ny }, (_, k) => { const i = k % nx, j = Math.floor(k / nx); return { id: k + 1, x: i * lx, y: j * ly, z: z(i * lx, j * ly) }; });
    const elements: Case[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i + 1 < nx; i++) elements.push({ id: elements.length + 1, type: 'frame', nodeI: at(i, j), nodeJ: at(i + 1, j), materialId: 1, sectionId: 1 });
    const along = elements.length;
    for (let i = 0; i < nx; i++) for (let j = 0; j + 1 < ny; j++) elements.push({ id: elements.length + 1, type: 'frame', nodeI: at(i, j), nodeJ: at(i, j + 1), materialId: 1, sectionId: 1 });
    return { model: { name: 'grid', nodes: list, materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], elements, supports: list.map((n) => ({ nodeId: n.id, type: 'fixed3d' })) }, along, all: elements.map((e) => e.id as number) };
  };
  const sums = async (s: ReturnType<typeof session>) => (await solved(s)).reactions_sum_kN;

  it.each(['twoWay', 'oneWay'] as const)('%s over the panels of a floor adds up to q times its area', async (distribution) => {
    const s = session();
    const g = grid(() => 3);
    await s.call('create_model', g.model);
    const r = await s.call('edit_model', { add_area_loads: [{ members: g.all, q: 5, distribution }] });
    expect(JSON.stringify(r.changed)).toMatch(/144 m²/);
    expect((await sums(s)).fz).toBeCloseTo(5 * 18 * 8, 5);
  });

  it('a two-way panel gives its short sides the triangle, qb²/4, and its long ones the trapezoid', async () => {
    const s = session();
    const g = grid(() => 0, 2, 2);
    await s.call('create_model', g.model);
    await s.call('edit_model', { add_area_loads: [{ members: g.all, q: 5 }] });
    const share = (id: number) => modelStore.loads.filter((l) => (l.data as Case).elementId === id).reduce((n, l) => { const d = l.data as Case; const L = modelStore.getElementLength(id); return n - (d.qZI + d.qZJ) / 2 * ((d.b ?? L) - (d.a ?? 0)); }, 0);
    expect(share(3)).toBeCloseTo(5 * 4 * 4 / 4, 9);
    expect(share(1)).toBeCloseTo(5 * (6 * 4 - 2 * 4 * 4 / 4) / 2, 9);
  });

  it('on a slope: per m² of surface, per m² of plan, and square to it', async () => {
    const slope = 0.5, k = Math.sqrt(1 + slope ** 2), plan = 18 * 8;
    const run = async (acts: string, direction = 'down') => {
      const s = session();
      const g = grid((_x, y) => slope * y);
      await s.call('create_model', g.model);
      await s.call('edit_model', { add_area_loads: [{ members: g.all, q: 2, acts, direction }] });
      return sums(s);
    };
    expect(rel((await run('along')).fz, 2 * plan * k)).toBeLessThan(1e-5);
    expect((await run('projected')).fz).toBeCloseTo(2 * plan, 5);
    const suction = await run('normal', 'up');
    expect(suction.fz).toBeCloseTo(-2 * plan, 5);
    expect(suction.fy).toBeCloseTo(2 * plan * slope, 5);
  });

  it('on purlins alone: half the distance to each neighbour, the outer ones their inner half', async () => {
    const s = session();
    const g = grid((_x, y) => (y > 4 ? 2 : y === 4 ? 1 : 0));
    await s.call('create_model', g.model);
    const purlins = g.all.filter((id) => id <= g.along);
    await s.call('edit_model', { add_area_loads: [{ members: purlins, q: 1.5, acts: 'projected' }] });
    const q = (id: number) => -(modelStore.loads.find((l) => (l.data as Case).elementId === id)!.data as Case).qZI;
    expect(q(1)).toBeCloseTo(1.5 * 2, 9);
    expect(q(4)).toBeCloseTo(1.5 * 4, 9);
    expect(q(7)).toBeCloseTo(1.5 * 2, 9);
    expect((await sums(s)).fz).toBeCloseTo(1.5 * 18 * 8, 6);
  });

  it('wind on a wall of columns, and a direction in the wall is refused', async () => {
    const s = session();
    const n = 4, h = 5, bay = 6;
    await s.call('create_model', {
      name: 'wall', nodes: Array.from({ length: 2 * n }, (_, k) => ({ id: k + 1, x: 0, y: (k % n) * bay, z: k < n ? 0 : h })), materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      elements: [...Array.from({ length: n }, (_, k) => ({ id: k + 1, type: 'frame', nodeI: k + 1, nodeJ: k + 1 + n, materialId: 1, sectionId: 1 })), ...Array.from({ length: n - 1 }, (_, k) => ({ id: n + k + 1, type: 'truss', nodeI: n + k + 1, nodeJ: n + k + 2, materialId: 1, sectionId: 1 }))],
      supports: Array.from({ length: n }, (_, k) => ({ nodeId: k + 1, type: 'fixed3d' })),
    });
    expect(await s.refusal('edit_model', { add_area_loads: [{ members: [1, 2, 3, 4], q: 0.8, acts: 'normal', direction: '+y' }] })).toMatch(/edge-on/);
    await s.call('edit_model', { add_area_loads: [{ members: [1, 2, 3, 4], q: 0.8, acts: 'normal', direction: '+x' }] });
    await solved(s);
    const r = (await nodes(s, [1, 2, 3, 4])).reactions;
    expect(r.map((x: Case) => -x.fx_kN)).toEqual([0.8 * 3 * h, 0.8 * 6 * h, 0.8 * 6 * h, 0.8 * 3 * h].map((v) => expect.closeTo(v, 6)));
  });

  it('refuses members out of plane, on one line, and purlins that do not reach as far as the others', async () => {
    const s = session();
    const g = grid((x, y) => (x === 6 && y === 4 ? 1 : 0));
    await s.call('create_model', g.model);
    expect(await s.refusal('edit_model', { add_area_loads: [{ members: g.all, q: 1 }] })).toMatch(/not in the plane/);
    expect(await s.refusal('edit_model', { add_area_loads: [{ members: [1, 2], q: 1 }] })).toMatch(/one line/);
    expect(await s.refusal('edit_model', { add_area_loads: [{ members: [1, 2, 3, 7, 8], q: 1 }] })).toMatch(/start and end together/);
    expect(modelStore.loads.length).toBe(0);
  });

  it('on the roof of a generated shed, by the purlins\' section', async () => {
    const s = session();
    const shed = await s.call('generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 5, clearHeightM: 7 } });
    const r = await s.call('edit_model', { add_area_loads: [{ sections: [String(shed.roles.purlin.section)], q: 1, acts: 'projected' }] });
    expect(JSON.stringify(r.changed)).toMatch(/fz -480 kN/);
    expect((await sums(s)).fz).toBeCloseTo(480, 4);
  });
});

describe('supports', () => {
  it('a spring gives F/k, and a held direction with a spring on it is refused', async () => {
    const s = session();
    const dofRestraints = { tx: true, ty: true, tz: false, rx: true, ry: true, rz: true };
    expect(await s.refusal('create_model', column({ supports: [{ nodeId: 1, type: 'custom3d', dofRestraints, kx: 100 }] }))).toMatch(/both held and on the spring/);
    await s.call('create_model', column({ supports: [{ nodeId: 1, type: 'custom3d', dofRestraints, kz: 20000 }] }));
    await s.call('edit_model', { add_nodal_loads: [{ node: 1, fz: -100 }] });
    await solved(s);
    expect((await nodes(s, [1])).displacements[0].uz_mm).toBeCloseTo(-5, 6);
  });

  it('a rotational spring at the foot of a cantilever adds Mh/k to PL³/3EI', async () => {
    const s = session();
    await s.call('create_model', column({ supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: true }, kry: 5000 }] }));
    await s.call('edit_model', { add_nodal_loads: [{ node: 2, fx: 10 }] });
    await solved(s);
    const { iy } = await inertia(s);
    const bend = 10 * 6 ** 3 / (3 * E * iy);
    expect(rel((await nodes(s, [2])).displacements[0].ux_mm / 1000, bend + 60 / 5000 * 6)).toBeLessThan(0.01);
  });

  it('a support that can lift lets go where the load pulls it up', async () => {
    const s = session();
    const three = (uplift: boolean) => ({
      name: 'lift', nodes: [0, 4, 8].map((x, k) => ({ id: k + 1, x, y: 0, z: 0 })), materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
      elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, materialId: 1, sectionId: 1 })),
      supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 2, type: 'custom3d', dofRestraints: ROLLER_X }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X, uplift_free: uplift }],
    });
    const end = async (uplift: boolean) => {
      await s.call('create_model', three(uplift));
      await s.call('edit_model', { add_member_point_loads: [{ members: [1], at_m: 2, fz: -50 }] });
      await solved(s);
      const r = await nodes(s, [3]);
      return { fz: r.reactions[0].fz_kN, uz: r.displacements[0].uz_mm };
    };
    expect((await end(false)).fz).toBeLessThan(-1);
    const free = await end(true);
    expect(free.fz).toBeCloseTo(0, 6);
    expect(free.uz).toBeGreaterThan(0);
  });
});

describe('member properties', () => {
  const deflection = async (extra: Record<string, unknown>, edit: Record<string, unknown> = {}) => {
    const s = session();
    await s.call('create_model', beam(extra));
    await s.call('edit_model', { ...edit, add_member_loads: [{ members: [1], qz: -10 }] });
    await solved(s);
    return { s, mm: (await s.call('member_results', { members: [1], case: '1' })).result.members?.[0]?.deflection.from_chord_mm ?? null, raw: await s.call('member_results', { members: [1], case: '1' }) };
  };
  const depth = (x: { raw: Case }) => { const m = JSON.stringify(x.raw).match(/"from_chord_mm":([\d.]+)/); return Number(m![1]); };

  it('a stiffness factor of 0.35 on iy bends the beam 1/0.35 times more', async () => {
    const whole = await deflection({}), cracked = await deflection({}, { set_stiffness: [{ members: [1], iy: 0.35 }] });
    expect(rel(depth(cracked) / depth(whole), 1 / 0.35)).toBeLessThan(0.02);
  });

  it('turned 90°, an I bends about its weak axis', async () => {
    const strong = await deflection({}), weak = await deflection({}, { set_orientation: [{ members: [1], roll_deg: 90 }] });
    const { iy, iz } = await inertia(strong.s);
    expect(rel(depth(weak) / depth(strong), iy / iz)).toBeLessThan(0.02);
  });

  it('a rectangle, a circle, a pipe and a tube by their dimensions have their areas and inertias', async () => {
    const s = session();
    await s.call('create_model', beam({ sections: [{ id: 1, name: 'B', shape: 'rectangle', b: 0.3, h: 0.6 }] }));
    expect(await inertia(s)).toMatchObject({ a: expect.closeTo(0.18, 9), iy: expect.closeTo(0.3 * 0.6 ** 3 / 12, 9), iz: expect.closeTo(0.6 * 0.3 ** 3 / 12, 9) });
    const r = await s.call('edit_model', { add_sections: [{ name: 'C400', shape: 'circle', d: 0.4 }, { name: 'P', shape: 'pipe', d: 0.2, t: 0.01 }, { name: 'T', shape: 'tube', b: 0.1, h: 0.2, t: 0.008 }] });
    expect(r.changed).toHaveLength(3);
    const sec = Object.fromEntries((await s.call('get_model', { part: 'sections' })).entries.map((x: Case) => [x.name, x.table]));
    expect(sec.C400.iy).toBeCloseTo(Math.PI * 0.4 ** 4 / 64, 9);
    expect(sec.P.a).toBeCloseTo(Math.PI * (0.2 ** 2 - 0.18 ** 2) / 4, 9);
    expect(sec.T.a).toBeCloseTo(0.1 * 0.2 - 0.084 * 0.184, 9);
    expect(await s.refusal('edit_model', { add_sections: [{ name: 'X', shape: 'rectangle', b: 300, h: 600 }] })).toMatch(/metres/);
    await s.call('edit_model', { add_materials: [{ name: 'H30', e: 25000, rho: 25 }], set_materials: [{ members: [1], material: 'H30' }], set_sections: [{ members: [1], section: 'C400' }] });
    expect((await s.call('get_model')).summary.materials[0].name).toBe('H30');
  });

  it('dividing a member keeps the results, and gives the node asked for', async () => {
    const s = session();
    await s.call('create_model', beam());
    await s.call('edit_model', { add_member_loads: [{ members: [1], qz: -10, qz_end: -4, from_m: 1 }] });
    const before = await solved(s);
    const r = await s.call('edit_model', { divide_members: [{ members: [1], at_m: [2.5] }] });
    expect(JSON.stringify(r.changed)).toMatch(/divided/);
    const after = await solved(s);
    expect(after.reactions_sum_kN.fz).toBeCloseTo(before.reactions_sum_kN.fz, 6);
    expect(rel(after.governing_forces.My_kNm.value, before.governing_forces.My_kNm.value)).toBeLessThan(1e-3);
  });
});

describe('one call for a whole frame', () => {
  it('ends, braces, combinations and shapes are taken by create_model', async () => {
    const s = session();
    await s.call('create_model', beam({
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, end_i: 'pinned', end_j: 'pinned', roll_deg: 0 }],
      supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 2, type: 'fixed3d' }],
      load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }],
      loads: [{ type: 'distributed3d', data: { elementId: 1, qZI: -10, caseId: 1 } }, { type: 'distributed3d', data: { elementId: 1, qZI: -5, caseId: 2 } }],
      combinations: [{ name: 'U', factors: { D: 1.2, L: 1.6 } }],
    }));
    const r = await s.call('solve', { self_weight: false });
    expect(r.combinations[0].governing_forces.My_kNm.value).toBeCloseTo((12 + 8) * 36 / 8, 5);
  });

  it('cases are cleared and removed, except one a combination uses', async () => {
    const s = session();
    await s.call('create_model', beam());
    await s.call('edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }, { name: 'Old', type: 'W' }], add_member_loads: [{ members: [1], qz: -10, case: 'D' }, { members: [1], qz: -3, case: 'Live' }, { members: [1], qy: 1, case: 'Old' }] });
    await s.call('set_combinations', { combinations: [{ name: 'S', factors: { D: 1, Live: 1 } }] });
    expect(await s.refusal('edit_model', { remove_load_cases: ['Live'] })).toMatch(/combinations S/);
    await s.call('edit_model', { remove_load_cases: ['Old'], clear_loads: ['Live'], add_member_loads: [{ members: [1], qz: -6, case: 'Live' }] });
    const r = await s.call('solve', { self_weight: false });
    expect(r.cases.map((c: Case) => c.name)).toHaveLength(2);
    expect(r.combinations[0].reactions_sum_kN.fz).toBeCloseTo(16 * 6, 6);
  });
});

it('a load case given by name is kept while it has no loads, also when the app has a default of that name', async () => {
  const { call } = session();
  const m = await call('create_model', { nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }], materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], supports: [{ nodeId: 1, type: 'fixed3d' }], load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }, { id: 3, name: 'Wind', type: 'W' }] });
  expect(m.summary.load_cases.map((c: { name: string }) => c.name)).toEqual(['Dead', 'Live', 'Wind']);
  await call('edit_model', { add_nodal_loads: [{ node: 2, fx: 5, case: 'Wind' }] });
  expect((await call('solve', { self_weight: false })).cases.find((c: { name: string }) => c.name === 'Wind').reactions_sum_kN.fx).toBeCloseTo(-5, 6);
});
