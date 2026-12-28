import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore, uiStore, resultsStore } from '..';
import { historyStore, type ModelSnapshot } from '../history.svelte';
import { projectOnto, resetSwitchBackup } from '../switch-2d';
import { runGlobalSolve } from '../../engine/live-calc';
import { supportDofs3D } from '../../engine/support-dofs-3d';
import { asPlaneSupport, SPACE_SUPPORT_HOLDS, spaceSupportInPlane } from '../../geometry/plane-support';
import { assessProject } from '../../provenance/applicability';
import { outcomeFromToolCall } from '../../ai/capabilities/build-model';
import { placeGenerated } from '../../ai/generated-place';
import type { AnalysisResults } from '../../engine/types';
import type { Support, SupportType } from '../model.svelte';

const held = (tx: boolean, ty: boolean, tz: boolean, rx = false, ry = false, rz = false) => ({ dofFrame: 'global', dofRestraints: { tx, ty, tz, rx, ry, rz } });
const own = (restraints: ReturnType<typeof held>, more: Record<string, unknown> = {}) => ({ type: 'custom3d', ...restraints, ...more });

describe('what a space support holds in a drawing plane', () => {
  it.each([
    ['both translations and the rotation: a fixed end', own(held(true, true, true, true, true, true)), 'fixed', 'fixed', 'fixed'],
    ['the three translations: a pin', own(held(true, true, true)), 'pinned', 'pinned', 'pinned'],
    ['the vertical Z alone', own(held(false, false, true)), 'none', 'rollerX', 'rollerX'],
    ['X alone', own(held(true, false, false)), 'rollerY', 'rollerY', 'none'],
    ['Y alone', own(held(false, true, false)), 'rollerX', 'none', 'rollerY'],
    ['nothing', own(held(false, false, false)), 'none', 'none', 'none'],
    ['a brace across X–Z, with the turns it holds', own(held(false, true, false, true, false, true)), null, 'none', null],
    ['a fixed 3D support', { type: 'fixed3d' }, 'fixed', 'fixed', 'fixed'],
    ['a pinned 3D support', { type: 'pinned3d' }, 'pinned', 'pinned', 'pinned'],
    ['a roller that slides in X–Z: it holds Y', { type: 'rollerXZ' }, 'rollerX', 'none', 'rollerY'],
    ['a roller that slides in X–Y: it holds Z', { type: 'rollerXY' }, 'none', 'rollerX', 'rollerX'],
    ['a roller that slides in Y–Z: it holds X', { type: 'rollerYZ' }, 'rollerY', 'rollerY', 'none'],
  ] as const)('%s', (_what, support, inXY, inXZ, inYZ) => {
    expect(spaceSupportInPlane('xy', support)).toBe(inXY);
    expect(spaceSupportInPlane('xz', support)).toBe(inXZ);
    expect(spaceSupportInPlane('yz', support)).toBe(inYZ);
  });

  it.each([
    ['the rotation without both translations', own(held(false, false, true, false, true, false))],
    ['restraints in member axes', own({ ...held(true, true, true), dofFrame: 'local' })],
    ['a roller along a member', { type: 'rollerXY', dofLocalElementId: 4 }],
    ['its own restraints and a spring', own(held(true, true, true), { ky: 1000 })],
    ['its own restraints, none written', { type: 'custom3d' }],
  ] as const)('%s has no 2D support that says it', (_what, support) => {
    expect(spaceSupportInPlane('xz', support)).toBeNull();
  });

  it('a settlement goes with the support it is read as, as it does for a named one', () => {
    expect(spaceSupportInPlane('xz', own(held(true, true, true), { dz: -0.01 }))).toBe('pinned');
    expect(asPlaneSupport(own(held(true, true, true), { dz: -0.01 }), 'pinned')).toEqual({ type: 'pinned', dz: -0.01 });
  });

  it.each(['pinned', 'rollerX', 'fixed', 'spring', 'spring3d'])('a %s support is not read here', (type) => {
    expect(spaceSupportInPlane('xz', { type })).toBeUndefined();
  });

  it('reads the named ones as the solver does', () => {
    for (const [type, holds] of Object.entries(SPACE_SUPPORT_HOLDS)) {
      const d = supportDofs3D({ id: 1, nodeId: 1, type: type as SupportType } as Support);
      expect({ tx: d.rx, ty: d.ry, tz: d.rz, rx: d.rrx, ry: d.rry, rz: d.rrz }, type)
        .toEqual({ tx: false, ty: false, tz: false, rx: false, ry: false, rz: false, ...holds });
    }
  });
});

function start(mode: '2d' | '3d'): void {
  resetSwitchBackup();
  uiStore.analysisMode = mode;
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
}

/** A 6 m triangle 1 m high in X–Z with 10 kN down on its apex: 5 kN on each foot, 15 kN in the tie, 15.81 kN in each rafter. */
function triangle(feet: (a: number, b: number, apex: number) => void): number {
  start('2d');
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(6, 0, 0), c = modelStore.addNode(3, 0, 1);
  for (const [i, j] of [[a, b], [a, c], [c, b]] as const) modelStore.addElement(i, j, 'truss');
  feet(a, b, c);
  modelStore.addNodalLoad3D(c, 0, 0, -10, 0, 0, 0);
  uiStore.analysisPlane2D = 'xz';
  return c;
}

const brace = held(false, true, false, true, false, true);
const braced = (apex: Record<string, unknown> = brace) => (a: number, b: number, c: number) => {
  modelStore.addSupportEntry({ nodeId: a, type: 'custom3d', ...held(true, true, true, true) } as never);
  modelStore.addSupportEntry({ nodeId: b, type: 'custom3d', ...held(false, true, true, true) } as never);
  modelStore.addSupportEntry({ nodeId: c, type: 'custom3d', ...apex } as never);
};

beforeEach(() => { uiStore.analysisPlane2D = 'xy'; });

describe('a truss braced across its plane, solved in 2D', () => {
  it('stands on its two feet, and its bars carry 15 kN and 15.81 kN', () => {
    const apex = triangle(braced());
    const r = modelStore.solve(false, 'xz') as AnalysisResults;
    const up = new Map(r.reactions.map((x) => [x.nodeId, x.rz]));
    expect(up.get(apex) ?? 0, 'nothing holds the apex in the plane').toBeCloseTo(0, 9);
    expect([...up.values()].filter((v) => Math.abs(v) > 1e-9)).toEqual([expect.closeTo(5, 9), expect.closeTo(5, 9)]);
    const forces = r.elementForces.map((f) => Math.abs(f.nStart)).sort((x, y) => x - y);
    expect(forces[0]).toBeCloseTo(15, 6);
    expect(forces[2]).toBeCloseTo(5 * Math.sqrt(10), 6);
  });

  it.each([
    ['holds the rotation alone', held(false, true, false, true, true, true)],
    ['is given in member axes', { ...brace, dofFrame: 'local' }],
  ] as const)('is refused naming the node when a support %s', (_what, support) => {
    const apex = triangle(braced(support));
    const refused = `The support at node ${apex} is given by its own restraints, and no 2D support says what it holds in the XZ plane.`;
    expect(modelStore.solve(false, 'xz')).toContain(refused);
    expect(() => modelStore.buildSolverInput(false, 'xz')).toThrow(refused);
  });
});

describe('a 3D roller in a 2D project drawn in X–Z', () => {
  const on = (roller: SupportType) => triangle((a, b) => {
    modelStore.addSupport(a, 'pinned3d');
    modelStore.addSupport(b, roller);
  });

  it('one that holds the vertical direction carries its 5 kN', () => {
    on('rollerXY');
    const r = modelStore.solve(false, 'xz') as AnalysisResults;
    expect(r.reactions.map((x) => x.rz).filter((v) => Math.abs(v) > 1e-9)).toEqual([expect.closeTo(5, 9), expect.closeTo(5, 9)]);
  });

  it.each(['rollerXZ', 'rollerYZ'] as const)('%s holds nothing vertical: the truss is not solved on it', (roller) => {
    on(roller);
    const out = modelStore.solve(false, 'xz');
    expect(typeof out, 'a vertical reaction at the second foot was invented').toBe('string');
  });
});

async function spaceTruss(): Promise<{ bearings: number[]; largest: number }> {
  start('3d');
  const o = outcomeFromToolCall('create_roof_truss', { interpretation: 'a truss', span_m: 12 });
  if (o?.kind !== 'generated') throw new Error('no truss');
  placeGenerated(o.spec, '2026-01-01T00:00:00Z');
  uiStore.includeSelfWeight = false;
  const inSpace = await runGlobalSolve();
  expect(inSpace.ok).toBe(true);
  const space = resultsStore.results3D!;
  const bearings = space.reactions.filter((x) => Math.abs(x.fz) > 1e-6).map((x) => x.fz).sort();
  expect(bearings).toHaveLength(2);
  return { bearings, largest: Math.max(...space.elementForces.map((f) => Math.abs(f.nStart))) };
}

const sameAs = (space: { bearings: number[]; largest: number }, plane: AnalysisResults) => {
  expect(plane.reactions.filter((x) => Math.abs(x.rz) > 1e-6).map((x) => x.rz).sort()).toEqual(space.bearings.map((v) => expect.closeTo(v, 6)));
  expect(Math.max(...plane.elementForces.map((f) => Math.abs(f.nStart)))).toBeCloseTo(space.largest, 4);
};

describe('a roof truss drawn in space coordinates', () => {
  it('saved in a 2D project and opened again asks for its plane, and in XZ has the forces it has in space', async () => {
    const space = await spaceTruss();
    const { drawPlane2D: _, ...older } = structuredClone(modelStore.snapshot()) as ModelSnapshot & { drawPlane2D?: string };
    start('2d');
    modelStore.restore({ ...older, analysisMode: '2d' } as ModelSnapshot);
    uiStore.includeSelfWeight = false;
    expect(uiStore.analysisPlane2D).toBeUndefined();

    uiStore.drawPlane2D = 'xz';
    sameAs(space, modelStore.solve(false, 'xz') as AnalysisResults);
  });

  it('taken to 2D by projecting it onto X–Z keeps its two bearings and its forces', async () => {
    const space = await spaceTruss();
    const outcome = projectOnto('xz');
    expect(outcome.ok).toBe(true);
    expect([...modelStore.supports.values()].map((s) => s.type).sort()).toEqual(['pinned', 'rollerX']);
    uiStore.includeSelfWeight = false;
    sameAs(space, modelStore.solve(false, 'xy') as AnalysisResults);
  });

  it('is not taken to 2D when one of its supports has no 2D equivalent, and stays as it was', async () => {
    await spaceTruss();
    const [first] = [...modelStore.supports.values()];
    modelStore.updateSupport(first!.id, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: true, rz: false } });
    const before = modelStore.supports.size;
    const outcome = projectOnto('xz');
    expect(outcome).toEqual({ ok: false, written: true, error: expect.stringContaining(`The support at node ${first!.nodeId} is given by its own restraints`) });
    expect(uiStore.analysisMode).toBe('3d');
    expect(modelStore.supports.size).toBe(before);
  });
});

describe('two feet that come to one node when a 3D model is projected onto X–Z', () => {
  it.each([
    ['rollerXY', 'rollerYZ'],
    ['rollerYZ', 'rollerXY'],
  ] as const)('a %s and a %s hold it both ways, whichever was placed first', (first, second) => {
    start('3d');
    const front = modelStore.addNode(0, 0, 0), back = modelStore.addNode(0, 3, 0);
    const far = modelStore.addNode(6, 0, 0), top = modelStore.addNode(3, 3, 2);
    modelStore.addElement(front, far);
    modelStore.addElement(back, top);
    modelStore.addSupport(front, first);
    modelStore.addSupport(back, second);
    modelStore.addSupport(far, 'pinned3d');
    expect(projectOnto('xz').ok).toBe(true);
    expect([...modelStore.supports.values()].map((s) => s.type)).toEqual(['pinned', 'pinned']);
  });

  it('two that hold the same direction stay one roller', () => {
    start('3d');
    const front = modelStore.addNode(0, 0, 0), back = modelStore.addNode(0, 3, 0);
    const far = modelStore.addNode(6, 0, 0), top = modelStore.addNode(3, 3, 2);
    modelStore.addElement(front, far);
    modelStore.addElement(back, top);
    modelStore.addSupport(front, 'rollerXY');
    modelStore.addSupport(back, 'rollerXY');
    modelStore.addSupport(far, 'pinned3d');
    expect(projectOnto('xz').ok).toBe(true);
    expect([...modelStore.supports.values()].map((s) => s.type)).toEqual(['rollerX', 'pinned']);
  });
});

describe('who is told that a 3D support is read by what it holds', () => {
  const ID = 'space-support-read-by-restraints-in-plane';
  const project = (drawPlane2D: string | undefined, support: Record<string, unknown>) => ({
    analysisMode: '2d', ...(drawPlane2D ? { drawPlane2D } : {}),
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 1 }]],
    elements: [[1, { id: 1, type: 'truss', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, ...support }]],
    materials: [[1, { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }]],
    sections: [[1, { id: 1, name: 'L 50x50x5', a: 0.00048, iz: 0.00000011 }]],
    loads: [],
  }) as never;
  const told = (snapshot: never) => assessProject(snapshot, null, '2d').changes.map((change) => change.id);

  it.each([
    ['a brace across the plane', own(brace)],
    ['a roller that slides in X–Z', { type: 'rollerXZ' }],
    ['a roller that slides in Y–Z', { type: 'rollerYZ' }],
    ['a support no 2D one says', own({ ...held(true, true, true), dofFrame: 'local' })],
  ] as const)('a 2D project in XZ, or with no plane stored, that holds %s', (_what, support) => {
    expect(told(project('xz', support))).toContain(ID);
    expect(told(project(undefined, support))).toContain(ID);
  });

  it.each([
    ['a pinned 3D support', 'xz', { type: 'pinned3d' }],
    ['a fixed 3D support', 'yz', { type: 'fixed3d' }],
    ['a roller that holds the vertical direction', 'xz', { type: 'rollerXY' }],
    ['its own restraints holding the three translations', 'xz', own(held(true, true, true))],
    ['a 2D support', 'xz', { type: 'pinned' }],
    ['a brace across the plane, in XY', 'xy', own(brace)],
  ] as const)('not one that holds %s', (_what, plane, support) => {
    expect(told(project(plane, support))).not.toContain(ID);
  });
});
