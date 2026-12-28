/**
 * Cutting members where they meet something, and merging collinear ones back.
 *
 * The invariant that matters: merging a member that was cut, loads and all, must give back a
 * member the solver answers for exactly as it did before the cut. The rest pins that the cuts
 * connect what they claim to connect, and that a merge refuses what it cannot represent.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { validateAndSolve3D } from '../../../engine/solver-service';
import * as wasmSolver from '../../../engine/wasm-solver';
import { splitAtNodes, intersectMembers } from '../cut-members';
import { mergeCollinear } from '../merge-collinear';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
beforeEach(() => { modelStore.clear(); historyStore.clear(); });

function solve() {
  const md = {
    nodes: modelStore.nodes, elements: modelStore.elements, supports: modelStore.supports,
    loads: modelStore.loads, materials: modelStore.materials, sections: modelStore.sections,
    quads: modelStore.quads, plates: modelStore.plates, constraints: modelStore.constraints, connectors: modelStore.connectors,
  };
  const r = validateAndSolve3D(md as never, false, false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return r;
}

/** A 6 m beam on two pins, steel, with a strong-axis section. */
function beam(): { a: number; b: number; e: number } {
  modelStore.restore({
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 6, y: 0, z: 0 }]],
    materials: [[1, { id: 1, name: 'S', e: 200000, nu: 0.3, rho: 78.5 }]],
    sections: [[1, { id: 1, name: 'IPE', a: 0.00539, iz: 1.94e-5, iy: 1.42e-6, j: 1.2e-7, shape: 'I' }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [
      [1, { id: 1, nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } }],
      [2, { id: 2, nodeId: 2, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } }],
    ],
    loads: [], loadCases: [{ id: 1, type: 'D', name: 'D' }], combinations: [],
    nextId: { node: 10, material: 10, section: 10, element: 10, support: 10, load: 1 },
  } as never);
  historyStore.clear();
  return { a: 1, b: 2, e: 1 };
}

describe('split at nodes', () => {
  it('connects a node drawn on a member, which then carries load like midspan', () => {
    const { e } = beam();
    const mid = modelStore.addNode(3, 0, 0);
    const r = splitAtNodes([e]);
    expect(r.cut).toEqual([{ elementId: e, segments: expect.any(Array) }]);
    expect(r.cut[0]!.segments.length).toBe(2);
    expect(r.nodes).toEqual([]); // the existing node was used, not a new one
    modelStore.addNodalLoad3D(mid, 0, 0, -10, 0, 0, 0, 1);
    const w = solve().displacements.find((d) => d.nodeId === mid)!.uz;
    // PL³/48EI, E in kN/m², I about the axis gravity bends.
    const EI = 200000 * 1000 * 1.42e-6;
    const expected = -10 * 6 ** 3 / (48 * EI);
    expect(Math.abs(w / expected - 1)).toBeLessThan(0.02);
  });

  it('leaves alone a node near a member but off it', () => {
    const { e } = beam();
    modelStore.addNode(3, 0.01, 0);
    expect(splitAtNodes([e]).cut).toEqual([]);
  });
});

describe('intersect', () => {
  it('two crossing diagonals share one new node at the crossing', () => {
    const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(4, 0, 3), modelStore.addNode(4, 0, 0), modelStore.addNode(0, 0, 3)];
    const d1 = modelStore.addElement(n[0]!, n[1]!, 'truss'), d2 = modelStore.addElement(n[2]!, n[3]!, 'truss');
    historyStore.clear();
    const r = intersectMembers([d1, d2]);
    expect(r.cut.length).toBe(2);
    expect(r.nodes.length).toBe(1);
    const x = modelStore.nodes.get(r.nodes[0]!)!;
    expect([x.x, x.y, x.z]).toEqual([expect.closeTo(2, 9), expect.closeTo(0, 9), expect.closeTo(1.5, 9)]);
    for (const c of r.cut) {
      const ends = c.segments.flatMap((id) => { const e = modelStore.elements.get(id)!; return [e.nodeI, e.nodeJ]; });
      expect(ends).toContain(r.nodes[0]);
    }
    expect(historyStore.undoCount).toBe(1);
  });

  it('members that only touch end to end, or pass apart, are not cut', () => {
    const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(2, 0, 0), modelStore.addNode(4, 0, 0), modelStore.addNode(0, 1, 1), modelStore.addNode(4, 1, 1.2)];
    const a = modelStore.addElement(n[0]!, n[1]!, 'frame'), b = modelStore.addElement(n[1]!, n[2]!, 'frame');
    const c = modelStore.addElement(n[3]!, n[4]!, 'frame');
    expect(intersectMembers([a, b, c]).cut).toEqual([]);
  });
});

describe('merge collinear', () => {
  it('a member cut in three and merged back solves exactly as before, loads re-measured', () => {
    const { e } = beam();
    modelStore.addDistributedLoad3D(e, 0, 0, -4, -9, 1, 5, 1);
    modelStore.addPointLoadOnElement3D(e, 4.2, 1, -7, 1);
    const before = solve();
    modelStore.subdivideElement(e, 3);
    const segments = [...modelStore.elements.keys()];
    expect(segments.length).toBe(3);
    const r = mergeCollinear(segments);
    expect(r.merged).toEqual([{ elementId: e, absorbed: 2 }]);
    expect(r.removedNodes).toBe(2);
    expect(modelStore.elements.size).toBe(1);
    expect(modelStore.nodes.size).toBe(2);
    const after = solve();
    // Relative 1e-6, not machine precision: the merged member carries the load as three
    // contiguous trapezoids equal to the original one, and the engine integrates each piece on
    // its own. That differs from integrating the single trapezoid at the 1e-7 level.
    const rel = (x: number, y: number, scale: number) => Math.abs(x - y) / Math.max(scale, 1e-12);
    const uMax = Math.max(...before.displacements.flatMap((d) => [Math.abs(d.ux), Math.abs(d.uy), Math.abs(d.uz)]));
    const tMax = Math.max(...before.displacements.flatMap((d) => [Math.abs(d.rx), Math.abs(d.ry), Math.abs(d.rz)]));
    for (const d of before.displacements) {
      const d2 = after.displacements.find((x) => x.nodeId === d.nodeId)!;
      for (const k of ['ux', 'uy', 'uz'] as const) expect(rel(d2[k], d[k], uMax), k).toBeLessThan(1e-6);
      for (const k of ['rx', 'ry', 'rz'] as const) expect(rel(d2[k], d[k], tMax), k).toBeLessThan(1e-6);
    }
    const fMax = Math.max(...before.reactions.flatMap((r) => [Math.abs(r.fx), Math.abs(r.fy), Math.abs(r.fz)]));
    for (const rr of before.reactions) {
      const r2 = after.reactions.find((x) => x.nodeId === rr.nodeId)!;
      for (const k of ['fx', 'fy', 'fz'] as const) expect(rel(r2[k], rr[k], fMax), k).toBeLessThan(1e-6);
    }
  });

  it('refuses through a node that is more than a meeting point, and through an interior hinge', () => {
    const { e } = beam();
    modelStore.subdivideElement(e, 2);
    const [s1, s2] = [...modelStore.elements.keys()];
    const mid = modelStore.elements.get(s1!)!.nodeJ;
    modelStore.addNodalLoad3D(mid, 0, 0, -5, 0, 0, 0, 1);
    expect(mergeCollinear([s1!, s2!]).refused).toEqual({ nodeBusy: 1 });
    modelStore.replaceLoads([]);
    modelStore.updateElement(s1!, { releaseJ: { my: true, mz: true, t: false } });
    expect(mergeCollinear([s1!, s2!]).refused).toEqual({ endConditions: 1 });
    expect(modelStore.elements.size).toBe(2);
  });

  it('keeps the groups: a group that held a segment holds the merged member', () => {
    const { e } = beam();
    modelStore.subdivideElement(e, 2);
    const [s1, s2] = [...modelStore.elements.keys()];
    const g = modelStore.addGroup('far half', 'selection', { elements: [s2!] });
    mergeCollinear([s1!, s2!]);
    expect(modelStore.model.groups.get(g)!.members.elements).toEqual([s1]);
  });
});

describe('splitting preserves the offset flexible member', () => {
  it.each([
    { frame: 'global' as const, i: { x: 0, y: 1, z: 0 }, j: { x: 0, y: 1, z: 0 } },
    { frame: 'global' as const, i: { x: 0.2, y: 0.1, z: 0.15 }, j: { x: -0.3, y: -0.2, z: 0.1 } },
    { frame: 'local' as const, i: { x: 0.2, y: 0.1, z: 0.15 }, j: { x: -0.3, y: -0.2, z: 0.1 } },
  ])('keeps displacement and reactions with $frame offsets', (offset) => {
    const { a, b, e } = beam();
    modelStore.updateNode(a, 0, 0, 3);
    modelStore.updateNode(b, 6, 0, 3);
    for (const id of [...modelStore.supports.keys()]) modelStore.removeSupport(id);
    modelStore.addSupport(a, 'fixed3d');
    modelStore.updateElement(e, { offset, rollAngle: 17 });
    modelStore.updateSection(1, { rotation: 11 });
    modelStore.addNodalLoad3D(b, 1, 2, -10, 0.2, 0.3, 0.4, 1);
    modelStore.addDistributedLoad3D(e, 2, -1, -3, -5, 0.4, 4.8, 1);
    modelStore.addPointLoadOnElement3D(e, 3.1, -2, -4, 1);
    const before = solve();
    historyStore.clear();
    modelStore.splitMember(e, [0.2, 0.7]);
    expect(historyStore.undoCount).toBe(1);
    const after = solve();
    for (const d of before.displacements) {
      const got = after.displacements.find((x) => x.nodeId === d.nodeId)!;
      for (const k of ['ux', 'uy', 'uz', 'rx', 'ry', 'rz'] as const) expect(got[k], k).toBeCloseTo(d[k], 6);
    }
    for (const r of before.reactions) {
      const got = after.reactions.find((x) => x.nodeId === r.nodeId)!;
      for (const k of ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const) expect(got[k], k).toBeCloseTo(r[k], 5);
    }
    historyStore.undo();
    expect(modelStore.elements.get(e)!.offset).toEqual(offset);
    expect(modelStore.elements.size).toBe(1);
  });
});

describe('specifications through a split and a merge', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('a split keeps each semi-rigid end on its own segment, and Lb on every one', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(6, 0, 0);
    const e = modelStore.addElement(a, b, 'frame');
    modelStore.updateElement(e, { semiRigid: { i: { ky: 1000, kz: 1000 }, j: { ky: 2000, kz: 2000 } }, unbracedLength: 6 } as never);
    const r = modelStore.splitMember(e, [1 / 3, 2 / 3]);
    const segs = r!.segmentIds.map((id) => modelStore.elements.get(id) as never as { semiRigid?: { i?: unknown; j?: unknown }; unbracedLength?: number });
    expect(segs[0]!.semiRigid).toEqual({ i: { ky: 1000, kz: 1000 } });
    expect(segs[1]!.semiRigid).toBeUndefined();
    expect(segs[2]!.semiRigid).toEqual({ j: { ky: 2000, kz: 2000 } });
    expect(segs.map((x) => x.unbracedLength)).toEqual([6, 6, 6]);
  });

  it('a merge refuses members that act or are designed differently', () => {
    const n = [0, 3, 6].map((x) => modelStore.addNode(x, 0, 0));
    const s1 = modelStore.addElement(n[0]!, n[1]!, 'frame'), s2 = modelStore.addElement(n[1]!, n[2]!, 'frame');
    modelStore.updateElement(s1, { behaviour: 'tensionOnly' } as never);
    expect(mergeCollinear([s1, s2]).refused).toEqual({ differentProperties: 1 });
    modelStore.updateElement(s1, { behaviour: undefined, kStrong: 2 } as never);
    expect(mergeCollinear([s1, s2]).refused).toEqual({ differentProperties: 1 });
    modelStore.updateElement(s1, { kStrong: undefined, semiRigid: { j: { ky: 10, kz: 10 } } } as never);
    expect(mergeCollinear([s1, s2]).refused).toEqual({ endConditions: 1 });
  });
});

describe('a loaded member whose ends are offset differently, cut at a node on it', () => {
  it('is cut where the node is: its offset read there, not a rounding away', () => {
    const a = modelStore.addNode(14.01, 13.5186, 3), b = modelStore.addNode(16.55, 13.34, 3);
    const e = modelStore.addElement(a, b, 'frame');
    modelStore.updateElement(e, { offset: { frame: 'global', i: { x: 0, y: -0.4816, z: -0.225 }, j: { x: 0, y: -0.303, z: -0.225 } } } as never);
    modelStore.model.loads = [{ type: 'distributed3d', data: { id: 1, elementId: e, qYI: 0, qYJ: 0, qZI: -9.681, qZJ: -9.681, frame: 'global', a: 0.188, b: 1.236, caseId: 1 } } as never];
    const t = 1 / 3;
    const on = modelStore.addNode(14.01 + (16.55 - 14.01) * t, 13.5186 + (13.34 - 13.5186) * t, 3);
    const r = splitAtNodes([e], [on]);
    expect(r.cut).toHaveLength(1);
    expect(r.cut[0]!.segments).toHaveLength(2);
    // Measured along the member as it acts, its offsets included.
    const length = (id: number) => {
      const m = modelStore.elements.get(id)! as { nodeI: number; nodeJ: number; offset?: { i?: { y?: number }; j?: { y?: number } } };
      const p = modelStore.nodes.get(m.nodeI)!, q = modelStore.nodes.get(m.nodeJ)!;
      return Math.hypot(q.x - p.x, q.y + (m.offset?.j?.y ?? 0) - p.y - (m.offset?.i?.y ?? 0));
    };
    const total = modelStore.loads.reduce((s, l) => { const d = l.data as { elementId: number; qZI: number; a?: number; b?: number }; return s + d.qZI * ((d.b ?? length(d.elementId)) - (d.a ?? 0)); }, 0);
    expect(total).toBeCloseTo(-9.681 * (1.236 - 0.188), 9);
  });
});

describe('a flange held by stays at the purlins', () => {
  it('stays an assumption on every piece of a cut member, and on the one merged back', () => {
    const { e } = beam();
    modelStore.updateElement(e, { bracing: { top: 'continuous', bottom: 'stays' } });
    const mid = modelStore.addNode(2, 0, 0);
    splitAtNodes([e], [mid]);
    const pieces = [...modelStore.elements.values()];
    expect(pieces).toHaveLength(2);
    for (const p of pieces) expect(p.bracing).toEqual({ top: 'continuous', bottom: 'stays' });
    mergeCollinear([...modelStore.elements.keys()]);
    expect([...modelStore.elements.values()].map((x) => x.bracing)).toEqual([{ top: 'continuous', bottom: 'stays' }]);
  });

  it('is not lost by merging with a stretch that has none', () => {
    const { e } = beam();
    modelStore.updateElement(e, { bracing: { bottom: 'stays' } });
    const mid = modelStore.addNode(2, 0, 0);
    splitAtNodes([e], [mid]);
    const [, second] = [...modelStore.elements.values()];
    modelStore.updateElement(second!.id, { bracing: undefined });
    mergeCollinear([...modelStore.elements.keys()]);
    expect(modelStore.elements.size).toBe(2);
  });
});
