/**
 * Slabs placed however they rest, read as they rest: a panel open on its sides between columns, a
 * balcony held on one side, a flat plate on columns, a slab continuous with the next, one-way joists
 * with nothing at their ends; placed again over a moved corner or after a beam is drawn under a free
 * side; holes by rectangle. And edge beams of any typology and walls drawn flush with the columns'
 * outer faces, which stay there and still frame into them.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import '../../../store/index';
import { planDraw } from '../../../store/plan-draw.svelte';
import { physicalGroups } from '../../../store/physical';
import { plateEntry } from '../../../store/physical-plates';
import { beamFromRect, footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { placeWallOnPlan, setWallOpenings, wallStorey } from '../wall-on-plan';
import { slabOutlines } from '../slab-outlines';
import { slabSupport } from '../slab-support';
import { removeSlabHoles, replaceSlab, restSideOn } from '../edit-physical';
import { slabSides } from '../slab-on-plan';
import { buildingIssues } from '../review';
import { seatSlabSystem, DEFAULT_RIBS } from '../slab-systems';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
const P1 = levels[1]!;
beforeEach(() => {
  planDraw.stop(); planDraw.forgetPause();
  modelStore.clear(); historyStore.clear(); uiStore.clearSelection();
  modelStore.setGrid({ axes: [], levels });
  uiStore.nodeCreateZ = 0;
});

const column = (x: number, y: number, b = 0.4) => placeColumnOnPlan({ footprint: footprintAt({ x, y }, b, b, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
const beam = (a: [number, number], b: [number, number], typology?: string) => placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: P1, materialId: 1, ...(typology ? { typology } : {}) });
const wall = (p: [number, number], q: [number, number]) => { const l = beamFromRect({ x: p[0], y: p[1] }, { x: q[0], y: q[1] })!; return placeWallOnPlan({ a: l.a, b: l.b, thickness: l.width, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 1, fixBase: true }); };
const slabs = () => slabOutlines();
const rest = (name: string) => { const o = slabs().find((s) => s.name === name)!; return slabSupport(o, modelStore.model.groups.get(o.id)?.data); };
const panelClick = (x: number, y: number) => { planDraw.start('slab'); planDraw.setMode('panel'); planDraw.add({ x, y }); };

describe('a slab by a click in a panel open on its sides', () => {
  it('closes between aligned columns where no beam runs, and rests on its two walls with two free sides', () => {
    // As the capture: walls C3–C9 and C9–C11, nothing between C3 and C7 nor C7 and C11.
    column(0, 6); column(5, 6); column(0, 0); column(5, 0);
    wall([-0.1, 0], [0.1, 6]);
    wall([0, -0.1], [5, 0.1]);
    panelClick(2.5, 3);
    expect(slabs(), 'placed though no beam closes the panel').toHaveLength(1);
    const xs = slabs()[0]!.pts.map((p) => p.x), ys = slabs()[0]!.pts.map((p) => p.y);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([0, 5, 0, 6]);
    const r = rest(slabs()[0]!.name);
    expect(r.sides.map((e) => e.support).sort()).toEqual(['free', 'free', 'wall', 'wall']);
    expect(r.rest).toBe('freeEdges');
    expect(planDraw.last, 'the bar says how it rests').toContain('2');
  });

  it('still takes the closed panel first, and says there is none where no column, beam or wall bounds it', () => {
    column(0, 0); column(6, 0); column(6, 5); column(0, 5);
    beam([0, 0], [6, 0]); beam([6, 0], [6, 5]); beam([6, 5], [0, 5]); beam([0, 5], [0, 0]);
    panelClick(3, 2.5);
    expect(rest('L1').rest).toBe('framed');
    panelClick(20, 20);
    expect(slabs()).toHaveLength(1);
  });

  it('closes along the free side of a slab already there, and rests on it as one continuous slab', () => {
    column(0, 0); column(5, 0); column(5, 4); column(0, 4);
    beam([0, 0], [5, 0]); beam([5, 0], [5, 4]); beam([0, 4], [0, 0]);
    // A balcony past the open side, by rectangle; then the panel between them by a click.
    placeSlabOnPlan({ corners: [{ x: 0, y: 4 }, { x: 5, y: 4 }, { x: 5, y: 5.5 }, { x: 0, y: 5.5 }], level: P1, thickness: 0.15, materialId: 1 });
    expect(rest('L1').rest, 'the balcony, on nothing but two columns at its edge').not.toBe('framed');
    panelClick(2.5, 2);
    const inner = slabs().find((s) => s.name !== 'L1')!;
    const r = rest(inner.name);
    expect(r.sides.filter((e) => e.support === 'slab'), 'the side it shares with the balcony').toHaveLength(1);
    expect(r.sides.filter((e) => e.support === 'beam')).toHaveLength(3);
    expect(rest('L1').sides.some((e) => e.support === 'slab'), 'and the balcony is held by it now').toBe(true);
  });
});

describe('how a slab rests', () => {
  it('a balcony held along one beam is a cantilever, said in the review', () => {
    column(0, 0); column(5, 0);
    beam([0, 0], [5, 0]);
    placeSlabOnPlan({ corners: [{ x: 0, y: -1.5 }, { x: 5, y: -1.5 }, { x: 5, y: 0 }, { x: 0, y: 0 }], level: P1, thickness: 0.15, materialId: 1 });
    expect(rest('L1').rest).toBe('cantilever');
    expect(buildingIssues().find((i) => i.kind === 'slabCantilever')).toMatchObject({ name: 'L1', severity: 'warn' });
  });

  it('a slab over four columns and no beam is a flat plate on columns; one over nothing is an error', () => {
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) column(x, y);
    placeSlabOnPlan({ corners: [{ x: -0.5, y: -0.5 }, { x: 6.5, y: -0.5 }, { x: 6.5, y: 5.5 }, { x: -0.5, y: 5.5 }], level: P1, thickness: 0.2, materialId: 1 });
    expect(rest('L1')).toMatchObject({ rest: 'onColumns', columns: 4 });
    placeSlabOnPlan({ corners: [{ x: 20, y: 0 }, { x: 24, y: 0 }, { x: 24, y: 3 }, { x: 20, y: 3 }], level: P1, thickness: 0.15, materialId: 1 });
    expect(rest('L2').rest).toBe('onNothing');
    const issues = buildingIssues();
    expect(issues.find((i) => i.name === 'L2')).toMatchObject({ kind: 'slabOnNothing', severity: 'error' });
    expect(issues.find((i) => i.name === 'L1')).toMatchObject({ kind: 'slabOnColumns', severity: 'info' });
  });

  it('a joist slab whose joists run along its only beams has them loose at both ends; across them, it is framed', () => {
    column(0, 0); column(6, 0); column(6, 4); column(0, 4);
    beam([0, 0], [6, 0]); beam([0, 4], [6, 4]);
    const r = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 0, y: 4 }], level: P1, thickness: 0.25, materialId: 1, typology: 'joist' });
    seatSlabSystem(r.groupId!, 'joist', DEFAULT_RIBS, 'x');
    expect(rest('L1').rest, 'joists along X reach the free sides at x = 0 and 6').toBe('joistsLoose');
    expect(buildingIssues().find((i) => i.kind === 'slabJoistsLoose')).toMatchObject({ severity: 'error' });
    seatSlabSystem(r.groupId!, 'joist', DEFAULT_RIBS, 'y');
    expect(rest('L1').rest).toBe('framed');
  });
});

describe('joists at an angle', () => {
  it('rest where they run onto a beam, whatever their angle; along the beams they are loose', () => {
    column(0, 0); column(6, 0); column(6, 4); column(0, 4);
    beam([0, 0], [6, 0]); beam([0, 4], [6, 4]);
    const r = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 0, y: 4 }], level: P1, thickness: 0.25, materialId: 1, typology: 'joist' });
    seatSlabSystem(r.groupId!, 'joist', DEFAULT_RIBS, 70);
    expect(rest('L1').rest, 'at 70° they reach the beams along X').toBe('framed');
    seatSlabSystem(r.groupId!, 'joist', DEFAULT_RIBS, 20);
    expect(rest('L1').rest, 'at 20° they reach the free sides').toBe('joistsLoose');
  });
});

describe('a slab placed again', () => {
  it('over a corner moved, and fitted to a beam drawn later under its free side', () => {
    column(0, 0); column(6, 0); column(6, 5); column(0, 5);
    beam([0, 0], [6, 0]); beam([6, 0], [6, 5]); beam([0, 5], [0, 0]);
    placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4.9 }, { x: 0, y: 4.9 }], level: P1, thickness: 0.18, materialId: 1 });
    expect(rest('L1').sides.filter((e) => e.support === 'free')).toHaveLength(1);
    beam([6, 5], [0, 5]);
    const id = slabs()[0]!.id;
    const next = replaceSlab(id, slabs()[0]!.pts);
    expect(next).not.toBeNull();
    const o = slabs()[0]!;
    expect(o.name, 'its name kept').toBe('L1');
    expect(o.thickness).toBeCloseTo(0.18, 6);
    expect(Math.max(...o.pts.map((p) => p.y)), 'its side moved onto the beam drawn since').toBeCloseTo(5, 6);
    expect(rest('L1').rest).toBe('framed');
    const moved = replaceSlab(o.id, o.pts.map((p) => (p.x > 5 && p.y > 4 ? { x: 4, y: 5 } : p)));
    expect(moved).not.toBeNull();
    expect(Math.max(...slabs()[0]!.pts.map((p) => p.x))).toBeCloseTo(6, 6);
    expect(slabs()[0]!.pts.some((p) => Math.abs(p.x - 4) < 1e-6 && Math.abs(p.y - 5) < 1e-6), 'the corner went where it was taken').toBe(true);
  });

  it('keeps the holes that still fit, and closes them on request', () => {
    column(0, 0); column(6, 0); column(6, 5); column(0, 5);
    beam([0, 0], [6, 0]); beam([6, 0], [6, 5]); beam([6, 5], [0, 5]); beam([0, 5], [0, 0]);
    panelClick(3, 2.5);
    planDraw.setMode('holeRect');
    planDraw.add({ x: 2, y: 2 }); planDraw.add({ x: 3, y: 3 });
    const id = slabs()[0]!.id;
    expect(plateEntry(id)!.surface.loops, 'a rectangle cut as a hole').toEqual([4, 4]);
    const nodes = modelStore.nodes.size;
    const next = replaceSlab(id, slabs()[0]!.pts)!;
    expect(plateEntry(next)!.surface.loops).toEqual([4, 4]);
    expect(removeSlabHoles(next)).toBe(true);
    expect(plateEntry(next)!.surface.loops).toEqual([4]);
    expect(modelStore.nodes.size, 'the hole\'s corners go with it').toBe(nodes - 4);
  });
});

describe('edge beams and walls flush with the columns\' outer faces', () => {
  for (const typology of ['dropped', 'inverted', 'flat']) {
    it(`a ${typology} beam drawn to the outer faces stays there and frames into the columns' nodes`, () => {
      const c1 = column(0, 0), c2 = column(6, 0);
      // 0.4 m columns, a 0.2 m beam flush with their outer face at y = -0.2: its axis at y = -0.1.
      const b = placeBeamOnPlan({ a: { x: 0, y: -0.1 }, b: { x: 6, y: -0.1 }, width: 0.2, height: 0.5, level: P1, materialId: 1, typology });
      expect(b.created).toBe(1);
      const bars = b.bars.map((id) => modelStore.elements.get(id)!);
      const tops = [c1, c2].map((c) => modelStore.elements.get(c.bars[0]!)!).map((e) => [e.nodeI, e.nodeJ].find((n) => (modelStore.nodes.get(n)!.z ?? 0) > 2)!);
      expect(new Set(bars.flatMap((e) => [e.nodeI, e.nodeJ])), 'its ends on the columns\' nodes').toEqual(new Set(tops));
      for (const e of bars) expect((e as { offset?: { i: { y: number }; j: { y: number } } }).offset).toMatchObject({ i: { y: -0.1 }, j: { y: -0.1 } });
    });
  }

  it('a wall flush with the outer faces takes a door on one storey, keeping its name, its held base and its ties', () => {
    column(0, 0); column(6, 0);
    wall([0, -0.2], [6, -0.05]);
    const g = physicalGroups().find((x) => x.physical.kind === 'wall')!;
    const w = wallStorey(g.id)!;
    expect(w.a.y).toBeCloseTo(-0.125, 6);
    const ties = modelStore.constraints.length;
    expect(ties).toBeGreaterThan(0);
    const id = setWallOpenings(g.id, [{ offset: 1, width: 0.9, sill: 0, height: 2.1 }]);
    expect(typeof id).toBe('number');
    const now = physicalGroups().find((x) => x.physical.kind === 'wall')!;
    expect(now.name).toBe(g.name);
    expect(now.physical.openings).toEqual([{ offset: 1, width: 0.9, sill: 0, height: 2.1 }]);
    expect(modelStore.constraints.length, 'tied to the columns again').toBe(ties);
    const base = [...modelStore.supports.values()].map((s) => modelStore.nodes.get(s.nodeId)!).filter((n) => Math.abs(n.y + 0.125) < 1e-6);
    expect(base.length, 'its base held').toBeGreaterThan(0);
    expect(base.some((n) => n.x > 1 + 1e-6 && n.x < 1.9 - 1e-6), 'and none under the door').toBe(false);
    expect(setWallOpenings(now.id, [{ offset: 5.5, width: 0.9, sill: 0, height: 2.1 }]), 'past its end').toBe('fit');
    historyStore.undo();
    expect(physicalGroups().find((x) => x.physical.kind === 'wall')!.physical.openings, 'one undo step').toBeUndefined();
  });

  it('a door drawn on the plan by two points along the wall', () => {
    column(0, 0); column(6, 0);
    wall([0.2, -0.1], [5.8, 0.1]);
    planDraw.start('column');
    planDraw.setMode('opening');
    planDraw.add({ x: 2, y: 0.05 }); planDraw.add({ x: 3, y: -0.02 });
    const g = physicalGroups().find((x) => x.physical.kind === 'wall')!;
    expect(g.physical.openings).toHaveLength(1);
    expect(g.physical.openings![0]).toMatchObject({ sill: 0, height: 2.1 });
    expect(g.physical.openings![0]!.offset).toBeCloseTo(2, 6);
    expect(g.physical.openings![0]!.width).toBeCloseTo(1, 6);
  });
});

describe('a slab drawn by polygon over two walls in an L', () => {
  const wallAxis = (a: [number, number], b: [number, number]) => placeWallOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 0.5, fixBase: true });

  it('rests on both walls though its corner is drawn at the L\'s outer corner, past each wall\'s line, and goes onto their axes', () => {
    wallAxis([0, 0], [0, 5]); wallAxis([0, 0], [6, 0]);
    placeSlabOnPlan({ corners: [{ x: -0.1, y: -0.1 }, { x: 6, y: -0.1 }, { x: 6, y: 5 }, { x: -0.1, y: 5 }], level: P1, thickness: 0.15, materialId: 1 });
    const r = rest('L1');
    expect(r.sides.filter((e) => e.support === 'wall'), 'both arms of the L').toHaveLength(2);
    expect(slabs()[0]!.pts.some((p) => Math.abs(p.x) < 1e-6 && Math.abs(p.y) < 1e-6), 'its corner on the walls\' axes, where their meshes meet it').toBe(true);
  });

  it('says which stretch of a side a shorter wall carries, and a side drawn off a wall is rested on it by its grip', () => {
    wallAxis([0, 0], [0, 3]);
    placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 5 }, { x: 0, y: 5 }], level: P1, thickness: 0.15, materialId: 1 });
    const left = slabSides(slabs()[0]!).find((e) => Math.abs(e.a.x) < 1e-6 && Math.abs(e.b.x) < 1e-6)!;
    expect(left.support).toBe('free');
    expect(left.held, 'the wall carries three fifths of it').toHaveLength(1);
    expect(left.held![0]![1] - left.held![0]![0]).toBeCloseTo(0.6, 3);

    modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels });
    wallAxis([0, 0], [0, 5]); wallAxis([0, 0], [6, 0]);
    placeSlabOnPlan({ corners: [{ x: 0.6, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0.6, y: 5 }], level: P1, thickness: 0.15, materialId: 1 });
    expect(rest('L1').sides.filter((e) => e.support === 'wall'), 'drawn 0.6 m off the left wall').toHaveLength(1);
    const o = slabs()[0]!;
    const off = o.pts.filter((p) => Math.abs(p.x - 0.6) < 1e-6);
    expect(restSideOn(o.id, off.find((p) => p.y > 4)!, off.find((p) => p.y < 1)!)).not.toBeNull();
    expect(rest('L1').sides.filter((e) => e.support === 'wall'), 'its grip rests it on the wall').toHaveLength(2);
    expect(Math.min(...slabs()[0]!.pts.map((p) => p.x))).toBeCloseTo(0, 6);
    expect(restSideOn(slabs()[0]!.id, { x: 6, y: 0 }, { x: 6, y: 5 }), 'nothing runs near its right side').toBeNull();
  });
});
