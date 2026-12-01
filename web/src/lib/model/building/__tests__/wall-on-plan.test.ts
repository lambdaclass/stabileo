import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { physicalGroups } from '../../../store/physical';
import { beamFromRect, footprintAt, placeColumnOnPlan } from '../draw-on-plan';
import { placeWallOnPlan } from '../wall-on-plan';
import { slabFraming } from '../slab-on-plan';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
const column = (x: number, y: number) =>
  placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
const wall = (p: { x: number; y: number }, q: { x: number; y: number }, o: { fixBase?: boolean } = {}) => {
  const l = beamFromRect(p, q)!;
  return placeWallOnPlan({ a: l.a, b: l.b, thickness: l.width, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 1, fixBase: o.fixBase ?? true });
};

describe('a wall drawn on the plan', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('between two columns, reaches their lines, cuts them to share its mesh, holds its base and undoes in one step', () => {
    column(0, 0); column(6, 0);
    const supportsBefore = modelStore.supports.size;
    const r = wall({ x: 0.15, y: -0.1 }, { x: 5.85, y: 0.1 });
    expect(r.created).toBe(1);
    expect(r.shells).toBeGreaterThan(0);
    const g = physicalGroups().find((x) => x.physical.kind === 'wall')!;
    expect(g.physical).toMatchObject({ kind: 'wall', levelFrom: 'N0', levelTo: 'N1' });
    const nodes = new Set<number>();
    const m = modelStore.model.groups.get(g.id)!.members;
    for (const q of m.quads ?? []) for (const n of modelStore.quads.get(q)!.nodes) nodes.add(n);
    for (const q of m.plates ?? []) for (const n of modelStore.plates.get(q)!.nodes) nodes.add(n);
    const xs = [...nodes].map((n) => modelStore.nodes.get(n)!.x);
    expect([Math.min(...xs), Math.max(...xs)], 'from column line to column line').toEqual([0, 6]);
    const onColumn = [...modelStore.elements.values()].filter((e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return a.x === 0 && b.x === 0 && a.y === 0 && b.y === 0; });
    expect(onColumn.length, 'the column is cut where the mesh meets it').toBeGreaterThan(1);
    expect(modelStore.supports.size, 'its base is held').toBeGreaterThan(supportsBefore);
    historyStore.undo();
    expect(physicalGroups().some((x) => x.physical.kind === 'wall')).toBe(false);
  });

  it('carries a slab side along its top', () => {
    wall({ x: 0, y: -0.1 }, { x: 6, y: 0.1 }, { fixBase: false });
    expect(slabFraming([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], 3)[0]!.support).toBe('wall');
  });

  it('refuses a wall with no length or no storey', () => {
    expect(placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 0.05, y: 0 }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 1 }).refused).toBe('size');
    expect(placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.2, levels, levelFrom: 'N1', levelTo: 'N1', materialId: 1, meshSize: 1 }).refused).toBe('levels');
  });
});

describe('a wall drawn flush with the columns\' outer faces', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  const wallNodes = () => {
    const g = physicalGroups().find((x) => x.physical.kind === 'wall')!;
    const m = modelStore.model.groups.get(g.id)!.members, ids = new Set<number>();
    for (const q of [...(m.quads ?? []).map((i) => modelStore.quads.get(i)!), ...(m.plates ?? []).map((i) => modelStore.plates.get(i)!)]) for (const n of q.nodes) ids.add(n);
    return [...ids].map((n) => modelStore.nodes.get(n)!);
  };

  it('stays on its line at both ends, from column axis to column axis, tied to each column', () => {
    column(0, 0); column(0, 6);
    // A 0.15 m wall whose outer face is the columns' outer face, x = -0.15: its axis at x = -0.075.
    const r = wall({ x: -0.15, y: -0.15 }, { x: 0, y: 6.15 });
    expect(r.created).toBe(1);
    const ns = wallNodes();
    expect(ns.every((n) => Math.abs(n.x + 0.075) < 1e-6), 'every node on the drawn line, neither end pulled to the axis').toBe(true);
    const ys = ns.map((n) => n.y);
    expect([Math.min(...ys), Math.max(...ys)], 'from the foot of one column axis to the other').toEqual([0, 6]);
    const ties = modelStore.constraints.filter((c) => c.type === 'rigidLink');
    expect(ties.length, 'the two ends at the top tied to their columns; the held base needs none').toBe(2);
    for (const c of ties) {
      const m = modelStore.nodes.get((c as { masterNode: number }).masterNode)!, sl = modelStore.nodes.get((c as { slaveNode: number }).slaveNode)!;
      expect(Math.hypot(m.x - sl.x, m.y - sl.y)).toBeCloseTo(0.075, 6);
      expect(m.z).toBe(sl.z);
    }
  });

  it('on its axis, ends on the columns\' nodes as before, with no tie', () => {
    column(0, 0); column(0, 6);
    wall({ x: -0.075, y: -0.15 }, { x: 0.075, y: 6.15 });
    expect(wallNodes().every((n) => Math.abs(n.x) < 1e-6)).toBe(true);
    expect(modelStore.constraints).toHaveLength(0);
  });

  it('takes a door that reaches the floor and a window above it', () => {
    column(0, 0); column(6, 0);
    const l = beamFromRect({ x: 0.15, y: -0.1 }, { x: 5.85, y: 0.1 })!;
    const r = placeWallOnPlan({ a: l.a, b: l.b, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 0.5, openings: [{ offset: 1, width: 1, sill: 0, height: 2.1 }, { offset: 3.5, width: 1.5, sill: 1, height: 1.2 }] });
    expect(r.created).toBe(1);
    const g = physicalGroups().find((x) => x.physical.kind === 'wall')!;
    expect(g.physical.openings).toHaveLength(2);
    const centroids = [...(modelStore.model.groups.get(g.id)!.members.quads ?? [])].map((q) => {
      const ns = modelStore.quads.get(q)!.nodes.map((n) => modelStore.nodes.get(n)!);
      return { x: ns.reduce((s, n) => s + n.x, 0) / ns.length, z: ns.reduce((s, n) => s + (n.z ?? 0), 0) / ns.length };
    });
    expect(centroids.some((c) => c.x > 1 && c.x < 2 && c.z < 2.1), 'no shell in the door').toBe(false);
    expect(centroids.some((c) => c.x > 3.5 && c.x < 5 && c.z > 1 && c.z < 2.2), 'no shell in the window').toBe(false);
    expect(placeWallOnPlan({ a: l.a, b: l.b, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 0.5, openings: [{ offset: 5.5, width: 1, sill: 0, height: 2.1 }] }).refused, 'one past its end').toBe('opening');
  });
});
