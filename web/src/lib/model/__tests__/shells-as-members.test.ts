import { describe, it, expect, beforeEach } from 'vitest';
import { joinedTorsion, shellsAsMembers } from '../shells-as-members';
import { shellLoadForces } from '../../engine/shell-load-integration';
import { createSectionWeight } from '../../section/weight';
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
    expect(tSection.a).toBeCloseTo(0.28, 12);
    const r = solveBasic3D(plain.snapshot, true);
    const beams = 4 * 25 * 0.1 * 2;
    expect(r.reactions.reduce((acc, x) => acc + x.fz, 0)).toBeCloseTo(80 + 80 + 4 * 25 * 0.09 * 3 + beams, 6);
  });

  it('a beam joined to its slab strip counts the concrete they share once: an L at the slab edge, a T inside it', () => {
    const joined = (sec: typeof beam, inside: boolean) => {
      const s = slabOnColumns(true);
      s.sections = [[1, column], [2, sec]] as ModelSnapshot['sections'];
      if (inside) s.elements.push([45, { id: 45, type: 'frame', nodeI: 4, nodeJ: 5, materialId: 1, sectionId: 2, releaseI: R, releaseJ: R }]);
      const c = shellsAsMembers(s);
      const sid = c.snapshot.elements.find(([id]) => id === (inside ? 45 : 40))![1].sectionId;
      return c.snapshot.sections.find(([id]) => id === sid)![1];
    };
    const band = { id: 2, name: 'Band 30x10', a: 0.03, iy: 2.5e-5, iz: 2.25e-4, j: 8e-5, b: 0.3, h: 0.1, shape: 'rect' };
    const cases = [
      { sec: band, inside: true, a: 0.4, iy: 1.3333333e-3, iz: 1.3333333e-1, j: 2.736492368e-3, name: 'Band 30x10 + slab (T)' },
      { sec: band, inside: false, a: 0.215, iy: 7.1405039e-4, iz: 2.1308164e-2, j: 1.2845061015e-3, name: 'Band 30x10 + slab (L)' },
      { sec: beam, inside: true, a: 0.46, iy: 5.0441696e-3, iz: 1.3353333e-1, j: 3.34e-3, name: 'V 20x50 + slab (T)' },
      { sec: beam, inside: false, a: 0.28, iy: 4.129729e-3, iz: 3.1929762e-2, j: 2.14e-3, name: 'V 20x50 + slab (L)' },
    ];
    for (const k of cases) {
      const sec = joined(k.sec, k.inside);
      const label = `${k.sec.name} ${k.inside ? 'inside' : 'at the edge'}`;
      expect(sec.a, `${label}: a`).toBeCloseTo(k.a, 12);
      expect(sec.iy!, `${label}: iy`).toBeCloseTo(k.iy, 9);
      expect(sec.iz!, `${label}: iz`).toBeCloseTo(k.iz, 7);
      expect(sec.j!, `${label}: j`).toBeCloseTo(k.j, 9);
      expect(sec.name, label).toBe(k.name);
    }
  });

  it('a beam takes from each side only the slab strip that side gathers', () => {
    const nodes: ModelSnapshot['nodes'] = [[0, 0], [2, 0], [0, 0.1], [2, 0.1], [0, 1], [2, 1]]
      .map(([x, y], k) => [k + 1, { id: k + 1, x, y, z: 0 }]);
    const band = { id: 1, name: 'Band 30x10', a: 0.03, iy: 2.5e-5, iz: 2.25e-4, j: 8e-5, b: 0.3, h: 0.1, shape: 'rect' };
    const s = {
      nodes,
      elements: [[10, { id: 10, type: 'frame', nodeI: 3, nodeJ: 4, materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }]],
      quads: [[1, { id: 1, nodes: [1, 2, 4, 3], materialId: 1, thickness: 0.2 }], [2, { id: 2, nodes: [3, 4, 6, 5], materialId: 1, thickness: 0.2 }]],
      plates: [], materials: [[1, concrete]], sections: [[1, band]], supports: [], loads: [], loadCases: [], combinations: [],
      nextId: { node: 7, material: 2, section: 2, element: 11, support: 1, load: 1, loadCase: 1, combination: 1, quad: 3, plate: 1 },
    } as unknown as ModelSnapshot;
    const c = shellsAsMembers(s);
    const sid = c.snapshot.elements.find(([id]) => id === 10)![1].sectionId;
    const sec = c.snapshot.sections.find(([id]) => id === sid)![1];
    expect(sec.a).toBeCloseTo(0.11, 12);
    expect(sec.iy!).toBeCloseTo(3.6439394e-4, 9);
    expect(sec.iz!).toBeCloseTo(2.9098485e-3, 9);
    expect(sec.j!).toBeCloseTo(6.3898092542e-4, 12);
  });

  const bandBetween = (quads: Array<Array<[number, number, number]>>, thickness: number, extra: Partial<typeof beam> = {}, slabE = concrete.e) => {
    const pts: Array<[number, number, number]> = [];
    const at = (p: [number, number, number]) => {
      const i = pts.findIndex((q) => q.every((v, k) => v === p[k]));
      if (i >= 0) return i + 1;
      pts.push(p);
      return pts.length;
    };
    at([0, 0, 0]); at([2, 0, 0]);
    const band = { id: 1, name: 'Band 30x10', a: 0.03, iy: 2.5e-5, iz: 2.25e-4, j: 8e-5, b: 0.3, h: 0.1, shape: 'rect', ...extra };
    const s = {
      elements: [[10, { id: 10, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }]],
      quads: quads.map((q, k) => [k + 1, { id: k + 1, nodes: q.map(at), materialId: slabE === concrete.e ? 1 : 2, thickness }]),
      plates: [], materials: [[1, concrete], [2, { ...concrete, id: 2, e: slabE }]], sections: [[1, band]], supports: [], loads: [], loadCases: [], combinations: [],
    } as unknown as ModelSnapshot;
    s.nodes = pts.map(([x, y, z], k) => [k + 1, { id: k + 1, x, y, z }]);
    s.nextId = { node: pts.length + 1, material: 3, section: 2, element: 11, support: 1, load: 1, loadCase: 1, combination: 1, quad: quads.length + 1, plate: 1 };
    const c = shellsAsMembers(s);
    const sid = c.snapshot.elements.find(([id]) => id === 10)![1].sectionId;
    return { sec: c.snapshot.sections.find(([id]) => id === sid)![1], c };
  };

  it('a slab strip lying wholly inside its beam leaves the beam as it was, torsion included', () => {
    const { sec } = bandBetween([[[0, 0, 0], [2, 0, 0], [2, 0.2, 0], [0, 0.2, 0]], [[0, 0, 0], [0, -0.2, 0], [2, -0.2, 0], [2, 0, 0]]], 0.1);
    expect(sec.a).toBeCloseTo(0.03, 12);
    expect(sec.iy!).toBeCloseTo(2.5e-5, 12);
    expect(sec.iz!).toBeCloseTo(2.25e-4, 12);
    expect(sec.j!).toBeCloseTo(8e-5, 12);
  });

  it('a third slab at an edge adds to the side it lies on', () => {
    const { sec } = bandBetween([
      [[0, 0, 0], [0, -0.2, 0], [2, -0.2, 0], [2, 0, 0]],
      [[0, 0, 0], [2, 0, 0], [2, 0.1, 0], [0, 0.1, 0]],
      [[0, 0, 0], [0, -1, 0.5], [2, -1, 0.5], [2, 0, 0]],
    ], 0.2);
    expect(sec.a).toBeCloseTo(0.1518, 12);
    expect(sec.iy!).toBeCloseTo(5.0435310e-4, 11);
    expect(sec.j!).toBeCloseTo(9.1764759209e-4, 12);
  });

  it('the stand-in shears laterally with its flange and weighs what beam and slab weigh', () => {
    const { sec, c } = bandBetween([[[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]]], 0.2, { shearAreas: { basis: 'geometry' } } as never);
    expect((sec as { shearAreas?: unknown }).shearAreas).toEqual({ basis: 'declared', asY: expect.closeTo(0.0375, 12), asZ: expect.closeTo(0.17916667, 8) });
    const el = c.snapshot.elements.find(([id]) => id === 10)![1];
    const rho = c.snapshot.materials.find(([id]) => id === el.materialId)![1].rho;
    expect(rho * sec.a).toBeCloseTo(25 * 0.03 + 25 * 0.2 * 4 / 4 / 2, 12);
  });

  const deep = { name: 'V 20x50', a: 0.1, iy: 0.0020833, iz: 0.00033333, j: 0.00094, b: 0.2, h: 0.5 };
  const strips = (side: number): Array<Array<[number, number, number]>> => [
    [[0, 0, 0], [2, 0, 0], [2, side, 0], [0, side, 0]],
    [[0, 0, 0], [0, -side, 0], [2, -side, 0], [2, 0, 0]],
  ];

  const bound = (long: number, short: number) => Math.max(long, short) * Math.min(long, short) ** 3 / 3;

  it('torsion follows the slab past the beam depth with no step, never below the beam nor above the rectangles it is made of', () => {
    const jAt = (side: number, t: number) => bandBetween(strips(side), t, deep).sec.j!;
    expect(jAt(0.2, 0.5)).toBeCloseTo(9.4e-4, 12);
    expect(jAt(0.2, 0.501)).toBeCloseTo(9.4250924003e-4, 12);
    expect(jAt(0.2, 0.499)).toBeCloseTo(9.4e-4, 12);
    expect(jAt(0.2, 0.6)).toBeCloseTo(1.1937457737e-3, 12);
    const ceiling = (w: number, t: number) => {
      const o = 2 * Math.min(0.1, w), outside = 2 * bound(w - Math.min(0.1, w), t);
      const beamWhole = bound(0.2, 0.5) + bound(o, Math.max(0, t - 0.5));
      const column = bound(o, Math.max(0.5, t)) + 2 * bound(0.1 - Math.min(0.1, w), 0.5);
      return Math.max(beamWhole, column) + outside;
    };
    const growth = (fixed: number, growing: number) => growing >= fixed ? fixed ** 3 / 3 : fixed * growing ** 2;
    let was = jAt(0.2, 0.4);
    for (let k = 1; k <= 200; k++) {
      const t = 0.4 + k * 0.001;
      const now = jAt(0.2, t);
      expect(now).toBeGreaterThanOrEqual(9.4e-4);
      expect(now).toBeLessThanOrEqual(ceiling(0.1, t));
      expect(now - was).toBeGreaterThanOrEqual(-1e-15);
      expect(now - was).toBeLessThanOrEqual(t > 0.5 ? 0.001 * (growth(0.2, t) + growth(0.2, t - 0.5)) + 1e-15 : 1e-15);
      was = now;
    }
    for (const t of [0.3, 0.6]) {
      let prev = jAt(0.02, t);
      for (let k = 2; k <= 30; k++) {
        const w = 0.01 * k, now = jAt(0.02 * k, t);
        const o1 = 2 * Math.min(0.1, w), o0 = 2 * Math.min(0.1, w - 0.01);
        const strip1 = w - Math.min(0.1, w), strip0 = w - 0.01 - Math.min(0.1, w - 0.01);
        const step = (o1 - o0) * (growth(Math.max(0.5, t), o1) + growth(Math.max(0, t - 0.5), o1))
          + 2 * (strip1 - strip0) * Math.max(t ** 3 / 6, growth(t, strip1));
        expect(now).toBeGreaterThanOrEqual(9.4e-4);
        expect(now).toBeLessThanOrEqual(ceiling(w, t));
        expect(now - prev).toBeGreaterThanOrEqual(-1e-15);
        expect(now - prev).toBeLessThanOrEqual(step + 1e-15);
        prev = now;
      }
    }
  });

  it('a beam and a slab as wide as it and deeper make the solid rectangle, and its torsion is the Saint-Venant one', () => {
    const solid = { ...deep, j: 9.974602988327e-4 };
    expect(bandBetween(strips(0.2), 0.6, solid).sec.j!).toBeCloseTo(1.2639212688e-3, 12);
    expect(bandBetween(strips(0.2), 0.6, solid).sec.j!).toBeLessThan(0.6 * 0.2 ** 3 / 3);
  });

  it('a slab stiffer than the beam below it adds its layer at its own modulus, and torsion never falls as the slab stiffens', () => {
    const solid = { ...deep, j: 9.974602988327e-4 };
    const soft = bandBetween(strips(0.2), 0.6, solid).sec.j!;
    const stiff = bandBetween(strips(0.2), 0.6, solid, 2 * concrete.e).sec.j!;
    expect(soft).toBeCloseTo(1.2639212688e-3, 12);
    expect(stiff).toBeCloseTo(1.3096576042e-3, 12);
    expect(stiff).toBeGreaterThan(soft);
    for (const jBeam of [9.4e-4, solid.j]) {
      for (const t of [0.3, 0.6]) {
        const at = (m: number) => joinedTorsion({ jBeam, b: 0.2, h: 0.5, solid: true, oA: 0.1, oB: 0.1, wA: 0.1, wB: 0.1, t, m });
        let prev = at(0.5);
        for (let k = 1; k <= 250; k++) {
          const now = at(0.5 + 0.01 * k);
          expect(now).toBeGreaterThanOrEqual(jBeam);
          expect(now - prev).toBeGreaterThanOrEqual(-1e-15);
          prev = now;
        }
      }
    }
  });

  it('a slab of another Poisson ratio adds to shear areas and torsion by the shear modulus ratio, in a section of its own', () => {
    const soft = { ...concrete, id: 2, name: 'H-25 ν 0.3', nu: 0.3 };
    const nodes: ModelSnapshot['nodes'] = [[0, 0], [2, 0], [2, 0.3], [0, 0.3], [0, -0.3], [2, -0.3], [0, 10], [2, 10], [2, 10.3], [0, 10.3], [0, 9.7], [2, 9.7]]
      .map(([x, y], k) => [k + 1, { id: k + 1, x, y, z: 0 }]);
    const s = {
      nodes,
      elements: [
        [10, { id: 10, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }],
        [11, { id: 11, type: 'frame', nodeI: 7, nodeJ: 8, materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }],
      ],
      quads: [
        [1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }], [2, { id: 2, nodes: [1, 5, 6, 2], materialId: 1, thickness: 0.2 }],
        [3, { id: 3, nodes: [7, 8, 9, 10], materialId: 2, thickness: 0.2 }], [4, { id: 4, nodes: [7, 11, 12, 8], materialId: 2, thickness: 0.2 }],
      ],
      plates: [], materials: [[1, concrete], [2, soft]],
      sections: [[1, { id: 1, name: 'Band 30x10', a: 0.03, iy: 2.5e-5, iz: 2.25e-4, j: 8e-5, b: 0.3, h: 0.1, shape: 'rect', shearAreas: { basis: 'geometry' } }]],
      supports: [], loads: [], loadCases: [], combinations: [],
      nextId: { node: 13, material: 3, section: 2, element: 12, support: 1, load: 1, loadCase: 1, combination: 1, quad: 5, plate: 1 },
    } as unknown as ModelSnapshot;
    const c = shellsAsMembers(s);
    const of = (id: number) => c.snapshot.sections.find(([k]) => k === c.snapshot.elements.find(([e]) => e === id)![1].sectionId)![1] as ModelSnapshot['sections'][number][1] & { shearAreas: { asY: number; asZ: number } };
    const [same, other] = [of(10), of(11)];
    expect(same.id).not.toBe(other.id);
    expect(same.a).toBeCloseTo(other.a, 12);
    expect(same.j!).toBeCloseTo(4.698257013e-4, 12);
    expect(other.j!).toBeCloseTo(4.3976180730e-4, 12);
    expect((same.shearAreas.asY - 0.025) / 0.025).toBeCloseTo(1, 12);
    expect((other.shearAreas.asY - 0.025) / 0.025).toBeCloseTo(12 / 13, 12);
    expect((other.shearAreas.asZ - 0.025) / 0.025).toBeCloseTo(12 / 13, 12);
  });

  it('a beam that cannot be weighed is named and left beside its slab strip, not joined', () => {
    const drawn = { version: 1, parts: [] };
    const { c } = bandBetween([[[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]]], 0.2, { drawn } as never);
    expect(c.unweighed).toEqual([10]);
    expect(c.joined).toBe(0);
    expect(c.strips).toBe(4);
    expect(c.snapshot.elements.find(([id]) => id === 10)![1].sectionId).toBe(1);
  });

  it('a band grown by a slab as wide as it is the 0.30 × 0.20 rectangle, vertical and lateral shear included', () => {
    const { sec } = bandBetween(strips(0.3), 0.2, { shearAreas: { basis: 'geometry' } } as never);
    expect(sec.a).toBeCloseTo(0.06, 12);
    expect(sec.iy!).toBeCloseTo(2e-4, 12);
    expect(sec.iz).toBeCloseTo(4.5e-4, 12);
    expect(sec.j!).toBeCloseTo(4.698257013e-4, 12);
    expect((sec as { shearAreas?: unknown }).shearAreas).toEqual({ basis: 'declared', asY: expect.closeTo(0.05, 12), asZ: expect.closeTo(0.05, 12) });
  });

  const cantileverTip = (sec: Record<string, unknown>, L: number, fy: number, fz: number) => {
    const s = {
      nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: L, y: 0, z: 0 }]],
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }]],
      quads: [], plates: [], materials: [[1, concrete]], sections: [[1, { ...sec, id: 1 }]],
      supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
      loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, fx: 0, fy, fz, mx: 0, my: 0, mz: 0, caseId: 1 } }],
      loadCases: [{ id: 1, type: 'L', name: 'Live' }], combinations: [],
      nextId: { node: 3, material: 2, section: 2, element: 2, support: 2, load: 2, loadCase: 2, combination: 1, quad: 1, plate: 1 },
    } as unknown as ModelSnapshot;
    return solveBasic3D(s, false).displacements.find((d) => d.nodeId === 2)!;
  };

  it('the engine pairs asY with iy for the vertical (local z) deflection and asZ with iz for the lateral one', () => {
    const E = 30000 * 1000, G = E / (2 * 1.2), L = 0.5;
    const tip = cantileverTip({ name: 'probe', a: 0.05, iy: 1e-4, iz: 4e-4, j: 1e-4, b: 0.3, h: 0.2, declared: true, shearAreas: { basis: 'declared', asY: 1e-3, asZ: 5e-3 } }, L, 10, -10);
    expect(tip.uz).toBeCloseTo(-(10 * L ** 3 / (3 * E * 1e-4) + 10 * L / (G * 1e-3)), 12);
    expect(tip.uy).toBeCloseTo(10 * L ** 3 / (3 * E * 4e-4) + 10 * L / (G * 5e-3), 12);
  });

  it('the stand-in of a band in a slab as wide as it deflects like the solid 0.30 × 0.20 rectangle, shear included', () => {
    const { sec } = bandBetween(strips(0.3), 0.2, { shearAreas: { basis: 'geometry' } } as never);
    const E = 30000 * 1000, G = E / (2 * 1.2), L = 0.5, P = 10;
    const tip = cantileverTip(sec as never, L, P, -P);
    expect(tip.uz).toBeCloseTo(-(P * L ** 3 / (3 * E * (0.3 * 0.2 ** 3 / 12)) + P * L / (G * (5 / 6) * 0.06)), 12);
    expect(tip.uy).toBeCloseTo(P * L ** 3 / (3 * E * (0.2 * 0.3 ** 3 / 12)) + P * L / (G * (5 / 6) * 0.06), 12);
  });

  it('beams under slabs of different stiffness keep sections of their own, each weighing beam and slab', () => {
    const stiffer = { ...concrete, id: 2, name: 'H-25b', e: 30012 };
    const band = { id: 1, name: 'Band 30x10', a: 0.03, iy: 2.5e-5, iz: 2.25e-4, j: 8e-5, b: 0.3, h: 0.1, shape: 'rect' };
    const nodes: ModelSnapshot['nodes'] = [[0, 0], [2, 0], [2, 2], [0, 2], [0, 10], [2, 10], [2, 12], [0, 12]]
      .map(([x, y], k) => [k + 1, { id: k + 1, x, y, z: 0 }]);
    const s = {
      nodes,
      elements: [
        [10, { id: 10, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }],
        [11, { id: 11, type: 'frame', nodeI: 5, nodeJ: 6, materialId: 1, sectionId: 1, releaseI: R, releaseJ: R }],
      ],
      quads: [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }], [2, { id: 2, nodes: [5, 6, 7, 8], materialId: 2, thickness: 0.2 }]],
      plates: [], materials: [[1, concrete], [2, stiffer]], sections: [[1, band]], supports: [], loads: [], loadCases: [], combinations: [],
      nextId: { node: 9, material: 3, section: 2, element: 12, support: 1, load: 1, loadCase: 1, combination: 1, quad: 3, plate: 1 },
    } as unknown as ModelSnapshot;
    const c = shellsAsMembers(s);
    const of = (id: number) => {
      const el = c.snapshot.elements.find(([k]) => k === id)![1];
      return { sec: c.snapshot.sections.find(([k]) => k === el.sectionId)![1], rho: c.snapshot.materials.find(([k]) => k === el.materialId)![1].rho };
    };
    const [a, b] = [of(10), of(11)];
    expect(a.sec.a).toBeCloseTo(0.215, 12);
    expect(b.sec.a).toBeCloseTo(0.03 + 1.0004 * 0.185, 12);
    expect(a.rho * a.sec.a).toBeCloseTo(25 * 0.03 + 2.5, 12);
    expect(b.rho * b.sec.a).toBeCloseTo(25 * 0.03 + 2.5, 12);
  });

  it('a drawn beam in a slab weighs its drawn concrete and the slab, whatever its reference material', () => {
    const drawn = { version: 1, refMaterialId: 1, parts: [{ id: 1, shape: { kind: 'rect', b: 0.3, h: 0.1 }, at: [0, 0], rotationDeg: 0 }] };
    const { sec, c } = bandBetween([[[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]]], 0.2, { drawn } as never);
    const el = c.snapshot.elements.find(([id]) => id === 10)![1];
    const materials = new Map(c.snapshot.materials.map(([id, m]) => [id, m]));
    expect(createSectionWeight(materials)(sec as never, el.materialId)).toBeCloseTo(25 * 0.03 + 25 * 0.2 * 4 / 4 / 2, 12);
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

  it('leaves the model it reads as it was, generation markers on its other loads included', () => {
    const s = slabOnColumns();
    s.loads.push({ type: 'nodal3d', data: { id: 9, nodeId: 20, fx: 1, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1, fromDef: 3, generatedBy: 'floorLoad' } });
    const before = structuredClone(s);
    const c = shellsAsMembers(s);
    expect(s).toEqual(before);
    const nodal = c.snapshot.loads.find((l) => l.type === 'nodal3d' && l.data.id === 9)!;
    expect(nodal.data.fromDef).toBeUndefined();
    expect(nodal.data.generatedBy).toBeUndefined();
    expect(nodal.data.fx).toBe(1);
  });

  it('a corner where two walls meet gets its arms however many walls come before them', () => {
    const lWalls = (offset: number): ModelSnapshot => {
      const s = { ...wallOnFooting(), nodes: [], quads: [], supports: [], loads: [], nextId: { node: 1, material: 2, section: 1, element: 1, support: 1, load: 1, loadCase: 2, combination: 1, quad: 1, plate: 1 } } as ModelSnapshot;
      let node = 1, quad = 1;
      const wall = (pts: Array<[number, number, number]>) => {
        const ids = pts.map(([x, y, z]) => {
          const hit = s.nodes.find(([, n]) => n.x === x && n.y === y && n.z === z);
          if (hit) return hit[0];
          s.nodes.push([node, { id: node, x, y, z }]);
          return node++;
        });
        s.quads!.push([quad, { id: quad, nodes: ids as [number, number, number, number], materialId: 1, thickness: 0.2 }]);
        quad++;
      };
      for (let i = 0; i < offset; i++) wall([[10 * i, 100, 0], [10 * i + 2, 100, 0], [10 * i + 2, 100, 3], [10 * i, 100, 3]]);
      wall([[0, 0, 0], [4, 0, 0], [4, 0, 3], [0, 0, 3]]);
      wall([[0, 0, 0], [0, 4, 0], [0, 4, 3], [0, 0, 3]]);
      s.nextId = { ...s.nextId!, node, quad };
      return s;
    };
    const alone = shellsAsMembers(lWalls(0));
    expect(alone.arms, 'each wall reaches the shared edge at both levels').toBe(4);
    for (const offset of [29, 31, 40]) expect(shellsAsMembers(lWalls(offset)).arms, `${offset} walls before`).toBe(4);
  });

  it('a wall pressure that varies along the wall keeps its moment when free corners go to the column', () => {
    const s = wallOnFooting();
    const pts = new Map(s.nodes.map(([id, n]) => [id, [n.x, n.y, n.z ?? 0] as [number, number, number]]));
    s.loads = s.loads.map((l) => {
      const q = s.quads!.find(([id]) => id === l.data.quadId)![1];
      return { ...l, data: { ...l.data, qNodes: q.nodes.map((n) => 2.5 * pts.get(n)![0]) } };
    });
    const moment = (r: [number, number, number], f: [number, number, number]) => [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const want = [0, 0, 0], wantF = [0, 0, 0];
    for (const l of s.loads) {
      const q = s.quads!.find(([id]) => id === l.data.quadId)![1];
      const r = shellLoadForces('quad', q.nodes.map((n) => { const p = pts.get(n)!; return { x: p[0], y: p[1], z: p[2] }; }), l.data as never)!;
      q.nodes.forEach((n, i) => {
        const f = r.forces[i] as [number, number, number];
        moment(pts.get(n)!, f).forEach((m, k) => { want[k] += m; });
        f.forEach((v, k) => { wantF[k] += v; });
      });
    }
    expect(wantF[1], 'hand check: 2.5·x over 4 m × 3 m').toBeCloseTo(60, 9);
    expect(want[2], 'hand check: ∫∫ 2.5·x² dx dz').toBeCloseTo(160, 9);
    expect(want[0], 'hand check: −∫∫ 2.5·x·z dx dz').toBeCloseTo(-90, 9);

    const c = shellsAsMembers(s);
    const at = new Map(c.snapshot.nodes.map(([id, n]) => [id, [n.x, n.y, n.z ?? 0] as [number, number, number]]));
    const got = [0, 0, 0], gotF = [0, 0, 0];
    for (const l of c.snapshot.loads) {
      if (l.type !== 'nodal3d') continue;
      const d = l.data as { nodeId: number; fx: number; fy: number; fz: number; mx: number; my: number; mz: number };
      const f: [number, number, number] = [d.fx, d.fy, d.fz];
      moment(at.get(d.nodeId)!, f).forEach((m, k) => { got[k] += m; });
      [d.mx, d.my, d.mz].forEach((m, k) => { got[k] += m; });
      f.forEach((v, k) => { gotF[k] += v; });
    }
    gotF.forEach((v, k) => expect(v, `force ${'xyz'[k]}`).toBeCloseTo(wantF[k], 9));
    got.forEach((v, k) => expect(v, `moment about ${'xyz'[k]}`).toBeCloseTo(want[k], 9));
  });
});
