import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { physicalGroups } from '../../../store/physical';
import { columnsAtLevel, footprintAt, footprintFromCorners, placeBeamOnPlan, placeColumnOnPlan, resizeColumnPiece } from '../draw-on-plan';
import { isWallShape, polylineWalls, wallFromFootprint } from '../column-or-wall';
import { compositeProperties, compositeSection, profileOutline, sectionForProfile } from '../catalogue-section';
import { columnPieces, copyColumnFrom, renumberColumns, setColumnBase, setColumnRange } from '../column-range';
import { hasDiaphragm, setDiaphragm, setStoreyLoad, storeyLoad } from '../storey-loads';
import { buildingIssues } from '../review';
import { analysisBlockMessage } from '../../../store/analysis-blocks';
import { placeSlabOnPlan } from '../slab-on-plan';
import { addUnderlays } from '../../../store/underlays';
import { declare } from '../declare';
import type { Level } from '../../grid';
import { splitAtNodes } from '../../edit/cut-members';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }, { id: 'N2', name: 'P2', z: 6 }];
const column = (x: number, y: number, from = 'N0', to = 'N1') =>
  placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: from, levelTo: to, materialId: 1, fixBase: true });

describe('column or wall', () => {
  it('is a wall when its side is more than five times its thickness', () => {
    expect(isWallShape({ b: 0.3, h: 0.3 })).toBe(false);
    expect(isWallShape({ b: 1.5, h: 0.3 })).toBe(false);
    expect(isWallShape({ b: 1.51, h: 0.3 })).toBe(true);
    expect(isWallShape({ b: 0.2, h: 2.4 })).toBe(true);
  });

  it('a long rectangle gives its wall along the long side, as thick as the short one', () => {
    const w = wallFromFootprint(footprintFromCorners({ x: 0, y: 1 }, { x: 0.2, y: 4 }));
    expect([w.a, w.b].map((p) => [+p.x.toFixed(9), +p.y.toFixed(9)])).toEqual([[0.1, 1], [0.1, 4]]);
    expect(w.thickness).toBeCloseTo(0.2, 9);
  });

  it('a polyline gives one wall a side, moved to a face, meeting at the corners', () => {
    const ws = polylineWalls([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }], 0.2, 1);
    expect(ws).toHaveLength(2);
    expect(ws[0]!.a.y).toBeCloseTo(0.1, 9);
    expect(ws[0]!.b.x).toBeCloseTo(3.9, 9);
    expect(ws[1]!.a.x).toBeCloseTo(3.9, 9);
    expect(ws[1]!.a.y).toBeCloseTo(0.1, 9);
  });
});

describe('catalogue and composite sections', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('a catalogue profile becomes one model section, taken again the next time', () => {
    const a = sectionForProfile('HEB 200'), b = sectionForProfile('HEB 200');
    expect(a).not.toBeNull();
    expect(b).toBe(a);
    expect(modelStore.sections.get(a!)!.shape).toMatch(/[IH]/);
    expect(sectionForProfile('XYZ 1')).toBeNull();
  });

  it('an I profile is outlined as an I, centred', () => {
    const o = profileOutline('HEB 200')!;
    expect(o).toHaveLength(12);
    const xs = o.map((p) => p[0]), ys = o.map((p) => p[1]);
    expect(Math.max(...xs) + Math.min(...xs)).toBeCloseTo(0, 9);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.2, 3);
  });

  it('an encased column is the concrete less the hole plus n times the steel, and must enclose its profile', () => {
    const c = { id: -1 };
    const k = compositeProperties({ kind: 'encasedRect', profile: 'HEB 160', b: 0.4, h: 0.4, concreteId: c.id })!;
    const steel = compositeProperties({ kind: 'encasedRect', profile: 'HEB 160', b: 0.4, h: 0.4, concreteId: c.id })!.steel;
    expect(k.a).toBeCloseTo(0.16 - steel.a + k.n * steel.a, 9);
    expect(compositeProperties({ kind: 'encasedRect', profile: 'HEB 160', b: 0.18, h: 0.18, concreteId: c.id })).toBeNull();
    const id = compositeSection({ kind: 'encasedRect', profile: 'HEB 160', b: 0.4, h: 0.4, concreteId: c.id })!;
    expect(modelStore.sections.get(id)!.composite).toEqual({ kind: 'encasedRect', profile: 'HEB 160', concreteId: c.id });
    expect(compositeSection({ kind: 'encasedRect', profile: 'HEB 160', b: 0.4, h: 0.4, concreteId: c.id })).toBe(id);
  });

  it('the same outline and profile in another concrete is another section, with that concrete\'s stiffness', () => {
    const soft = modelStore.addMaterial({ name: 'H-20', e: 20000, nu: 0.2, rho: 25, fc: 20 } as never);
    const stiff = modelStore.addMaterial({ name: 'H-40', e: 35000, nu: 0.2, rho: 25, fc: 40 } as never);
    const a = compositeSection({ kind: 'encasedRect', profile: 'HEB 160', b: 0.4, h: 0.4, concreteId: soft })!;
    const b = compositeSection({ kind: 'encasedRect', profile: 'HEB 160', b: 0.4, h: 0.4, concreteId: stiff })!;
    expect(b).not.toBe(a);
    expect(modelStore.sections.get(b)!.a).not.toBeCloseTo(modelStore.sections.get(a)!.a, 6);
  });
});

describe('a column\'s span changed from the list', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('a column cut between two levels (a landing\'s beam frames in there) keeps both halves, and grows with no piece twice', () => {
    const g = column(0, 0).groupId!;
    expect(setColumnRange(g, 'N0', 'N1')).toBe(true);
    const e = modelStore.elements.get(columnPieces(g, levels)[0]!.id)!;
    const mid = modelStore.addNode(0, 0, 1.4);
    splitAtNodes([e.id], [mid]);
    expect(columnPieces(g, levels).map((p) => [p.lo, p.hi])).toEqual([[0, 1], [0, 1]]);
    expect(setColumnRange(g, 'N0', 'N2')).toBe(true);
    const pieces = columnPieces(g, levels);
    expect(pieces.map((p) => [p.lo, p.hi])).toEqual([[0, 1], [0, 1], [1, 2]]);
    const vertical = [...modelStore.elements.values()].filter((x) => { const a = modelStore.nodes.get(x.nodeI)!, b = modelStore.nodes.get(x.nodeJ)!; return Math.hypot(a.x - b.x, a.y - b.y) < 1e-6; });
    expect(vertical, 'no piece from the floor to P1 beside the two halves').toHaveLength(3);
  });

  it('reaches the storeys it is given with pieces like its own, and leaves those it is taken from, in one step', () => {
    const r = column(0, 0);
    const g = r.groupId!;
    expect(setColumnRange(g, 'N0', 'N2')).toBe(true);
    let pieces = columnPieces(g, levels);
    expect(pieces.map((p) => [p.lo, p.hi])).toEqual([[0, 1], [1, 2]]);
    const [a, b] = pieces.map((p) => modelStore.elements.get(p.id)!);
    expect(b!.sectionId).toBe(a!.sectionId);
    expect(physicalGroups().find((x) => x.id === g)!.physical).toMatchObject({ levelFrom: 'N0', levelTo: 'N2' });

    expect(setColumnRange(g, 'N1', 'N2')).toBe(true);
    pieces = columnPieces(g, levels);
    expect(pieces.map((p) => [p.lo, p.hi])).toEqual([[1, 2]]);
    expect([...modelStore.supports.values()].length, 'the base it left goes with its support').toBe(0);
    historyStore.undo();
    expect(columnPieces(g, levels)).toHaveLength(2);
  });

  it('grown from a column placed by a corner, its new piece stands on the old one\'s node with the same offset', () => {
    const r = placeColumnOnPlan({ footprint: footprintAt({ x: 0, y: 0 }, 0.4, 0.3, 0, [-1, -1]), fixedPoint: [-1, -1], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
    const g = r.groupId!;
    expect(setColumnRange(g, 'N0', 'N2')).toBe(true);
    const [a, b] = columnPieces(g, levels).map((p) => modelStore.elements.get(p.id)!);
    const topOfA = [a!.nodeI, a!.nodeJ].find((n) => modelStore.nodes.get(n)!.z === 3)!;
    expect([b!.nodeI, b!.nodeJ], 'the two pieces share their node').toContain(topOfA);
    const offA = a!.offset?.frame === 'global' ? a!.offset.i : undefined, offB = b!.offset?.frame === 'global' ? b!.offset.i : undefined;
    expect(offB).toEqual(offA);
  });

  it('shortened from below where a beam meets its base, leaves the beam and takes the support away', () => {
    const g = column(0, 0, 'N0', 'N2').groupId!;
    const base = columnPieces(g, levels).map((p) => modelStore.elements.get(p.id)!).flatMap((e) => [e.nodeI, e.nodeJ]).find((n) => (modelStore.nodes.get(n)!.z ?? 0) === 0)!;
    modelStore.addElement(base, modelStore.addNode(6, 0, 0));
    expect([...modelStore.supports.values()].some((s) => s.nodeId === base)).toBe(true);
    expect(setColumnRange(g, 'N1', 'N2')).toBe(true);
    expect(modelStore.nodes.has(base), 'the beam keeps its node').toBe(true);
    expect([...modelStore.supports.values()].some((s) => s.nodeId === base), 'no support where the column no longer stands').toBe(false);
  });

  it('shortened from above, keeps a node a slab\'s outline still holds', () => {
    const g = column(0, 0, 'N0', 'N2').groupId!;
    const top = columnPieces(g, levels).map((p) => modelStore.elements.get(p.id)!).flatMap((e) => [e.nodeI, e.nodeJ]).find((n) => modelStore.nodes.get(n)!.z === 6)!;
    modelStore.addGroup('L1', 'physicalMember', { nodes: [top] }, { origin: 'user', data: { kind: 'slab', provenance: 'declared' } });
    expect(setColumnRange(g, 'N0', 'N1')).toBe(true);
    expect(modelStore.nodes.has(top)).toBe(true);
  });

  it('refuses a span that does not rise', () => {
    const g = column(0, 0).groupId!;
    expect(setColumnRange(g, 'N1', 'N1')).toBe(false);
    expect(setColumnRange(g, 'N2', 'N0')).toBe(false);
  });
});

describe('a storey\'s floor loads and diaphragm, from the table', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('states a dead and a live load on the storey, replaces them, and removes one with 0', () => {
    const p1 = levels[1]!;
    expect(setStoreyLoad(p1, 'dead', 2)).toBe(true);
    expect(setStoreyLoad(p1, 'live', 3)).toBe(true);
    expect([storeyLoad(p1, 'dead'), storeyLoad(p1, 'live')]).toEqual([2, 3]);
    setStoreyLoad(p1, 'dead', 2.5);
    expect(storeyLoad(p1, 'dead')).toBe(2.5);
    expect([...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad')).toHaveLength(2);
    setStoreyLoad(p1, 'live', 0);
    expect(storeyLoad(p1, 'live')).toBeNull();
  });

  it('ties the storey\'s nodes and unties them', () => {
    column(0, 0); column(6, 0); column(6, 5); column(0, 5);
    const p1 = levels[1]!;
    setDiaphragm(p1, true);
    expect(hasDiaphragm(p1)).toBe(true);
    setDiaphragm(p1, false);
    expect(hasDiaphragm(p1)).toBe(false);
  });
});

describe('a column drawn on one below', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('continues it: one more span with its name, up to the new level', () => {
    column(0, 0, 'N0', 'N1');
    column(0, 0, 'N1', 'N2');
    const cols = [...modelStore.model.groups.values()].filter((g) => (g.data as { kind?: string } | undefined)?.kind === 'column');
    expect(cols).toHaveLength(1);
    expect((cols[0]!.data as { levelTo?: string }).levelTo).toBe('N2');
    expect(cols[0]!.members.elements).toHaveLength(2);
    column(5, 0, 'N1', 'N2');
    expect([...modelStore.model.groups.values()].filter((g) => (g.data as { kind?: string } | undefined)?.kind === 'column')).toHaveLength(2);
  });
});

describe('the column list', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });
  const cols = () => [...modelStore.model.groups.values()].filter((g) => (g.data as { kind?: string } | undefined)?.kind === 'column');

  it('grows a piece from its fixed point: the corner stays where it was, in one undo step', () => {
    const r = placeColumnOnPlan({ footprint: footprintAt({ x: 0, y: 0 }, 0.3, 0.3, 0, [-1, -1]), fixedPoint: [-1, -1], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
    const id = r.bars[0]!;
    expect(resizeColumnPiece(id, 0.5, 0.4, [-1, -1])).toBe(true);
    const f = columnsAtLevel(3).find((c) => c.element === id)!.footprint;
    expect([f.b, f.h].sort()).toEqual([0.4, 0.5]);
    const corner = { x: f.center.x - (f.u.x * f.b + f.v.x * f.h) / 2, y: f.center.y - (f.u.y * f.b + f.v.y * f.h) / 2 };
    expect(corner.x).toBeCloseTo(0, 6);
    expect(corner.y).toBeCloseTo(0, 6);
    historyStore.undo();
    expect(columnsAtLevel(3).find((c) => c.element === id)!.footprint.b).toBeCloseTo(0.3, 6);
  });

  it('fixes and frees a base, copies another column storey by storey, and renumbers in the order picked', () => {
    column(0, 0, 'N0', 'N2'); column(5, 0, 'N0', 'N2'); column(10, 0, 'N0', 'N2');
    const [c1, c2, c3] = cols().sort((a, b) => a.name.localeCompare(b.name));
    expect(setColumnBase(c1!.id, false)).toBe(true);
    expect(modelStore.supports.size).toBe(2);
    setColumnBase(c1!.id, true);
    expect(modelStore.supports.size).toBe(3);
    const piece = columnPieces(c2!.id)[1]!.id;
    resizeColumnPiece(piece, 0.6, 0.6, [0, 0]);
    expect(copyColumnFrom(c3!.id, c2!.id, (id, b, h) => resizeColumnPiece(id, b, h, [0, 0]))).toBe(2);
    const top3 = modelStore.elements.get(columnPieces(c3!.id)[1]!.id)!;
    expect(modelStore.sections.get(top3.sectionId)!.b).toBeCloseTo(0.6, 6);
    renumberColumns([c3!.id, c1!.id]);
    expect([c3, c1, c2].map((g) => modelStore.model.groups.get(g!.id)!.name)).toEqual(['C1', 'C2', 'C3']);
  });
});

describe('the review', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('lists a beam end on nothing and a column that stands on nothing, by storey', () => {
    column(0, 0);
    placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeColumnOnPlan({ footprint: footprintAt({ x: 8, y: 0 }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1 });
    const kinds = buildingIssues().map((i) => [i.kind, i.level?.id]);
    expect(kinds).toContainEqual(['beamFreeEnd', 'N1']);
    expect(kinds).toContainEqual(['columnOnNothing', 'N1']);
  });

  it('lists a panel closed by beams with no slab, beams that overlap and beams that nearly meet', () => {
    for (const [x, y] of [[0, 0], [5, 0], [5, 4], [0, 4]] as const) column(x, y);
    const beam = (a: [number, number], b: [number, number]) => placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    beam([0, 0], [5, 0]); beam([5, 0], [5, 4]); beam([5, 4], [0, 4]); beam([0, 4], [0, 0]);
    expect(buildingIssues().map((i) => i.kind)).toContain('panelWithoutSlab');
    const bare = (x0: number, x1: number, y: number) => {
      const e = modelStore.addElement(modelStore.addNode(x0, y, 3), modelStore.addNode(x1, y, 3));
      declare(`B${x0}-${y}`, { elements: [e] }, { kind: 'beam', provenance: 'declared', levelFrom: 'N1', levelTo: 'N1' });
    };
    bare(7, 9, 0); bare(9.2, 11, 0);
    bare(7, 10, 2); bare(9, 12, 2);
    const kinds = buildingIssues().map((i) => i.kind);
    expect(kinds).toContain('beamNearlyMeets');
    expect(kinds).toContain('beamOverlap');
  });

  it('lists a column off its storey\'s template', () => {
    addUnderlays([{ id: 'u', name: 'PB', levelId: 'N0', z: 0, segments: [0, 0, 5, 0, 5, 0, 5, 4], dx: 0, dy: 0, rotationDeg: 0, visible: true }]);
    column(2, 2);
    expect(buildingIssues().map((i) => i.kind)).not.toContain('outsideTemplate');
    column(20, 2);
    expect(buildingIssues().filter((i) => i.kind === 'outsideTemplate')).toHaveLength(1);
  });

  it('a slab still to define is listed and stops the analysis until it gets a type', () => {
    for (const [x, y] of [[0, 0], [5, 0], [5, 4], [0, 4]] as const) column(x, y);
    const r = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }], level: levels[1]!, thickness: 0.15, materialId: 1, typology: 'pending' });
    expect(buildingIssues().map((i) => i.kind)).toContain('slabPending');
    expect(analysisBlockMessage()).toBeTruthy();
    const g = modelStore.model.groups.get(r.groupId!)!;
    modelStore.setGroupData(g.id, { ...(g.data ?? {}), typology: 'solid' });
    expect(analysisBlockMessage()).toBeNull();
  });
});
