import { describe, it, expect, beforeEach } from 'vitest';
import { shellsAsMembers } from '../shells-as-members';
import { modelStore, uiStore } from '../../store';
import type { ModelSnapshot } from '../../store/history.svelte';

const R = { my: false, mz: false, t: false };
const concrete = { id: 1, name: 'H-25', e: 30000, nu: 0.2, rho: 25 };
const column = { id: 1, name: 'C 30x30', a: 0.09, iy: 0.000675, iz: 0.000675, j: 0.00114, b: 0.3, h: 0.3, shape: 'rect' };
const beam = { id: 2, name: 'V 20x50', a: 0.1, iy: 0.0020833, iz: 0.00033333, j: 0.00094, b: 0.2, h: 0.5, shape: 'rect' };

/** A 4 × 4 m slab, 0.20 m thick, meshed 2 × 2, on four 3 m columns, with 5 kN/m² on it. */
function slabOnColumns(withEdgeBeams = false): ModelSnapshot {
  const nodes: ModelSnapshot['nodes'] = [];
  const id = (i: number, j: number) => 1 + i + 3 * j;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) nodes.push([id(i, j), { id: id(i, j), x: 2 * i, y: 2 * j, z: 0 }]);
  const corners = [[0, 0], [2, 0], [0, 2], [2, 2]] as const;
  corners.forEach(([i, j], k) => nodes.push([20 + k, { id: 20 + k, x: 2 * i, y: 2 * j, z: -3 }]));
  const elements: ModelSnapshot['elements'] = corners.map(([i, j], k) => [30 + k, { id: 30 + k, type: 'frame', nodeI: 20 + k, nodeJ: id(i, j), materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }]);
  if (withEdgeBeams) {
    const edge: Array<[number, number]> = [[id(0, 0), id(1, 0)], [id(1, 0), id(2, 0)], [id(0, 2), id(1, 2)], [id(1, 2), id(2, 2)]];
    edge.forEach(([a, b], k) => elements.push([40 + k, { id: 40 + k, type: 'frame', nodeI: a, nodeJ: b, materialId: 1, sectionId: 2, releaseI: R, releaseJ: R }]));
  }
  const quads: NonNullable<ModelSnapshot['quads']> = [];
  let q = 1;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    quads.push([q, { id: q, nodes: [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], materialId: 1, thickness: 0.2 }]);
    q++;
  }
  return {
    nodes, elements, quads, plates: [],
    materials: [[1, concrete]],
    sections: [[1, column], [2, beam]],
    supports: corners.map((_, k) => [50 + k, { id: 50 + k, nodeId: 20 + k, type: 'fixed3d' }]),
    loads: quads.map(([qid]) => ({ type: 'surface3d', data: { id: qid, quadId: qid, q: 5, caseId: 1 } })),
    loadCases: [{ id: 1, type: 'D', name: 'Dead' }],
    combinations: [],
    nextId: { node: 60, material: 2, section: 3, element: 60, support: 60, load: 10, loadCase: 2, combination: 1, quad: 5, plate: 1 },
  } as ModelSnapshot;
}

/** A wall 4 m long and 3 m high in the XZ plane, meshed 2 × 2, fixed along its base, pushed sideways by 2 kN/m². */
function wallOnFooting(): ModelSnapshot {
  const nodes: ModelSnapshot['nodes'] = [];
  const id = (i: number, k: number) => 1 + i + 3 * k;
  for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) nodes.push([id(i, k), { id: id(i, k), x: 2 * i, y: 0, z: 1.5 * k }]);
  const quads: NonNullable<ModelSnapshot['quads']> = [];
  let q = 1;
  for (let k = 0; k < 2; k++) for (let i = 0; i < 2; i++) {
    quads.push([q, { id: q, nodes: [id(i, k), id(i + 1, k), id(i + 1, k + 1), id(i, k + 1)], materialId: 1, thickness: 0.2 }]);
    q++;
  }
  return {
    nodes, elements: [], quads, plates: [],
    materials: [[1, concrete]],
    sections: [],
    supports: [0, 1, 2].map((i) => [10 + i, { id: 10 + i, nodeId: id(i, 0), type: 'fixed3d' }]),
    loads: quads.map(([qid]) => ({ type: 'surface3d', data: { id: qid, quadId: qid, q: 2, frame: 'global', dir: [0, 1, 0], caseId: 1 } })),
    loadCases: [{ id: 1, type: 'W', name: 'Wind' }],
    combinations: [],
    nextId: { node: 20, material: 2, section: 1, element: 1, support: 20, load: 10, loadCase: 2, combination: 1, quad: 5, plate: 1 },
  } as ModelSnapshot;
}

function solveBasic3D(s: ModelSnapshot, selfWeight: boolean) {
  modelStore.restore({ ...s, analysisMode: '3d' });
  uiStore.analysisMode = '3d';
  const r = modelStore.solve3D(selfWeight);
  if (!r || typeof r === 'string') throw new Error(`the simplified model must solve: ${String(r)}`);
  return r;
}

describe('shells read as members for Basic', () => {
  beforeEach(() => { modelStore.clear(); });

  it('a flat slab becomes a grillage along its mesh, and the columns carry every kilonewton of it', () => {
    const c = shellsAsMembers(slabOnColumns());
    expect(c.slabShells).toBe(4);
    expect(c.strips).toBe(12);
    expect(c.snapshot.quads).toEqual([]);
    expect(c.snapshot.loads.some((l) => l.type === 'surface3d')).toBe(false);
    const stripRho = c.snapshot.materials.map(([, m]) => m.rho).filter((rho) => rho !== 25);
    expect(stripRho, 'the strips weigh the slab: two directions, each over the whole of it, at half its density').toEqual([12.5]);

    const r = solveBasic3D(c.snapshot, true);
    const sumFz = r.reactions.reduce((acc, x) => acc + x.fz, 0);
    const slabLoad = 5 * 16, slabWeight = 25 * 0.2 * 16, columns = 4 * 25 * 0.09 * 3;
    expect(sumFz).toBeCloseTo(slabLoad + slabWeight + columns, 6);
  });

  it('the slab weight follows the self-weight switch after the conversion, as every member weight does', () => {
    const c = shellsAsMembers(slabOnColumns());
    const r = solveBasic3D(c.snapshot, false);
    expect(r.reactions.reduce((acc, x) => acc + x.fz, 0)).toBeCloseTo(80, 6);
  });

  it('a pressure that grows across the slab keeps its resultant where it was', () => {
    const s = slabOnColumns();
    const x = new Map(s.nodes.map(([id, n]) => [id, n.x]));
    const quads = new Map(s.quads!.map(([id, q]) => [id, q]));
    s.loads = s.loads.map((l) => ({ ...l, data: { ...l.data, qNodes: quads.get(l.data.quadId as number)!.nodes.map((n) => 2.5 * x.get(n)!) } }));
    const c = shellsAsMembers(s);
    const at = new Map(c.snapshot.nodes.map(([id, n]) => [id, n.x]));
    const members = new Map(c.snapshot.elements.map(([id, e]) => [id, e]));
    let force = 0, moment = 0;
    for (const l of c.snapshot.loads) {
      if (l.type !== 'distributed3d') continue;
      const e = members.get(l.data.elementId as number)!;
      const [xi, xj] = [at.get(e.nodeI)!, at.get(e.nodeJ)!];
      const yi = s.nodes.find(([id]) => id === e.nodeI)![1].y, yj = s.nodes.find(([id]) => id === e.nodeJ)![1].y;
      const L = Math.hypot(xj - xi, yj - yi);
      const [qi, qj] = [l.data.qZI as number, l.data.qZJ as number];
      force += (qi + qj) * L / 2;
      moment += L * (qi * (2 * xi + xj) + qj * (xi + 2 * xj)) / 6;
    }
    expect(force).toBeCloseTo(-80, 6);
    expect(moment / force, 'the resultant stays at two thirds of the span').toBeCloseTo(8 / 3, 6);
  });

  it('where a beam runs along a slab edge, the strip joins it as a T section instead of doubling it', () => {
    const plain = shellsAsMembers(slabOnColumns(true));
    expect(plain.joined).toBe(4);
    expect(plain.strips).toBe(8);
    const beamNow = plain.snapshot.elements.find(([id]) => id === 40)![1];
    const tSection = plain.snapshot.sections.find(([id]) => id === beamNow.sectionId)![1];
    expect(tSection.iy!).toBeGreaterThan(beam.iy);
    expect(tSection.a, 'the beam keeps its own area, so its weight is not counted twice').toBe(beam.a);
    const r = solveBasic3D(plain.snapshot, true);
    const beams = 4 * 25 * 0.1 * 2;
    expect(r.reactions.reduce((acc, x) => acc + x.fz, 0)).toBeCloseTo(80 + 80 + 4 * 25 * 0.09 * 3 + beams, 6);
  });

  it('a wall becomes a wide column with rigid arms to its supports, and its pressure reaches the ground', () => {
    const c = shellsAsMembers(wallOnFooting());
    expect(c.wallShells).toBe(4);
    expect(c.wallColumns).toBe(2);
    expect(c.arms).toBeGreaterThanOrEqual(2);
    const col = c.snapshot.elements.map(([, e]) => e).find((e) => {
      const sec = c.snapshot.sections.find(([id]) => id === e.sectionId)![1];
      return sec.b === 4 && sec.h === 0.2;
    });
    expect(col, 'the column is the wall, 4 m by 0.20 m').toBeTruthy();
    const r = solveBasic3D(c.snapshot, false);
    expect(r.reactions.reduce((acc, x) => acc + x.fy, 0)).toBeCloseTo(-2 * 4 * 3, 6);
  });
});
