import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { planDraw, TOP } from '../plan-draw.svelte';
import { familyOfMaterial } from '../../model/building/typology-defaults';

beforeEach(() => {
  planDraw.stop();
  modelStore.clear(); historyStore.clear();
  modelStore.setGrid({ axes: [], levels: [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }] });
  uiStore.nodeCreateZ = 0;
});

describe('drawing on the plan', () => {
  it('builds a steel column in steel, a concrete one in concrete', () => {
    const steel = [...modelStore.materials.values()].find((m) => familyOfMaterial(m) === 'steel')
      ?? modelStore.materials.get(modelStore.addMaterial({ name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 } as never))!;
    if (![...modelStore.materials.values()].some((m) => familyOfMaterial(m) === 'concrete')) modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 } as never);
    planDraw.start('column');
    planDraw.setMode('point');
    planDraw.column.typology = 'steel';
    planDraw.add({ x: 0, y: 0 });
    planDraw.column.typology = 'concrete';
    planDraw.add({ x: 5, y: 0 });
    const fam = [...modelStore.elements.values()].map((e) => familyOfMaterial(modelStore.materials.get(e.materialId)!));
    expect(fam).toEqual(['steel', 'concrete']);
    expect(steel).toBeDefined();
  });

  it('drops what was half drawn when the way of drawing changes', () => {
    planDraw.start('column');
    planDraw.setMode('corners');
    planDraw.add({ x: 0, y: 0 });
    expect(planDraw.points).toHaveLength(1);
    planDraw.setMode('point');
    expect(planDraw.points).toHaveLength(0);
    planDraw.add({ x: 2, y: 2 });
    const n = [...modelStore.nodes.values()].find((p) => (p.z ?? 0) === 0)!;
    expect([n.x, n.y]).toEqual([2, 2]);
  });

  it('squares a line with Shift, but not the two corners of a column', () => {
    planDraw.start('column');
    planDraw.setMode('corners');
    planDraw.ortho = true;
    planDraw.add({ x: 0, y: 0 });
    planDraw.add({ x: 0.4, y: 0.3 });
    expect(modelStore.elements.size).toBe(1);
    planDraw.start('beam');
    planDraw.setMode('axis');
    uiStore.nodeCreateZ = 3;
    planDraw.ortho = true;
    planDraw.add({ x: 0, y: 0 });
    planDraw.hover = { x: 4, y: 0.2 };
    expect(planDraw.hover).toEqual({ x: 4, y: 0 });
  });

  it('squares the point under a still pointer when Shift or F8 toggles, and frees it again', () => {
    planDraw.start('beam');
    planDraw.setMode('axis');
    uiStore.nodeCreateZ = 3;
    planDraw.add({ x: 0, y: 0 });
    planDraw.hover = { x: 4, y: 0.2 };
    expect(planDraw.hover).toEqual({ x: 4, y: 0.2 });
    planDraw.ortho = true;
    expect(planDraw.hover).toEqual({ x: 4, y: 0 });
    planDraw.ortho = false;
    expect(planDraw.hover).toEqual({ x: 4, y: 0.2 });
    planDraw.orthoLock = true;
    expect(planDraw.hover).toEqual({ x: 4, y: 0 });
    planDraw.orthoLock = false;
  });

  it('on a storey, draws its columns from its level up and its beams on its ceiling', () => {
    uiStore.nodeCreateZ = 0;
    planDraw.start('column');
    planDraw.setMode('point');
    planDraw.add({ x: 0, y: 0 });
    planDraw.add({ x: 5, y: 0 });
    planDraw.start('beam');
    expect(planDraw.z).toBe(3);
    expect(planDraw.beamLevel?.name).toBe('P1');
    planDraw.add({ x: 0, y: -0.1 });
    planDraw.add({ x: 5, y: 0.1 });
    const zs = (id: number) => { const e = modelStore.elements.get(id)!; return [modelStore.nodes.get(e.nodeI)!.z ?? 0, modelStore.nodes.get(e.nodeJ)!.z ?? 0]; };
    const all = [...modelStore.elements.keys()].map(zs);
    expect(all).toEqual([[0, 3], [0, 3], [3, 3]]);
  });

  it('draws a slab as a rectangle on the ceiling, and says which of its sides no beam carries', () => {
    uiStore.nodeCreateZ = 0;
    planDraw.start('slab');
    planDraw.setMode('rect');
    expect(planDraw.z).toBe(3);
    planDraw.add({ x: 0, y: 0 });
    planDraw.hover = { x: 4, y: 3 };
    expect(planDraw.slabEdges.map((e) => e.support)).toEqual(['free', 'free', 'free', 'free']);
    expect(planDraw.size).toBe('4.00 × 3.00 m');
    planDraw.add({ x: 4, y: 3 });
    const slab = [...modelStore.model.groups.values()].find((g) => (g.data as { kind?: string } | undefined)?.kind === 'slab');
    expect(slab?.data).toMatchObject({ levelTo: 'N1', edges: ['free', 'free', 'free', 'free'] });
    planDraw.setMode('panel');
  });

  it('turns each snap off on its own, and all of them at once', () => {
    planDraw.setSnap('beam', false);
    expect(planDraw.snap.beam).toBe(false);
    planDraw.setSnap('on', false);
    expect(planDraw.snap.on).toBe(false);
    planDraw.setSnap('on', true); planDraw.setSnap('beam', true);
  });

  it('on the top level, with no ceiling, draws its beams on it', () => {
    uiStore.nodeCreateZ = 3;
    planDraw.start('beam');
    expect(planDraw.z).toBe(3);
    expect(planDraw.beamLevel?.name).toBe('P1');
  });

  it('does not chain from a beam that was refused', () => {
    uiStore.nodeCreateZ = 3;
    planDraw.start('beam');
    planDraw.add({ x: 0, y: 0 });
    planDraw.add({ x: 0.01, y: 0 });
    expect(planDraw.points).toHaveLength(0);
  });

  it('stopping gives back the view it found', () => {
    uiStore.renderMode3D = 'wireframe';
    planDraw.start('beam');
    expect(uiStore.renderMode3D).toBe('sections');
    planDraw.stop();
    expect(uiStore.renderMode3D).toBe('wireframe');
  });

  it("hangs a flat beam's axis inside the slab and a dropped one's under it, from the level's nodes; the slab fills the panel the beams close, and a hole is cut in it", () => {
    uiStore.nodeCreateZ = 0;
    planDraw.start('column');
    planDraw.setMode('point');
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) planDraw.add({ x, y });
    planDraw.start('beam');
    planDraw.setMode('axis');
    planDraw.beam.typology = 'flat';
    planDraw.add({ x: 0, y: 0 }); planDraw.add({ x: 6, y: 0 });
    planDraw.beam.typology = 'dropped';
    for (const [a, b] of [[[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) { planDraw.add({ x: a[0], y: a[1] }); planDraw.add({ x: b[0], y: b[1] }); }
    const beamZ = (x: number, y: number) => {
      const e = [...modelStore.elements.values()].find((el) => { const i = modelStore.nodes.get(el.nodeI)!, j = modelStore.nodes.get(el.nodeJ)!; return (i.z ?? 0) > 2 && Math.abs((i.x + j.x) / 2 - x) < 1e-6 && Math.abs((i.y + j.y) / 2 - y) < 1e-6; });
      return (e as { offset?: { i: { z: number } } } | undefined)?.offset?.i.z;
    };
    expect(beamZ(3, 0)).toBeCloseTo(-0.15 / 2, 6);
    expect(beamZ(6, 2.5)).toBeCloseTo(-0.5 / 2, 6);
    planDraw.start('slab');
    planDraw.setMode('panel');
    planDraw.add({ x: 2, y: 2 });
    const slab = [...modelStore.model.groups.values()].find((g) => (g.data as { kind?: string } | undefined)?.kind === 'slab');
    expect(slab).toBeDefined();
    const ns = (slab!.members.nodes ?? []).map((id) => modelStore.nodes.get(id)!);
    expect(Math.max(...ns.map((n) => n.x)) - Math.min(...ns.map((n) => n.x))).toBeCloseTo(6, 6);
    const before = (slab!.members.nodes ?? []).length;
    planDraw.setMode('hole');
    for (const [x, y] of [[2, 2], [3, 2], [3, 3], [2, 3]] as const) planDraw.add({ x, y });
    planDraw.finish();
    const after = modelStore.model.groups.get(slab!.id)!;
    expect((after.members.nodes ?? []).length).toBe(before + 4);
    planDraw.setMode('panel');
  });

  it('builds a stair along the walking line drawn, from the storey\'s floor to its ceiling, in one undo step', () => {
    uiStore.nodeCreateZ = 0;
    planDraw.start('stair');
    planDraw.add({ x: 0, y: 0 });
    planDraw.add({ x: 4.5, y: 0 });
    expect(planDraw.circulation?.layout.risers).toBe(17);
    planDraw.finish();
    const g = [...modelStore.model.groups.values()].find((x) => (x.data as { kind?: string } | undefined)?.kind === 'stair');
    expect(g).toBeDefined();
    const zs = (g!.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)!.nodes.map((n) => modelStore.nodes.get(n)!.z ?? 0));
    expect(Math.min(...zs)).toBeCloseTo(0, 6);
    expect(Math.max(...zs)).toBeCloseTo(3, 6);
    historyStore.undo();
    expect(modelStore.quads.size).toBe(0);
  });

  it('takes a column to the top level when asked, whatever the top is', () => {
    modelStore.setGrid({ axes: [], levels: [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }, { id: 'N2', name: 'P2', z: 6 }] });
    planDraw.start('column');
    planDraw.setMode('point');
    planDraw.column.levelTo = TOP;
    planDraw.add({ x: 0, y: 0 });
    planDraw.column.levelTo = '';
    const col = [...modelStore.model.groups.values()].find((g) => (g.data as { kind?: string } | undefined)?.kind === 'column');
    expect((col?.data as { levelTo?: string }).levelTo).toBe('N2');
  });

  it('a joist slab placed by panel asks for the beam it rests on, and runs its joists across it', () => {
    uiStore.nodeCreateZ = 0;
    planDraw.start('column');
    planDraw.setMode('point');
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) planDraw.add({ x, y });
    planDraw.start('beam');
    planDraw.setMode('axis');
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) { planDraw.add({ x: a[0], y: a[1] }); planDraw.add({ x: b[0], y: b[1] }); }
    planDraw.start('slab');
    planDraw.setMode('panel');
    planDraw.slab.typology = 'joist';
    planDraw.add({ x: 2, y: 2 });
    expect(planDraw.picking?.action).toBe('joistDirection');
    planDraw.add({ x: 3, y: 0.05 });
    const slab = [...modelStore.model.groups.values()].find((g) => (g.data as { kind?: string } | undefined)?.kind === 'slab')!;
    expect((slab.data as { ribs?: { direction: string } }).ribs?.direction).toBe('y');
    planDraw.slab.typology = 'solid';
  });

  it('models what the user chose, whatever the shape: a long column as a bar, a square wall as a wall', () => {
    if (![...modelStore.materials.values()].some((m) => familyOfMaterial(m) === 'concrete')) modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 } as never);
    planDraw.start('column');
    planDraw.setMode('corners');
    planDraw.setTypology('concrete');
    planDraw.column.as = 'column';
    planDraw.add({ x: 0, y: 0 }); planDraw.add({ x: 2.4, y: 0.2 });
    planDraw.column.as = 'wall';
    planDraw.add({ x: 5, y: 0 }); planDraw.add({ x: 5.4, y: 0.4 });
    planDraw.column.as = 'auto';
    const kinds = [...modelStore.model.groups.values()].map((g) => (g.data as { kind?: string } | undefined)?.kind);
    expect(kinds).toEqual(['column', 'wall']);
  });

  it('on the lowest storey, a column starts at the foundation when there is one, its base fixed there', () => {
    modelStore.setGrid({ axes: [], levels: [{ id: 'F', name: 'Fdn', z: -1.5, foundation: true }, { id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }] });
    uiStore.nodeCreateZ = 0;
    planDraw.start('column');
    planDraw.setMode('point');
    planDraw.column.b = 0.3; planDraw.column.h = 0.3;
    planDraw.add({ x: 0, y: 0 });
    const col = [...modelStore.model.groups.values()].find((g) => (g.data as { kind?: string } | undefined)?.kind === 'column')!;
    expect(col, planDraw.last).toBeDefined();
    expect((col.data as { levelTo?: string }).levelTo, 'up to the ceiling of the storey drawn on').toBe('N1');
    expect((col.data as { levelFrom?: string }).levelFrom).toBe('F');
    const base = [...modelStore.supports.values()].map((sp) => modelStore.nodes.get(sp.nodeId)!.z);
    expect(base).toEqual([-1.5]);
  });

  it('a waffle slab placed by a click undoes in one step, its ribs\' weight and drop panels with it', () => {
    uiStore.nodeCreateZ = 0;
    planDraw.start('column');
    planDraw.setMode('point');
    planDraw.column.b = 0.3; planDraw.column.h = 0.3;
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) planDraw.add({ x, y });
    planDraw.start('beam');
    planDraw.setMode('axis');
    planDraw.beam.typology = 'dropped';
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) { planDraw.add({ x: a[0], y: a[1] }); planDraw.add({ x: b[0], y: b[1] }); }
    const groups = () => [...modelStore.model.groups.values()].length;
    const before = groups();
    planDraw.start('slab');
    planDraw.setMode('panel');
    planDraw.slab.typology = 'waffle';
    planDraw.add({ x: 2, y: 2 });
    expect(groups()).toBeGreaterThan(before + 2);
    historyStore.undo();
    expect(groups(), 'the slab, its loads and its zones gone in one undo').toBe(before);
    planDraw.slab.typology = 'solid';
  });
});

describe('the drawing follows the step opened', () => {
  it('becomes the next step\'s own, keeps a kind the step also draws, and stops where the step draws nothing', async () => {
    const { STEP_DRAWS } = await import('../building-ui.svelte');
    planDraw.start('column');
    planDraw.followStep(STEP_DRAWS.slabs);
    expect(planDraw.kind).toBe('slab');
    planDraw.start('load');
    planDraw.followStep(STEP_DRAWS.slabs);
    expect(planDraw.kind, 'the slabs step draws loads too').toBe('load');
    planDraw.followStep(STEP_DRAWS.storeys);
    expect(planDraw.active).toBe(false);
  });

  it('carries a paused drawing to the new step, for its resume button', async () => {
    const { STEP_DRAWS } = await import('../building-ui.svelte');
    planDraw.start('beam');
    planDraw.pause();
    planDraw.followStep(STEP_DRAWS.stairs);
    expect(planDraw.active).toBe(false);
    expect(planDraw.paused).toBe('stair');
    planDraw.followStep(STEP_DRAWS.site);
    expect(planDraw.paused).toBeNull();
  });
});
