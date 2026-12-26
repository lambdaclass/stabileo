import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runGlobalSolve } from '../../../engine/live-calc';
import { initSolver } from '../../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { parseAppCall } from '../../capabilities/app-tool';
import { isVesselKind, SHELL_KINDS } from '../../../model/edit/vessels';
import { cross, norm, type Vec3 } from '../../../model/edit/affine';
import { appCommands, type ChatHost, commandDocs, runApp } from '..';

const host = (): ChatHost => ({ draft: false, apply: vi.fn(async () => ({ ok: true })), discard: vi.fn() });
const run = async (command: string, settings: Record<string, unknown> = {}) => (await runApp(parseAppCall({ steps: [{ command, settings }] }, commandDocs()), host(), () => true)).done[0]!;
const sizes = () => [modelStore.nodes.size, modelStore.elements.size, modelStore.supports.size, modelStore.loads.length, modelStore.quads.size + modelStore.plates.size];
const down = () => resultsStore.results3D!.reactions.reduce((s, r) => s + r.fz, 0);
/** What the members weigh, kN. */
const weight = () => [...modelStore.elements.values()].reduce((q, e) => {
  const [a, b] = [e.nodeI, e.nodeJ].map((n) => modelStore.nodes.get(n)!);
  return q + modelStore.sections.get(e.sectionId)!.a * modelStore.materials.get(e.materialId)!.rho * Math.hypot(b!.x - a!.x, b!.y - a!.y, (b!.z ?? 0) - (a!.z ?? 0));
}, 0);

const shellArea = (nodes: readonly number[]) => {
  const p = nodes.map((n): Vec3 => { const q = modelStore.nodes.get(n)!; return [q.x, q.y, q.z ?? 0]; }), minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return p.slice(2).reduce((q, c, k) => q + norm(cross(minus(p[k + 1]!, p[0]!), minus(c, p[0]!))) / 2, 0);
};

/** A portal in the plane y = 0, 6 m wide and 4 m high, with 10 kN/m on its beam. */
function portal() {
  const [a, b, c, d] = [[0, 0], [0, 4], [6, 4], [6, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!)), s = [...modelStore.sections.keys()][0]!;
  const members = [[a, b], [b, c], [c, d]].map(([i, j]) => modelStore.addElement(i!, j!, 'frame'));
  for (const m of members) modelStore.updateElement(m, { sectionId: s });
  modelStore.addSupport(a!, 'fixed3d');
  modelStore.addSupport(d!, 'fixed3d');
  modelStore.addDistributedLoad3D(members[1]!, 0, 0, -10, -10);
  return { beam: members[1]!, nodes: [a!, b!, c!, d!] };
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });
afterEach(() => { uiStore.analysisMode = '3d'; modelStore.clear(); });

describe('the assistant edits with the tools of the panels', () => {
  it('copies a portal along the building with purlins between, and every copy carries its load to its own supports', async () => {
    portal();
    const name = [...modelStore.sections.values()][0]!.name, before = sizes();
    expect(await run('copy', { by: [0, 5, 0], times: 3, link: name })).toMatchObject({ ok: true, data: { nodes: 12, members: 9, linkMembers: 12 } });
    expect(sizes()).toEqual([16, 9 + 3 + 12, 8, 4, 0]);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    expect(down()).toBeCloseTo(4 * 60 + weight(), 2);
    expect(await run('undo')).toMatchObject({ ok: true });
    expect(sizes()).toEqual(before);
  });

  it('copies at unequal spacings, around an axis, and mirrored', async () => {
    portal();
    await run('copy', { by: [0, 1, 0], spacings: [4, 6, 5] });
    expect([...new Set([...modelStore.nodes.values()].map((n) => n.y))].sort((a, b) => a - b)).toEqual([0, 4, 10, 15]);
    await run('undo');
    await run('copy', { turn: { through: [0, 0, 0], axis: 'z', angle: 90 }, times: 3 });
    expect(modelStore.nodes.size).toBe(2 + 4 * 2);
    expect([...modelStore.nodes.values()].some((n) => Math.abs(n.x) < 1e-9 && Math.abs(n.y! + 6) < 1e-9)).toBe(true);
    await run('undo');
    await run('copy', { mirror: { through: [6, 0, 0], normal: 'x' } });
    expect(Math.max(...[...modelStore.nodes.values()].map((n) => n.x))).toBeCloseTo(12, 9);
    expect(modelStore.nodes.size).toBe(6);
  });

  it('moves a part, and what joins it to the rest stretches', async () => {
    const { beam } = portal();
    expect(await run('move', { where: { ids: [beam] }, by: [0, 0, 1] })).toMatchObject({ ok: true, data: { nodes: 2, membersThatStretched: 2 } });
    expect(Math.max(...[...modelStore.nodes.values()].map((n) => n.z ?? 0))).toBe(5);
    expect(await run('move', { by: [0, 0, 0] })).toMatchObject({ ok: false });
    expect(await run('move', { by: [1, 0, 0], turn: { through: [0, 0, 0], axis: 'z', angle: 5 } })).toMatchObject({ ok: false, error: expect.stringMatching(/one of by, turn or mirror/) });
  });

  it('divides, joins again and flips members, and the load stays whole', async () => {
    const { beam } = portal();
    for (const parts of [2.5, 1, 21]) expect(() => parseAppCall({ steps: [{ command: 'divide', settings: { where: { ids: [beam] }, parts } }] }, commandDocs())).toThrow(/a whole number from 2 to 20/);
    expect(await run('divide', { where: { ids: [beam] }, parts: 4 })).toMatchObject({ ok: true, data: { divided: 1 } });
    expect(modelStore.elements.size).toBe(6);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    expect(down()).toBeCloseTo(60 + weight(), 3);
    expect(await run('join_members', {})).toMatchObject({ ok: true, data: { membersMade: 1, absorbed: 3 } });
    expect(modelStore.elements.size).toBe(3);
    const row = [...modelStore.elements.values()].find((e) => Math.abs(modelStore.nodes.get(e.nodeI)!.z! - modelStore.nodes.get(e.nodeJ)!.z!) < 1e-9)!, was = row.nodeI;
    expect(await run('flip_members', { where: { ids: [row.id] } })).toMatchObject({ ok: true, data: { flipped: 1 } });
    expect(modelStore.elements.get(row.id)!.nodeJ).toBe(was);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    expect(down()).toBeCloseTo(60 + weight(), 3);
  });

  it('joins two beams that only cross on the drawing, and says so before and after', async () => {
    const at = (x: number, y: number) => modelStore.addNode(x, y, 3), ends = [at(-2, 0), at(2, 0), at(0, -2), at(0, 2)];
    modelStore.addElement(ends[0]!, ends[1]!, 'frame');
    modelStore.addElement(ends[2]!, ends[3]!, 'frame');
    modelStore.addSupport(ends[0]!, 'fixed3d');
    expect(await run('look_over')).toMatchObject({ ok: true, data: { partsWithNoSupport: 1, crossings: 1 } });
    expect(await run('connect')).toMatchObject({ ok: true, data: { newNodes: 1 } });
    expect(modelStore.elements.size).toBe(4);
    expect(await run('look_over')).toMatchObject({ ok: true, data: { partsWithNoSupport: 0, crossings: 0 } });
    await run('undo');
    expect(modelStore.elements.size).toBe(2);
  });

  it('cleans up and renumbers', async () => {
    portal();
    const twin = modelStore.addNode(6, 0, 4), far = modelStore.addNode(9, 0, 4);
    modelStore.addElement(twin, far, 'frame');
    modelStore.addNode(20, 20, 20);
    expect(await run('clean_up')).toMatchObject({ ok: true, data: { mergedNodes: 1, removedOrphans: 1 } });
    expect(await run('renumber', { order: 'zyx', start: 101 })).toMatchObject({ ok: true });
    expect([...modelStore.nodes.keys()].sort((a, b) => a - b)[0]).toBe(101);
    expect(modelStore.nodes.get(101)!.z ?? 0).toBe(0);
  });

  it('fills the panels between beams with a slab, meshed at the size asked for', async () => {
    const p = [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
    p.forEach((n, k) => modelStore.addElement(n, p[(k + 1) % 4]!, 'frame'));
    expect(await run('fill_panels', { thickness: 0.15, size: 1 })).toMatchObject({ ok: true, data: { panels: 1, shells: 24 } });
    expect(await run('fill_panels', { thickness: 0.15, material: 'unobtainium' })).toMatchObject({ ok: false, error: expect.stringMatching(/no "unobtainium" in the model/) });
  });

  it('meshes a slab of any outline around its openings, joined to the columns in it, and it weighs what it should', async () => {
    const top = modelStore.addNode(4, 3, 3), foot = modelStore.addNode(4, 3, 0);
    modelStore.addElement(foot, top, 'frame');
    modelStore.addSupport(foot, 'fixed3d');
    const L = [[0, 0, 3], [10, 0, 3], [10, 4, 3], [6, 4, 3], [6, 8, 3], [0, 8, 3]];
    const done = await run('mesh_area', { outline: L, holes: [[[1, 5, 3], [3, 5, 3], [3, 7, 3], [1, 7, 3]], { centre: [8, 2, 3], radius: 0.5 }], size: 0.5, thickness: 0.2 });
    expect(done).toMatchObject({ ok: true });
    expect([...modelStore.quads.values()].some((q) => q.nodes.includes(top))).toBe(true);
    const area = [...modelStore.quads.values(), ...modelStore.plates.values()].reduce((q, s) => q + shellArea(s.nodes), 0);
    const octagon = 2 * Math.SQRT2 * 0.5 ** 2;
    expect(area).toBeCloseTo(10 * 4 + 6 * 4 - 4 - octagon, 9);
    expect(await run('mesh_area', { outline: L, size: 0.5, thickness: 0.2 })).toMatchObject({ ok: false });
    expect(await run('mesh_area', { outline: [[0, 0, 0], [1, 0, 0], [2, 0, 0]], size: 0.5, thickness: 0.2 })).toMatchObject({ ok: false });
    await run('undo');
    expect(sizes()).toEqual([2, 1, 1, 0, 0]);
  });

  it.each(SHELL_KINDS)('puts up a %s that solves, or is ready to be held', async (shape) => {
    const curved = !isVesselKind(shape);
    const done = await run('add_shell', { shape, at: [10, 5, 0], ...(curved ? { thickness: 0.15 } : {}) });
    expect(done).toMatchObject({ ok: true });
    expect(done.data!.shells as number).toBeGreaterThan(10);
    if (!curved) expect(done.data!.supports as number).toBeGreaterThan(0);
    await run('undo');
    expect(sizes()).toEqual([0, 0, 0, 0, 0]);
  }, 30_000);

  it('a tank stands on its own weight while the water pushes its wall out', async () => {
    expect(await run('add_shell', { shape: 'groundTank', dimensions: { radius: 4, height: 3, fill: 2.5, around: 24, along: 6, roof: 'none' } })).toMatchObject({ ok: true });
    expect(await run('add_shell', { shape: 'groundTank', dimensions: { legs: 8 } })).toMatchObject({ ok: false, error: expect.stringMatching(/a groundTank has no legs/) });
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const shells = [...modelStore.quads.values(), ...modelStore.plates.values()].reduce((q, x) => q + shellArea(x.nodes) * x.thickness * modelStore.materials.get(x.materialId)!.rho, 0);
    expect(down()).toBeCloseTo(shells, 6);
    expect(Math.max(...resultsStore.results3D!.displacements.map((d) => Math.hypot(d.ux, d.uy)))).toBeGreaterThan(1e-6);
  }, 60_000);

  it('offers them only where there is space to draw in', () => {
    const ids = () => appCommands().map((c) => c.id);
    uiStore.analysisMode = '3d';
    expect(ids()).toContain('copy');
    uiStore.analysisMode = '2d';
    expect(ids()).not.toContain('copy');
  });
});
