import { beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { outcomeFromText, outcomeFromToolCall, type ToolOutcome } from '../capabilities/build-model';
import { compactSnapshotForAi, normalizeSnapshotReleases } from '../build-model';

/**
 * What the plane tools leave in the model, read back as statics: reactions with their sign, in
 * kN and kN·m, against values worked by hand. Self-weight is off, so the loads asked for are the
 * only ones. A load asked downward gives upward (positive) vertical reactions whichever end of
 * the member is node I, and a new plane model solves on its first run.
 */

type Mode = '2d' | '3d' | 'pro';

function reset(mode: Mode): void {
  uiStore.analysisMode = mode;
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
}

const current = (mode: Mode): Record<string, unknown> | undefined => (modelStore.nodes.size
  ? { ...compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>), analysisMode: mode === '2d' ? '2d' : '3d' }
  : undefined);

function place(o: ToolOutcome | null): Record<string, unknown> {
  if (o?.kind !== 'snapshot') throw new Error(`not a model: ${o?.kind}`);
  modelStore.restore(normalizeSnapshotReleases(o.snapshot) as unknown as ModelSnapshot);
  return o.snapshot;
}

const call = (mode: Mode, name: string, input: Record<string, unknown>) =>
  place(outcomeFromToolCall(name, { interpretation: 'test', ...input }, current(mode), mode === 'pro'));

interface Statics { rx: number; rz: number; my: number; byNode: Map<number, { rx: number; rz: number; my: number }>; uzOf: (nodeId: number) => number }

async function solvedPlane(): Promise<Statics> {
  const out = await runGlobalSolve();
  if (!out.ok) throw new Error(`not solved: ${out.error}`);
  const r = resultsStore.results!;
  const byNode = new Map(r.reactions.map((x) => [x.nodeId, { rx: x.rx, rz: x.rz, my: x.my }]));
  const sum = (k: 'rx' | 'rz' | 'my') => r.reactions.reduce((s, x) => s + x[k], 0);
  return { rx: sum('rx'), rz: sum('rz'), my: sum('my'), byNode, uzOf: (id) => r.displacements.find((d) => d.nodeId === id)!.uz };
}

async function solvedSpace(): Promise<{ fx: number; fy: number; fz: number }> {
  const out = await runGlobalSolve();
  if (!out.ok) throw new Error(`not solved: ${out.error}`);
  const r = resultsStore.results3D!;
  const sum = (k: 'fx' | 'fy' | 'fz') => r.reactions.reduce((s, x) => s + x[k], 0);
  return { fx: sum('fx'), fy: sum('fy'), fz: sum('fz') };
}

const steel = { materials: [{ id: 1, grade: 'S275' }], sections: [{ id: 1, profile: 'IPE 300' }] };
const member = (id: number, a: number, b: number, reversed: boolean) => ({ id, type: 'frame', nodeI: reversed ? b : a, nodeJ: reversed ? a : b, sectionId: 1, materialId: 1 });

/** A 6 m beam on a pin and a roller with a node at midspan, each half drawn the way `reversed` says. */
function beam(reversed: readonly [boolean, boolean], loads: unknown[] = []): void {
  call('2d', 'create_model', {
    analysisMode: '2d', ...steel,
    nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 3, y: 0 }, { id: 3, x: 6, y: 0 }],
    elements: [member(1, 1, 2, reversed[0]), member(2, 2, 3, reversed[1])],
    supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 3, type: 'rollerX' }],
    loads,
  });
}

const DRAWN: ReadonlyArray<readonly [boolean, boolean]> = [[false, false], [true, true], [false, true], [true, false]];

beforeEach(() => reset('2d'));

describe('a distributed load asked downward pushes down, whichever way the member was drawn', () => {
  it.each(DRAWN)('set_all_beam_loads −10 kN/m on 6 m: +30 kN at each support, halves reversed %s, %s', async (...reversed) => {
    beam(reversed);
    call('2d', 'set_all_beam_loads', { q: -10 });
    expect(modelStore.loads.map((l) => l.data)).toMatchObject([{ qI: -10, qJ: -10 }, { qI: -10, qJ: -10 }]);
    const s = await solvedPlane();
    expect(s.byNode.get(1)!.rz).toBeCloseTo(30, 9);
    expect(s.byNode.get(3)!.rz).toBeCloseTo(30, 9);
    expect(s.rx).toBeCloseTo(0, 9);
    expect(s.uzOf(2), 'midspan goes down').toBeLessThan(0);
  });

  it.each(DRAWN)('add_distributed_load −10 kN/m on each half: +30 kN at each support, halves reversed %s, %s', async (...reversed) => {
    beam(reversed);
    call('2d', 'add_distributed_load', { element_id: 1, q: -10 });
    call('2d', 'add_distributed_load', { element_id: 2, q: -10 });
    const s = await solvedPlane();
    expect(s.byNode.get(1)!.rz).toBeCloseTo(30, 9);
    expect(s.byNode.get(3)!.rz).toBeCloseTo(30, 9);
    expect(s.uzOf(2)).toBeLessThan(0);
  });

  it.each(DRAWN)('a load asked upward lifts: −30 kN at each support, halves reversed %s, %s', async (...reversed) => {
    beam(reversed);
    call('2d', 'set_all_beam_loads', { q: 10 });
    const s = await solvedPlane();
    expect(s.byNode.get(1)!.rz).toBeCloseTo(-30, 9);
    expect(s.byNode.get(3)!.rz).toBeCloseTo(-30, 9);
    expect(s.uzOf(2), 'midspan goes up').toBeGreaterThan(0);
  });

  it.each(DRAWN)('the tools agree with the same load written in create_model, halves reversed %s, %s', async (...reversed) => {
    beam(reversed, [1, 2].map((elementId) => ({ type: 'distributed', data: { elementId, qI: -10, qJ: -10 } })));
    const written = await solvedPlane();
    beam(reversed);
    call('2d', 'set_all_beam_loads', { q: -10 });
    const set = await solvedPlane();
    expect(set.rz).toBeCloseTo(written.rz, 9);
    expect(written.rz).toBeCloseTo(60, 9);
    expect(set.uzOf(2)).toBeCloseTo(written.uzOf(2), 12);
  });

  it.each(DRAWN)('a load added joins the one already there: 4 + 6 kN/m give 60 kN, halves reversed %s, %s', async (...reversed) => {
    beam(reversed, [1, 2].map((elementId) => ({ type: 'distributed', data: { elementId, qI: -4, qJ: -4 } })));
    call('2d', 'add_distributed_load', { element_id: 1, q: -6 });
    call('2d', 'add_distributed_load', { element_id: 2, q: -6 });
    const s = await solvedPlane();
    expect(s.byNode.get(1)!.rz).toBeCloseTo(30, 9);
    expect(s.byNode.get(3)!.rz).toBeCloseTo(30, 9);
  });

  it.each(DRAWN)('set_all_beam_loads replaces the load already there, halves reversed %s, %s', async (...reversed) => {
    beam(reversed, [1, 2].map((elementId) => ({ type: 'distributed', data: { elementId, qI: -4, qJ: -4 } })));
    call('2d', 'set_all_beam_loads', { q: -10 });
    expect((await solvedPlane()).rz).toBeCloseTo(60, 9);
  });

  it('a beam from a generator, loaded afterwards', async () => {
    call('2d', 'create_beam', { span: 6 });
    call('2d', 'set_all_beam_loads', { q: -10 });
    const s = await solvedPlane();
    expect([...s.byNode.values()].map((r) => r.rz)).toEqual([expect.closeTo(30, 9), expect.closeTo(30, 9)]);
  });

  it.each(DRAWN)('two spans of 4 m under 6 kN/m: 9, 30 and 9 kN, spans reversed %s, %s', async (...reversed) => {
    call('2d', 'create_model', {
      analysisMode: '2d', ...steel,
      nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 4, y: 0 }, { id: 3, x: 8, y: 0 }],
      elements: [member(1, 1, 2, reversed[0]), member(2, 2, 3, reversed[1])],
      supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }, { id: 3, nodeId: 3, type: 'rollerX' }],
    });
    call('2d', 'set_all_beam_loads', { q: -6 });
    const s = await solvedPlane();
    expect(s.byNode.get(1)!.rz).toBeCloseTo(9, 6);
    expect(s.byNode.get(2)!.rz).toBeCloseTo(30, 6);
    expect(s.byNode.get(3)!.rz).toBeCloseTo(9, 6);
  });

  it.each([false, true])('two load cases keep their own loads (second end first: %s)', async (reversed) => {
    beam([reversed, reversed]);
    modelStore.model.loadCases = [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }];
    modelStore.model.combinations = [{ id: 1, name: 'D + L', factors: [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }] }];
    modelStore.addDistributedLoad(1, -5, -5, undefined, undefined, 2);
    modelStore.addDistributedLoad(2, -5, -5, undefined, undefined, 2);
    call('2d', 'add_distributed_load', { element_id: 1, q: -10 });
    call('2d', 'add_distributed_load', { element_id: 2, q: -10 });
    const solved = modelStore.solveCombinations(false);
    if (!solved || typeof solved === 'string') throw new Error(`not solved: ${solved}`);
    const total = (r: { reactions: Array<{ rz: number }> }) => r.reactions.reduce((s, x) => s + x.rz, 0);
    expect(total(solved.perCase.get(1)!)).toBeCloseTo(60, 9);
    expect(total(solved.perCase.get(2)!)).toBeCloseTo(30, 9);
    expect(total(solved.perCombo.get(1)!)).toBeCloseTo(90, 9);
  });
});

describe('a load across a member that is not horizontal', () => {
  const lone = (to: { x: number; y: number }, reversed: boolean) => call('2d', 'create_model', {
    analysisMode: '2d', ...steel,
    nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, ...to }],
    elements: [member(1, 1, 2, reversed)],
    supports: [{ id: 1, nodeId: 1, type: 'fixed' }],
  });

  it.each([false, true])('on a 3-4-5 rafter −10 kN/m is across it, not straight down: 30 kN along x and 40 kN up (second end first: %s)', async (reversed) => {
    lone({ x: 4, y: 3 }, reversed);
    call('2d', 'add_distributed_load', { element_id: 1, q: -10 });
    const s = await solvedPlane();
    expect(s.rx).toBeCloseTo(-30, 9);
    expect(s.rz).toBeCloseTo(40, 9);
  });

  it.each([false, true])('set_all_beam_loads leaves a rafter and a column alone (second end first: %s)', (reversed) => {
    lone({ x: 4, y: 3 }, reversed);
    expect(() => call('2d', 'set_all_beam_loads', { q: -10 })).toThrow(/No beams in model/);
    reset('2d');
    lone({ x: 0, y: 4 }, reversed);
    expect(() => call('2d', 'set_all_beam_loads', { q: -10 })).toThrow(/No beams in model/);
  });

  it.each([false, true])('on a 4 m column +5 kN/m pushes toward +x: 20 kN and 40 kN·m at its foot (drawn downward: %s)', async (reversed) => {
    lone({ x: 0, y: 4 }, reversed);
    call('2d', 'add_distributed_load', { element_id: 1, q: 5 });
    const s = await solvedPlane();
    expect(s.rx).toBeCloseTo(-20, 9);
    expect(s.rz).toBeCloseTo(0, 9);
    expect(Math.abs(s.my)).toBeCloseTo(40, 9);
  });

  const ANGLES = [0, 1, 15, 45, 80, 86, 87, 87.3, 87.5, 88, 89.9, 90, 90.1, 92.5, 93, 100, 135, 179];
  it.each(ANGLES)('at %s° from the horizontal the reactions do not depend on which end is node I', async (deg) => {
    const rad = deg * Math.PI / 180, to = { x: 5 * Math.cos(rad), y: 5 * Math.sin(rad) };
    const run = async (reversed: boolean) => {
      reset('2d');
      lone(to, reversed);
      call('2d', 'add_distributed_load', { element_id: 1, q: -7 });
      return solvedPlane();
    };
    const forward = await run(false), backward = await run(true);
    expect(backward.rx).toBeCloseTo(forward.rx, 9);
    expect(backward.rz).toBeCloseTo(forward.rz, 9);
    expect(backward.my).toBeCloseTo(forward.my, 9);
    expect(Math.hypot(forward.rx, forward.rz)).toBeCloseTo(35, 9);
    const upright = Math.abs(Math.sin(rad)) > 0.999;
    if (upright) expect(forward.rx, 'negative on an upright member pushes toward −x').toBeGreaterThan(0);
    else expect(forward.rz, 'negative pushes down').toBeGreaterThan(0);
  });
});

describe('space models take the load along global Z', () => {
  it.each(['3d', 'pro'] as const)('%s: −10 kN/m on a 6 m beam drawn toward −x gives 60 kN up', async (mode) => {
    for (const tool of ['add_distributed_load', 'set_all_beam_loads'] as const) {
      reset(mode);
      call(mode, 'create_model', {
        analysisMode: '3d', materials: steel.materials, sections: [{ id: 1, name: 'IPE 300' }],
        nodes: [{ id: 1, x: 6, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 0 }],
        elements: [member(1, 1, 2, false)],
        supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }, { id: 2, nodeId: 2, type: 'pinned3d' }],
      });
      call(mode, tool, tool === 'add_distributed_load' ? { element_id: 1, q: -10 } : { q: -10 });
      const s = await solvedSpace();
      expect(s.fz).toBeCloseTo(60, 6);
      expect(s.fx).toBeCloseTo(0, 6);
      expect(s.fy).toBeCloseTo(0, 6);
    }
  });
});

describe('a new plane model says its drawing plane and solves on its first run', () => {
  it('a 3 m cantilever with 5 kN at its tip and 2 kN/m: 11 kN and 24 kN·m', async () => {
    const snapshot = call('2d', 'create_cantilever', { length: 3, p_tip: -5, q: -2 });
    expect(snapshot.drawPlane2D).toBe('xy');
    expect(uiStore.analysisPlane2D).toBe('xy');
    const s = await solvedPlane();
    expect(s.rz).toBeCloseTo(11, 9);
    expect(Math.abs(s.my)).toBeCloseTo(24, 9);
    expect(s.rx).toBeCloseTo(0, 9);
  });

  const CALLS: ReadonlyArray<readonly [string, Record<string, unknown>, number]> = [
    ['create_beam', { span: 6, q: -10 }, 60],
    ['create_beam', { span: 6, p_tip: -50 }, 50],
    ['create_beam', { span: 6, q: -10, p_tip: -50 }, 110],
    ['create_cantilever', { length: 3, p_tip: -5 }, 5],
    ['create_cantilever', { length: 3, q: -2 }, 6],
    ['create_cantilever', { length: 3, p_tip: -5, q: -2 }, 11],
    ['create_continuous_beam', { spans: [4, 5, 4], q: -8 }, 104],
    ['create_portal_frame', { width: 6, height: 4, q_beam: -10, h_lateral: 5 }, 60],
    ['create_truss', { span: 12, height: 2, n_panels: 4, top_load: -10 }, 50],
    ['create_multi_story_frame', { n_bays: 2, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10, h_lateral: 4 }, 200],
  ];
  it.each(CALLS)('%s %j: %s kN of vertical reaction', async (name, input, total) => {
    const snapshot = call('2d', name, input);
    expect(snapshot.drawPlane2D).toBe('xy');
    expect((await solvedPlane()).rz).toBeCloseTo(total, 6);
  });

  const line = (y: number, loads: unknown[]) => ({
    analysisMode: '2d', ...steel,
    nodes: [{ id: 1, x: 0, y }, { id: 2, x: 3, y }],
    elements: [member(1, 1, 2, false)],
    supports: [{ id: 1, nodeId: 1, type: 'fixed' }],
    loads,
  });
  const tipLoads = [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: -5, my: 0 } }, { type: 'distributed', data: { elementId: 1, qI: -2, qJ: -2 } }];

  it.each([0, 1, -2.5])('a model written member by member on the line y = %s', async (y) => {
    expect(call('2d', 'create_model', line(y, tipLoads)).drawPlane2D).toBe('xy');
    const s = await solvedPlane();
    expect(s.rz).toBeCloseTo(11, 9);
    expect(Math.abs(s.my)).toBeCloseTo(24, 9);
  });

  it('a tip moment written in create_model reaches the support', async () => {
    call('2d', 'create_model', line(0, [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: 0, my: 7 } }]));
    const s = await solvedPlane();
    expect(Math.abs(s.my)).toBeCloseTo(7, 9);
    expect(s.rz).toBeCloseTo(0, 9);
  });

  it('a whole model written as text says its plane too', async () => {
    const { analysisMode, nodes, elements, supports } = line(0, []);
    const snapshot = {
      analysisMode,
      nodes: nodes.map((n) => [n.id, n]), elements: elements.map((e) => [e.id, e]), supports: supports.map((s) => [s.id, s]),
      materials: [[1, { id: 1, grade: 'S275' }]], sections: [[1, { id: 1, profile: 'IPE 300' }]],
      loads: [{ type: 'nodal', data: { id: 1, nodeId: 2, fx: 0, fz: -5, my: 0 } }],
      nextId: { node: 3, element: 2, material: 2, section: 2, support: 2, load: 2 },
    };
    const placed = place(outcomeFromText(JSON.stringify({ snapshot, interpretation: 'a cantilever' })));
    expect(placed.drawPlane2D).toBe('xy');
    expect((await solvedPlane()).rz).toBeCloseTo(5, 9);
  });

  it('a space model says none', () => {
    reset('3d');
    expect(call('3d', 'create_portal_frame_3d', { width: 6, depth: 4, height: 3 })).not.toHaveProperty('drawPlane2D');
  });
});

describe('an edit keeps the plane of the project it changes', () => {
  it.each(['xy', 'xz', 'yz'] as const)('a project in %s stays there', (plane) => {
    call('2d', 'create_portal_frame', { width: 6, height: 4 });
    uiStore.analysisPlane2D = plane;
    expect(call('2d', 'change_section', { section: 'IPE 400' }).drawPlane2D).toBe(plane);
    expect(uiStore.analysisPlane2D).toBe(plane);
  });

  it('a project that never said its plane is not given one', () => {
    call('2d', 'create_cantilever', { length: 3, p_tip: -5 });
    uiStore.analysisPlane2D = undefined;
    expect(call('2d', 'add_nodal_load', { node_id: 2, fz: -1 })).not.toHaveProperty('drawPlane2D');
    expect(uiStore.analysisPlane2D).toBeUndefined();
  });

  it('undo, redo and reopening keep the plane a new model said', async () => {
    call('2d', 'create_beam', { span: 4 });
    historyStore.pushState();
    call('2d', 'create_cantilever', { length: 3, p_tip: -5, q: -2 });
    const saved = structuredClone(modelStore.snapshot());
    historyStore.undo();
    expect(uiStore.analysisPlane2D).toBe('xy');
    expect(modelStore.elements.size).toBe(1);
    historyStore.redo();
    expect(uiStore.analysisPlane2D).toBe('xy');
    expect((await solvedPlane()).rz).toBeCloseTo(11, 9);
    reset('2d');
    uiStore.analysisPlane2D = undefined;
    modelStore.restore(saved);
    expect(uiStore.analysisPlane2D).toBe('xy');
    const s = await solvedPlane();
    expect(s.rz).toBeCloseTo(11, 9);
    expect(Math.abs(s.my)).toBeCloseTo(24, 9);
  });
});
