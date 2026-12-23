import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { physicalGroups } from '../../../store/physical';
import { beamFromRect, footprintAt, placeColumnOnPlan } from '../draw-on-plan';
import { placeWallOnPlan, setWallOpenings } from '../wall-on-plan';
import { stripUnderWall } from '../../foundation/generate';
import { wallGridMesh } from '../build-on-grid';
import { wallsAtLevel } from '../plan-supports';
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

  it('counts the storeys it was left out of, where an opening does not fit', () => {
    const tall: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }, { id: 'N2', name: 'P2', z: 4.5 }];
    const l = beamFromRect({ x: 0, y: -0.1 }, { x: 6, y: 0.1 })!;
    const r = placeWallOnPlan({ a: l.a, b: l.b, thickness: 0.2, levels: tall, levelFrom: 'N0', levelTo: 'N2', materialId: 1, meshSize: 0.5, openings: [{ offset: 1, width: 1, sill: 0, height: 2.1 }] });
    expect(r.created).toBe(1);
    expect(r.skipped).toBe(1);
    expect(r.refused).toBe('opening');
  });

  it('meshed with an opening whose edge sums to a hair off a node already there, makes no sliver of cells', () => {
    modelStore.addNode(1.2, 0, 0);
    const m = wallGridMesh((s, z) => [s, 0, z], 4, 0, 3, [{ offset: 0.3, width: 0.9, sill: 0, height: 2.1 }], 0.5);
    const widths = m.cells.map((c) => { const xs = c.map((i) => m.points[i]![0]); return Math.max(...xs) - Math.min(...xs); });
    expect(Math.min(...widths)).toBeGreaterThan(1e-3);
  });

  it('stands on its level as thick as it was drawn', () => {
    wall({ x: 0, y: -0.125 }, { x: 6, y: 0.125 });
    expect(wallsAtLevel(3).map((w) => w.width)).toEqual([0.25]);
  });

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

describe('walls drawn by their figure on the plan', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  /** The nodes at a point of the plan, by height, that the shells of a wall use. */
  const cornerNodes = (name: string, x: number, y: number) => {
    const g = physicalGroups().find((w) => w.name === name)!;
    const ids = new Set((g.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)!.nodes));
    return [...ids].filter((n) => { const p = modelStore.nodes.get(n)!; return Math.hypot(p.x - x, p.y - y) < 1e-6; }).sort((a, b) => a - b);
  };

  it('a lift core\'s U drawn by its three rectangles: each wall\'s ends go onto the axis of the one it meets, and each corner is one line of nodes both walls share', () => {
    wall({ x: 0, y: 0 }, { x: 0.2, y: 2.5 }, { fixBase: false });
    wall({ x: 0, y: 0 }, { x: 2, y: 0.2 }, { fixBase: false });
    wall({ x: 1.8, y: 0 }, { x: 2, y: 2.5 }, { fixBase: false });
    const walls = physicalGroups().filter((g) => g.physical.kind === 'wall').sort((a, b) => a.name.localeCompare(b.name));
    expect(walls.map((g) => g.name)).toEqual(['M1', 'M2', 'M3']);
    for (const [one, other, x, y] of [['M1', 'M2', 0.1, 0.1], ['M2', 'M3', 1.9, 0.1]] as const) {
      const a = cornerNodes(one, x, y), b = cornerNodes(other, x, y);
      expect(a.length, `${one} reaches the corner on the axes`).toBeGreaterThanOrEqual(4);
      expect(b, `${one} and ${other} share the corner's nodes`).toEqual(a);
    }
    expect(cornerNodes('M1', 0.1, 0), 'no stub past the corner').toHaveLength(0);
  });

  it('a wall ending on another\'s face goes on to its axis, and the other is meshed again to meet it (a T)', () => {
    wall({ x: 0, y: 0 }, { x: 6, y: 0.2 }, { fixBase: false });
    wall({ x: 2.9, y: 0.2 }, { x: 3.1, y: 3 }, { fixBase: false });
    const t = cornerNodes('M2', 3, 0.1);
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(cornerNodes('M1', 3, 0.1), 'the through wall has the stem\'s line of nodes').toEqual(t);
  });
});

describe('a lift core drawn storey by storey', () => {
  const storeys: Level[] = [0, 3, 6, 9, 12, 15].map((z, k) => ({ id: `L${k}`, name: `L${k}`, z }));
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('each storey keeps the mesh of the first: the walls met again are not meshed finer every storey', () => {
    for (let k = 0; k + 1 < storeys.length; k++) {
      const on = { levels: storeys, levelFrom: `L${k}`, levelTo: `L${k + 1}`, thickness: 0.2, materialId: 1, meshSize: 1, fixBase: k === 0 };
      placeWallOnPlan({ ...on, a: { x: 7.23, y: 9.45 }, b: { x: 7.23, y: 14.25 } });
      placeWallOnPlan({ ...on, a: { x: 9.83, y: 9.45 }, b: { x: 9.83, y: 14.25 } });
      placeWallOnPlan({ ...on, a: { x: 7.23, y: 13.55 }, b: { x: 9.83, y: 13.55 } });
    }
    const walls = physicalGroups().filter((g) => g.physical.kind === 'wall');
    expect(walls).toHaveLength(15);
    const shells = (id: number) => (modelStore.model.groups.get(id)!.members.quads ?? []).length;
    const byStorey = [0, 1, 2, 3, 4].map((k) => walls.slice(3 * k, 3 * k + 3).map((g) => shells(g.id)));
    expect(byStorey.every((s) => JSON.stringify(s) === JSON.stringify(byStorey[0])), JSON.stringify(byStorey)).toBe(true);
    expect(modelStore.quads.size).toBeLessThan(300);
    expect(walls.every((g) => g.physical.meshSize === 1)).toBe(true);
  });
});

describe('a lift core drawn by its figure, solved', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('pushed along its open side at the top it solves as one U: one node at each corner, the base taking the whole push, the walls along the push stiff in their plane', () => {
    wall({ x: 0, y: 0 }, { x: 0.2, y: 2.5 });
    wall({ x: 0, y: 0 }, { x: 2, y: 0.2 });
    wall({ x: 1.8, y: 0 }, { x: 2, y: 2.5 });
    modelStore.updateMaterial(1, { e: 25000, nu: 0.2, rho: 0 });
    const top = [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - 3) < 1e-6);
    for (const n of top) modelStore.addNodalLoad3D(n.id, 0, 10 / top.length, 0, 0, 0, 0);
    const res = modelStore.solve3D(true, false, true);
    if (!res || typeof res === 'string') throw new Error(String(res));
    const uy = new Map(res.displacements.map((d) => [d.nodeId, d.uy]));
    const at = (x: number, y: number) => top.filter((n) => Math.hypot(n.x - x, n.y - y) < 1e-6).map((n) => uy.get(n.id)!);
    expect(at(0.1, 0.1)).toHaveLength(1);
    expect(at(0.1, 0.1)[0]!).toBeGreaterThan(0);
    const ry = res.reactions.reduce((s, r) => s + r.fy, 0);
    expect(ry, 'the base takes the whole push').toBeCloseTo(-10, 6);
    expect(Math.max(...[...uy.values()].map(Math.abs))).toBeLessThan(1e-3);
  });
});

describe('a door or window cut in a wall', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });
  const window1 = [{ offset: 2, width: 1, sill: 1, height: 1 }];
  const drawn = () => {
    wall({ x: 0, y: -0.125 }, { x: 6, y: 0.125 });
    return physicalGroups().find((g) => g.physical.kind === 'wall')!.id;
  };

  it('keeps the strip footing under it and the load on its corner', () => {
    const id = drawn();
    const strip = stripUnderWall(id, 0.4)!;
    const under = JSON.parse(JSON.stringify(modelStore.model.footings.get(strip)!)) as { nodeId: number; supportedNodeIds?: number[] };
    const top = [...modelStore.nodes.values()].find((n) => Math.abs(n.x) < 1e-6 && n.z === 3)!;
    modelStore.addNodalLoad3D(top.id, 0, 0, -10, 0, 0, 0);
    expect(setWallOpenings(id, window1)).toBe(id);
    const now = modelStore.model.footings.get(strip)!;
    expect([now.nodeId, ...now.supportedNodeIds!]).toEqual([under.nodeId, ...under.supportedNodeIds!]);
    expect(modelStore.loads.map((l) => (l.data as { nodeId: number }).nodeId)).toEqual([top.id]);
    expect(modelStore.nodes.get(top.id)).toMatchObject({ x: 0, z: 3 });
  });

  it('keeps its base pinned where the person pinned it', () => {
    const id = drawn();
    for (const s of [...modelStore.supports.values()]) modelStore.updateSupport(s.id, { type: 'pinned3d' as never });
    const before = modelStore.supports.size;
    setWallOpenings(id, window1);
    expect(modelStore.supports.size).toBe(before);
    expect(new Set([...modelStore.supports.values()].map((s) => s.type))).toEqual(new Set(['pinned3d']));
  });

  it('leaves no node of the old mesh loose', () => {
    const id = drawn();
    setWallOpenings(id, window1);
    const used = new Set([...modelStore.quads.values(), ...modelStore.plates.values()].flatMap((q) => [...q.nodes]));
    expect([...modelStore.nodes.keys()].filter((n) => !used.has(n))).toEqual([]);
  });
});
