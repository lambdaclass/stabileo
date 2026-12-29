import { beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { toolDefinitions } from '../capabilities/registry';
import { placeGenerated, planeTruss } from '../generated-place';

/**
 * A roof truss asked in the plane workspace is a plane model that solves there, with the forces
 * the same truss has in space: its two bearings carry everything, and its bars work. Self-weight
 * is off, so the loads are the roof's alone.
 */

function place(mode: '2d' | '3d', input: Record<string, unknown>): void {
  uiStore.analysisMode = mode;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const o = outcomeFromToolCall('create_roof_truss', { interpretation: 'a truss', ...input });
  if (o?.kind !== 'generated') throw new Error(`not generated: ${o?.kind}`);
  placeGenerated(o.spec, '2026-01-01T00:00:00Z');
  uiStore.includeSelfWeight = false;
}

interface Solved { bearings: Array<[x: number, up: number]>; across: number; largest: number; applied: number; bending: number; sag: number }

async function solved(mode: '2d' | '3d'): Promise<Solved> {
  const out = await runGlobalSolve();
  if (!out.ok) throw new Error(`not solved: ${out.error}`);
  const applied = -modelStore.loads.reduce((sum, l) => sum + Number((l.data as { fz?: number }).fz ?? 0), 0);
  const xOf = (id: number) => modelStore.nodes.get(id)!.x;
  if (mode === '2d') {
    const r = resultsStore.results!;
    const held = r.reactions.filter((x) => Math.abs(x.rz) > 1e-6);
    return { bearings: held.map((x): [number, number] => [xOf(x.nodeId), x.rz]).sort((a, b) => a[0] - b[0]), across: r.reactions.reduce((s, x) => s + x.rx, 0), largest: Math.max(...r.elementForces.map((f) => Math.abs(f.nStart))), applied, bending: Math.max(...r.elementForces.flatMap((f) => [Math.abs(f.mStart), Math.abs(f.mEnd)])), sag: Math.max(...r.displacements.map((d) => Math.abs(d.uz))) };
  }
  const r = resultsStore.results3D!;
  const held = r.reactions.filter((x) => Math.abs(x.fz) > 1e-6);
  return { bearings: held.map((x): [number, number] => [xOf(x.nodeId), x.fz]).sort((a, b) => a[0] - b[0]), across: r.reactions.reduce((s, x) => s + x.fx, 0), largest: Math.max(...r.elementForces.map((f) => Math.abs(f.nStart))), applied, bending: Math.max(...r.elementForces.flatMap((f) => [Math.abs(f.myStart), Math.abs(f.myEnd), Math.abs(f.mzStart), Math.abs(f.mzEnd)])), sag: Math.max(...r.displacements.map((d) => Math.abs(d.uz))) };
}

beforeEach(() => { uiStore.analysisPlane2D = 'xy'; });

describe('a roof truss in the plane workspace', () => {
  it('is offered there, and the generators of space structures are not', () => {
    const names = toolDefinitions('2d', false).map((tool) => tool.name);
    expect(names).toContain('create_roof_truss');
    for (const space of ['create_shed', 'create_structure', 'create_footbridge']) expect(names).not.toContain(space);
  });

  it('is written as a plane model: no depth, two supports, plane loads, in XY whatever plane the project was in', () => {
    uiStore.analysisPlane2D = 'xz';
    place('2d', { span_m: 12 });
    expect([...modelStore.nodes.values()].every((n) => n.z === undefined || n.z === 0)).toBe(true);
    expect(Math.max(...[...modelStore.nodes.values()].map((n) => n.y))).toBeGreaterThan(0);
    expect([...modelStore.supports.values()].map((s) => s.type).sort()).toEqual(['pinned', 'rollerX']);
    expect(new Set(modelStore.loads.map((l) => l.type))).toEqual(new Set(['nodal']));
    expect(uiStore.analysisPlane2D).toBe('xy');
  });

  it.each([
    ['the 12 m one asked with nothing else', { span_m: 12 }],
    ['a 24 m Howe truss 2.4 m deep', { span_m: 24, depth_m: 2.4, web: 'howe' }],
    ['a 30 m arched truss', { span_m: 30, kind: 'arch' }],
  ] as const)('%s solves on its two bearings with the forces it has in space', async (_what, input) => {
    place('3d', input);
    const space = await solved('3d');
    place('2d', input);
    const plane = await solved('2d');

    expect(plane.bearings).toHaveLength(2);
    expect(plane.bearings[0]![0]).toBeCloseTo(0, 9);
    expect(plane.bearings[1]![0]).toBeCloseTo(input.span_m, 9);
    expect(plane.bearings[0]![1] + plane.bearings[1]![1], 'the bearings carry the roof loads').toBeCloseTo(plane.applied, 6);
    expect(plane.bearings[0]![1], 'a symmetric truss shares them').toBeCloseTo(plane.applied / 2, 6);
    expect(plane.across).toBeCloseTo(0, 6);
    expect(plane.largest, 'its bars work').toBeGreaterThan(plane.applied / 4);

    expect(plane.applied).toBeCloseTo(space.applied, 9);
    expect(plane.bearings.map(([, up]) => up)).toEqual(space.bearings.map(([, up]) => expect.closeTo(up, 6)));
    expect(plane.largest).toBeCloseTo(space.largest, 4);
    expect(plane.bending, 'its chords are frame members: they bend in the plane as they do in space').toBeGreaterThan(0.1);
    expect(plane.bending).toBeCloseTo(space.bending, 4);
    expect(plane.sag).toBeCloseTo(space.sag, 7);
  });

  it('the 12 m truss carries its roof live load of 0.96 kN/m² on 12 m by 5 m: 57.6 kN', () => {
    place('2d', { span_m: 12 });
    const live = modelStore.model.loadCases.find((c) => c.type === 'Lr')!;
    const total = -modelStore.loads.filter((l) => (l.data as { caseId?: number }).caseId === live.id).reduce((s, l) => s + Number((l.data as { fz?: number }).fz ?? 0), 0);
    expect(total).toBeCloseTo(57.6, 6);
  });
});

describe('what a plane cannot hold is not written as a plane model', () => {
  const truss = () => ({
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }, { id: 3, x: 3, y: 0, z: 1 }],
    supports: [
      { id: 1, nodeId: 1, type: 'custom3d', dofFrame: 'global', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } },
      { id: 2, nodeId: 2, type: 'custom3d', dofFrame: 'global', dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } },
      { id: 3, nodeId: 3, type: 'custom3d', dofFrame: 'global', dofRestraints: { tx: false, ty: true, tz: false, rx: true, ry: false, rz: true } },
    ],
    loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 3, fx: 2, fy: 0, fz: -10, mx: 0, my: 0, mz: 0, caseId: 1 } }],
  });

  it('a truss in X–Z: a pin, a roller and nothing where it was only held in its plane', () => {
    expect(planeTruss(truss())).toEqual({
      nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }, { id: 3, x: 3, y: 1 }],
      supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }],
      loads: [{ type: 'nodal', data: { id: 1, nodeId: 3, fx: 2, fz: -10, my: 0, caseId: 1 } }],
    });
  });

  it.each([
    ['a node out of the plane', (t: ReturnType<typeof truss>) => { t.nodes[2]!.y = 0.5; }],
    ['a force across the plane', (t: ReturnType<typeof truss>) => { t.loads[0]!.data.fy = 1; }],
    ['a moment', (t: ReturnType<typeof truss>) => { t.loads[0]!.data.my = 1; }],
    ['a load along a member', (t: ReturnType<typeof truss>) => { t.loads[0]!.type = 'distributed3d'; }],
    ['a support in the member\'s axes', (t: ReturnType<typeof truss>) => { t.supports[0]!.dofFrame = 'local'; }],
    ['a support that holds the rotation alone', (t: ReturnType<typeof truss>) => { t.supports[2]!.dofRestraints.ry = true; }],
    ['a support of another kind', (t: ReturnType<typeof truss>) => { t.supports[0]!.type = 'spring3d'; }],
  ] as const)('%s is refused', (_what, bend) => {
    const t = truss();
    bend(t);
    expect(planeTruss(t)).toBeNull();
  });
});
