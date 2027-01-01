import { describe, expect, it } from 'vitest';
import { planIntersection, polygonArea, type PlanPolygon } from '../../engine/physical/physical-frame';
import type { ArchOpening, OpeningType } from '../../engine/architecture/architecture';
import { asPrism, bodyEdges, bodySurface, cutSolid, prism, prismsOf, seenFaces, solidVolume, volumeOf, tidySolids, withoutPrisms, type Solid, type ViewPlane } from '../solids';
import { openingBox, openingProblem, wallFootprints, wallLayers, type WallLine } from '../wall-bodies';
import { drawnSurface, outlineOf } from '../seams';
import { findRooms, innerPoint, roomAt, separatorStrip } from '../rooms';
import { roofFaces, roofMeasure, roofProblem, roofProfile, roofSolids } from '../roof';
import { planDifference } from '../../engine/physical/physical-frame';

const line = (id: string, ax: number, ay: number, bx: number, by: number, thickness = 0.2, z0 = 0, z1 = 3): WallLine => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness, z0, z1 });
const area = (ps: readonly PlanPolygon[]) => ps.reduce((s, p) => s + polygonArea(p), 0);
const total = (m: Map<string, PlanPolygon[]>) => [...m.values()].reduce((s, p) => s + area(p), 0);
const overlaps = (m: Map<string, PlanPolygon[]>) => { const v = [...m.values()]; let s = 0; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) s += area(planIntersection(v[i]!, v[j]!)); return s; };
const box = (L: number, W: number, t: number, t2 = t) => [line('s', 0, 0, L, 0, t), line('e', L, 0, L, W, t2), line('n', L, W, 0, W, t), line('w', 0, W, 0, 0, t2)];

describe('wall footprints', () => {
  it('a closed rectangle covers exactly its ring, with no corner counted twice', () => {
    const m = wallFootprints(box(6, 4, 0.2));
    expect(total(m)).toBeCloseTo(6.2 * 4.2 - 5.8 * 3.8, 9);
    expect(overlaps(m)).toBeCloseTo(0, 9);
  });
  it('a corner between two thicknesses still closes', () => {
    const m = wallFootprints(box(6, 4, 0.3, 0.1));
    expect(total(m)).toBeCloseTo(6.1 * 4.3 - 5.9 * 3.7, 9);
    expect(overlaps(m)).toBeCloseTo(0, 9);
  });
  it('the drawing order and sense of the walls do not change the result', () => {
    const walls = box(6, 4, 0.3, 0.1);
    const flipped = [...walls].reverse().map((w, i) => (i % 2 ? { ...w, a: w.b, b: w.a } : w));
    expect(total(wallFootprints(flipped))).toBeCloseTo(total(wallFootprints(walls)), 9);
  });
  it('a T stops at the face of the wall it reaches, drawn to its axis or to its face', () => {
    for (const end of [0, 0.15]) {
      const m = wallFootprints([line('through', 0, 0, 6, 0, 0.3), line('stem', 3, 4, 3, end, 0.1)]);
      expect(area(m.get('through')!)).toBeCloseTo(1.8, 9);
      expect(area(m.get('stem')!)).toBeCloseTo(0.1 * 3.85, 9);
    }
  });
  it('an oblique T is cut along the face, without a gap or an overlap', () => {
    const m = wallFootprints([line('through', 0, 0, 10, 0, 0.2), line('stem', 5, 0, 8, 3, 0.2)]);
    expect(overlaps(m)).toBeCloseTo(0, 9);
    const stem = m.get('stem')!;
    expect(Math.min(...stem[0]!.outer.map((p) => p[1]))).toBeCloseTo(0.1, 9);
  });
  it('a crossing belongs to the thicker wall', () => {
    const m = wallFootprints([line('thin', 0, 0, 6, 0, 0.1), line('thick', 3, -2, 3, 2, 0.3)]);
    expect(area(m.get('thick')!)).toBeCloseTo(1.2, 9);
    expect(area(m.get('thin')!)).toBeCloseTo(0.1 * 5.7, 9);
  });
  it('three walls at a point leave no hole between them', () => {
    const m = wallFootprints([line('a', 0, 0, 5, 0), line('b', 0, 0, -3, 4), line('c', 0, 0, -3, -4)]);
    expect(overlaps(m)).toBeCloseTo(0, 9);
    expect([...m.values()].flat().every((p) => p.outer.length >= 4)).toBe(true);
    expect(findRooms([...m.values()].flat())).toHaveLength(0);
  });
  it('a very sharp corner is squared instead of growing a long point', () => {
    const m = wallFootprints([line('a', 0, 0, 5, 0), line('b', 0, 0, 5, 0.3)]);
    expect(Math.min(...[...m.values()].flat().flatMap((p) => p.outer.map((q) => q[0])))).toBeGreaterThan(-0.7);
  });
  it('walls of different storeys do not join', () => {
    const m = wallFootprints([line('low', 0, 0, 5, 0, 0.2, 0, 3), line('high', 5, 0, 5, 4, 0.2, 3, 6)]);
    expect(area(m.get('low')!)).toBeCloseTo(1, 9);
  });
  it('a wall with no length gives nothing', () => expect(wallFootprints([line('z', 1, 1, 1, 1)]).size).toBe(0));
});

const TYPES: OpeningType[] = [
  { id: 'd', name: 'P1', kind: 'door', width: 0.9, height: 2.05, sill: 0, leaves: 1, operation: 'swing' },
  { id: 'v', name: 'V1', kind: 'window', width: 1.5, height: 1.1, sill: 1, leaves: 2, operation: 'sliding' },
];
const open = (id: string, typeId: string, at: number, sill?: number): ArchOpening => ({ id, typeId, at, ...(sill !== undefined ? { sill } : {}) });

describe('openings', () => {
  const w = line('w', 0, 0, 6, 0, 0.2);
  it('take their exact volume out of the wall', () => {
    const boxes = [open('1', 'd', 1), open('2', 'v', 4)].map((o) => openingBox(w, o, TYPES)!);
    const v = volumeOf(prismsOf(wallLayers(w, wallFootprints([w]).get('w')!, boxes)));
    expect(v).toBeCloseTo(0.2 * (6 * 3 - 0.9 * 2.05 - 1.5 * 1.1), 9);
  });
  it('one above another are both taken out', () => {
    const boxes = [open('1', 'v', 3, 0.2), open('2', 'v', 3.3, 1.6)].map((o) => openingBox(w, o, TYPES)!);
    expect(volumeOf(prismsOf(wallLayers(w, wallFootprints([w]).get('w')!, boxes)))).toBeCloseTo(0.2 * (18 - 2 * 1.65), 9);
  });
  it('in a mitred corner they take only the wall that is there', () => {
    const walls = box(6, 4, 0.2), fp = wallFootprints(walls);
    const full = volumeOf(prismsOf(wallLayers(walls[0]!, fp.get('s')!, [])));
    const cut = volumeOf(prismsOf(wallLayers(walls[0]!, fp.get('s')!, [openingBox(walls[0]!, open('1', 'd', 0.45), TYPES)!])));
    expect(full - cut).toBeGreaterThan(0);
    expect(full - cut).toBeLessThanOrEqual(0.9 * 2.05 * 0.2 + 1e-9);
  });
  it('are refused where they cannot stand', () => {
    expect(openingProblem(w, open('1', 'd', 0.2), [], TYPES)).toBe('outside');
    expect(openingProblem(w, open('1', 'v', 3, 2), [], TYPES)).toBe('tooHigh');
    expect(openingProblem(w, open('1', 'd', 3), [open('2', 'v', 3.5)], TYPES)).toBe('overlap');
    expect(openingProblem(w, open('1', 'd', 3), [open('1', 'd', 3)], TYPES)).toBeNull();
    expect(openingProblem(w, open('1', 'x', 3), [], TYPES)).toBe('noType');
  });
});

describe('rooms', () => {
  it('are measured to the faces of their walls', () => {
    const rooms = findRooms([...wallFootprints([...box(6, 4, 0.2), line('mid', 2, 0, 2, 4, 0.1)]).values()].flat());
    expect(rooms.map((r) => r.area)).toEqual([expect.closeTo((6 - 0.1 - 2.05) * 3.8, 6), expect.closeTo((1.95 - 0.1) * 3.8, 6)]);
  });
  it('leave out a column standing free inside', () => {
    const column: PlanPolygon = { outer: [[3, 2], [3.4, 2], [3.4, 2.4], [3, 2.4]], holes: [] };
    const [r] = findRooms([...[...wallFootprints(box(6, 4, 0.2)).values()].flat(), column]);
    expect(r!.area).toBeCloseTo(5.8 * 3.8 - 0.16, 6);
    expect(r!.holes).toHaveLength(1);
  });
  it('a separator parts an open space in two and takes practically no area', () => {
    const rooms = findRooms([...[...wallFootprints(box(6, 4, 0.2)).values()].flat(), separatorStrip({ x: 3, y: 0 }, { x: 3, y: 4 })]);
    expect(rooms).toHaveLength(2);
    expect(rooms[0]!.area + rooms[1]!.area).toBeCloseTo(5.8 * 3.8, 1);
  });
  it('an open ring of walls holds no room', () => expect(findRooms([...wallFootprints(box(6, 4, 0.2).slice(0, 3)).values()].flat())).toHaveLength(0));
  it('the inner point of an L lies inside it', () => {
    const L: PlanPolygon = { outer: [[0, 0], [10, 0], [10, 1], [1, 1], [1, 10], [0, 10]], holes: [] };
    expect(roomAt([{ polygon: L, area: 0, outline: [], holes: [] }], innerPoint(L))).toBeDefined();
  });
});

const rect = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }];
const slopeCos = Math.cos(Math.PI / 6), slopeTan = Math.tan(Math.PI / 6);

describe('roofs', () => {
  it('a hip roof covers its plan once and peaks where its planes meet', () => {
    const m = roofMeasure(rect, [30, 30, 30, 30]);
    expect(m.plan).toBeCloseTo(60, 9);
    expect(m.surface).toBeCloseTo(60 / slopeCos, 9);
    expect(m.ridge).toBeCloseTo(3 * slopeTan, 9);
    expect(roofFaces(rect, [30, 30, 30, 30]).map((f) => f.plan.length)).toEqual([4, 3, 4, 3]);
  });
  it('a gable has two planes and a flat roof one', () => {
    expect(roofFaces(rect, [30, 0, 30, 0])).toHaveLength(2);
    expect(roofMeasure(rect, [30, 0, 30, 0]).ridge).toBeCloseTo(3 * slopeTan, 9);
    expect(roofMeasure(rect, [0, 0, 0, 0])).toEqual({ plan: 60, surface: 60, ridge: 0 });
  });
  it('unequal slopes move the ridge to where the two planes are level', () => {
    const m = roofMeasure(rect, [45, 0, 30, 0]);
    expect(m.ridge).toBeCloseTo((6 * slopeTan) / (1 + slopeTan), 9);
  });
  it('the volume is the sloping area by the thickness', () => {
    expect(volumeOf(roofSolids(rect, [30, 30, 30, 30], 3, 0.2))).toBeCloseTo((60 / slopeCos) * 0.2, 9);
    expect(volumeOf(roofSolids([...rect].reverse(), [30, 30, 30, 30], 3, 0.2))).toBeCloseTo((60 / slopeCos) * 0.2, 9);
  });
  it('an outline with a re-entrant corner is refused, never approximated', () => {
    const L = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 6 }, { x: 0, y: 6 }];
    expect(roofProblem(L, [30, 30, 30, 30, 30, 30])).toBe('notConvex');
    expect(roofFaces(L, [30, 30, 30, 30, 30, 30])).toEqual([]);
    expect(roofProblem(rect, [30])).toBe('slope');
    expect(roofProblem(rect, [90, 0, 0, 0])).toBe('slope');
  });
  it('the profile over a gable wall is its triangle', () => {
    expect(roofProfile(rect, [30, 0, 30, 0], { x: 0, y: 0 }, { x: 0, y: 6 })).toEqual([{ s: 0, h: 0 }, { s: 3, h: expect.closeTo(3 * slopeTan, 9) }, { s: 6, h: expect.closeTo(0, 9) }]);
    expect(roofProfile(rect, [30, 0, 30, 0], { x: 20, y: 0 }, { x: 20, y: 6 })).toBeNull();
  });
});

describe('outlines', () => {
  const total = (es: Array<[number[], number[]]>) => es.reduce((s, [a, b]) => s + Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!), 0);
  const wall = prism({ outer: [[0, 0], [6, 0], [6, 0.2], [0, 0.2]], holes: [] }, 0, 3);
  const over = (x0: number, x1: number, y1 = 0.2): Solid => ({ base: [[x0, 0, 3], [x1, 0, 3], [(x0 + x1) / 2, 0, 4.5]], holes: [], extrude: [0, y1, 0] });

  it('a gable over its wall is one face: no line between them, and every true edge stays', () => {
    const es = outlineOf([wall, over(0, 6)]);
    expect(es.filter(([a, b]) => Math.abs(a[2] - 3) < 1e-9 && Math.abs(b[2] - 3) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9)).toEqual([]);
    expect(total(es)).toBeCloseTo(2 * (6 + 3 + 3) + 2 * 2 * Math.hypot(3, 1.5) + 5 * 0.2, 6);
  });
  it('a gable narrower than the wall keeps the ledge at its sides, and a thinner one the whole ledge behind it', () => {
    const flat = (es: ReturnType<typeof outlineOf>, y: number) => total(es.filter(([a, b]) => [a, b].every((p) => Math.abs(p[2] - 3) < 1e-9 && Math.abs(p[1] - y) < 1e-9)));
    expect(flat(outlineOf([wall, over(1, 5)]), 0)).toBeCloseTo(2, 6);
    const thin = outlineOf([wall, over(0, 6, 0.1)]);
    expect([flat(thin, 0), flat(thin, 0.1), flat(thin, 0.2)]).toEqual([0, 6, 6].map((v) => expect.closeTo(v, 6)));
  });
  it('in 3D the top of the wall goes where the gable rests, and the ledge beside it stays', () => {
    const top = (x: Solid[]) => drawnSurface(x).caps.filter((c) => c.up).reduce((s, c) => s + polygonArea(c.polygon), 0);
    expect(top([wall, over(0, 6)])).toBeCloseTo(0, 6);
    expect(top([wall, over(1, 5)])).toBeCloseTo(2 * 0.2, 4);
    expect(top([wall])).toBeCloseTo(6 * 0.2, 6);
  });
  it('a body that leans keeps its edges, whatever way its ring turns', () => {
    const one: Solid = { base: [[0, 0, 0], [0, 2, 1], [0, 2, 1.2], [0, 0, 0.2]], holes: [], extrude: [5, 0, 0] }, two: Solid = { ...one, base: [[5, 0, 0], [5, 0, 0.2], [5, 2, 1.2], [5, 2, 1]] };
    expect(total(outlineOf([one, two]))).toBeCloseTo(4 * 10 + 2 * (2 * Math.hypot(2, 1) + 0.4), 6);
  });
});

describe('solids', () => {
  const cube = prism({ outer: [[0, 0], [2, 0], [2, 1], [0, 1]], holes: [[[0.5, 0.25], [0.5, 0.75], [1, 0.75], [1, 0.25]]] }, 1, 4);
  const across: ViewPlane = { o: [0.75, 0, 0], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] };
  it('volume counts the holes', () => expect(solidVolume(cube)).toBeCloseTo((2 - 0.25) * 3, 9));
  it('a vertical cut through the hole gives two pieces of the right area', () => {
    const c = cutSolid(cube, across);
    expect(c).toHaveLength(2);
    expect(area(c)).toBeCloseTo(0.5 * 3, 9);
  });
  it('a plan cut keeps the hole', () => {
    const c = cutSolid(cube, { o: [0, 0, 2], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] });
    expect(area(c)).toBeCloseTo(1.75, 9);
    expect(cutSolid(cube, { o: [0, 0, 5], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] })).toEqual([]);
  });
  it('the area of the cuts integrates to the volume of a slanted solid', () => {
    const flight: Solid = { base: [[0, 0, 0], [4, 0, 2], [4, 0, 2.3], [0, 0, 0.3]], holes: [], extrude: [0, 1.2, 0] };
    let v = 0;
    const n = 400;
    for (let i = 0; i < n; i++) v += area(cutSolid(flight, { ...across, o: [(4 * (i + 0.5)) / n, 0, 0] })) * (4 / n);
    expect(v).toBeCloseTo(solidVolume(flight), 6);
  });
  it('shows only the faces turned to the viewer and within reach', () => {
    const faces = seenFaces(cube, { ...across, o: [-1, 0, 0] }, 10);
    expect(faces.map((f) => f.near).sort()).toEqual([1, 2]);
    expect(seenFaces(cube, { ...across, o: [-1, 0, 0] }, 0.5)).toEqual([]);
    expect(seenFaces(cube, { ...across, o: [3, 0, 0] }, 10)).toEqual([]);
  });
  it('taking out a beam and a column leaves the rest exactly', () => {
    const wall = [{ z0: 0, z1: 3, polygons: [{ outer: [[0, 0], [5, 0], [5, 0.2], [0, 0.2]] as Array<[number, number]>, holes: [] }] }];
    const beam = { polygon: { outer: [[-1, -0.1], [6, -0.1], [6, 0.3], [-1, 0.3]] as Array<[number, number]>, holes: [] }, z0: 2.5, z1: 3 };
    const column = { polygon: { outer: [[2, -0.1], [2.4, -0.1], [2.4, 0.3], [2, 0.3]] as Array<[number, number]>, holes: [] }, z0: 0, z1: 3 };
    expect(volumeOf(prismsOf(withoutPrisms(wall, [beam, column], planDifference)))).toBeCloseTo((5 - 0.4) * 0.2 * 2.5, 9);
  });
  it('draws no line across a wall where its layers meet, and all of the window', () => {
    const w = line('w', 0, 0, 6, 0, 0.2), layers = wallLayers(w, wallFootprints([w]).get('w')!, [openingBox(w, open('1', 'v', 3), TYPES)!]);
    const edges = bodyEdges(bodySurface(prismsOf(layers))), flat = (z: number) => edges.filter(([a, b]) => Math.abs(a[2] - z) < 1e-9 && Math.abs(b[2] - z) < 1e-9).reduce((s, [a, b]) => s + Math.hypot(a[0] - b[0], a[1] - b[1]), 0);
    expect(flat(0)).toBeCloseTo(12.4, 6);
    expect(flat(1)).toBeCloseTo(2 * (1.5 + 0.2), 6);
    expect(flat(2.1)).toBeCloseTo(2 * (1.5 + 0.2), 6);
  });
  it('joins what was cut for no reason, and only that', () => {
    const sq = (x: number): PlanPolygon => ({ outer: [[x, 0], [x + 1, 0], [x + 1, 1], [x, 1]], holes: [] });
    const cuts = [prism(sq(0), 0, 1), prism(sq(0), 1, 2), prism(sq(1), 0, 1), prism(sq(1), 1, 2), prism(sq(0), 2, 3)];
    const joined = tidySolids(cuts);
    expect(joined).toHaveLength(2);
    expect(volumeOf(joined)).toBeCloseTo(volumeOf(cuts), 9);
  });
  it('reads back a prism and refuses what is not one', () => {
    expect(asPrism(cube)).toMatchObject({ z0: 1, z1: 4 });
    expect(asPrism({ base: [[0, 0, 0], [1, 0, 1], [1, 1, 1]], holes: [], extrude: [0, 0, 1] })).toBeNull();
  });
});
