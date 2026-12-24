import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { layoutCirculation, MIN_RISERS, type CirculationSpec } from '../circulation';
import { deleteCirculation, placeCirculation, placeCirculationAsLoads } from '../circulation-on-plan';
import { panelAround, panelsAt } from '../slab-panels';
import { placeSlabOnPlan } from '../slab-on-plan';
import { deleteBoundary, placeBoundaryOnPlan } from '../boundary-on-plan';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { ribbedGeometry, ribbedModel, seatSlabSystem, DEFAULT_RIBS } from '../slab-systems';
import { ribSystem, ribWeight, RIB_GROUP_KIND } from '../slab-ribs';
import { ribbedProperties } from '../../../engine/design/slabs/ribbed';
import { physicalPlates, planPlateMesh, preparePlatesForAnalysis } from '../../../store/physical-plates';
import { beamAxisZ } from '../typology-defaults';
import type { Level } from '../../grid';
import { liveCaseId } from '../../../store/use-zones';
import type { AnalysisResults3D } from '../../../engine/types-3d';

const base: CirculationSpec = { path: [{ x: 0, y: 0 }, { x: 4.5, y: 0 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };

describe('a stair laid out along its walking line', () => {
  it('shares the rise in equal risers near the target, and the run in treads', () => {
    const l = layoutCirculation(base);
    expect(l.risers).toBe(17);
    const f = l.flights[0]!;
    expect(f.riser).toBeCloseTo(3 / 17, 9);
    expect(f.tread).toBeCloseTo(4.5 / 16, 9);
    expect(f.zB).toBeCloseTo(3, 9);
    expect(l.issues).toEqual([]);
  });

  it('turns at a landing, each flight taking risers by its length, and lands on the head level', () => {
    const l = layoutCirculation({ ...base, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }] });
    expect(l.landings).toHaveLength(1);
    expect(l.flights.map((f) => f.risers).reduce((a, b) => a! + b!, 0)).toBe(l.risers);
    expect(l.flights[1]!.zB).toBeCloseTo(3, 9);
    expect(l.landings[0]!.z).toBeCloseTo(l.flights[0]!.zB, 9);
  });

  it('keeps a hand-set flight, and a special first riser for the finishes', () => {
    const l = layoutCirculation({ ...base, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }], risers: { 0: 6 }, firstRiser: 0.15 });
    expect(l.flights[0]!.risers).toBe(6);
    expect(l.flights[1]!.zB).toBeCloseTo(3, 9);
  });

  it('a single flight with fewer risers set by hand still reaches the head level', () => {
    const l = layoutCirculation({ ...base, risers: { 0: 15 } });
    expect(l.flights[0]!.risers).toBe(15);
    expect(l.risers).toBe(15);
    expect(l.flights[0]!.zB).toBeCloseTo(3, 9);
  });

  it('many short flights, each kept to one riser at least, still land on the head level', () => {
    const path = [{ x: 0, y: 0 }, { x: 0.3, y: 0 }, { x: 0.3, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.6, y: 0.6 }];
    const l = layoutCirculation({ ...base, path, zTo: 0.35 });
    expect(l.flights.map((f) => f.risers).reduce((a, b) => a! + b!, 0)).toBe(l.risers);
    expect(l.flights[l.flights.length - 1]!.zB).toBeCloseTo(0.35, 9);
  });

  it('a ramp alone takes the slope of the rise over its length, and says when it is too steep', () => {
    const l = layoutCirculation({ ...base, kinds: ['ramp'], path: [{ x: 0, y: 0 }, { x: 20, y: 0 }], zTo: 1 });
    expect(l.flights[0]!.slope).toBeCloseTo(0.05, 9);
    expect(l.issues).toEqual([]);
    const steep = layoutCirculation({ ...base, kinds: ['ramp'], path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], zTo: 1 });
    expect(steep.issues.map((i) => i.kind)).toContain('slopeSteep');
  });

  it('a U drawn by its walking line crosses at the turn on one landing, not on a flight too short to be one', () => {
    const l = layoutCirculation({ ...base, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }, { x: 0, y: 2 }] });
    expect(l.flights.map((f) => f.index)).toEqual([0, 2]);
    expect(l.landings).toHaveLength(1);
    const land = l.landings[0]!;
    expect(land.parts).toHaveLength(3);
    expect(land.run).toBeCloseTo(2 + 1.2, 9);
    const xs = land.corners.map((p) => p.x), ys = land.corners.map((p) => p.y);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([2.4, 3.6, -0.6, 2.6].map((v) => expect.closeTo(v, 9)));
    expect(l.flights[0]!.zB).toBeCloseTo(land.z, 9);
    expect(l.flights[1]!.zA).toBeCloseTo(land.z, 9);
    expect(l.flights.reduce((t, f) => t + f.risers!, 0)).toBe(l.risers);
    expect(l.flights[1]!.zB).toBeCloseTo(3, 9);
    expect(MIN_RISERS).toBe(3);
    const long = layoutCirculation({ ...base, zTo: 4.5, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }, { x: 0, y: 3 }] });
    expect(long.flights, 'a middle side long enough keeps its flight').toHaveLength(3);
    const oblique = layoutCirculation({ ...base, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3.5, y: 2 }, { x: 0, y: 2 }] });
    expect(oblique.flights, 'only between square turns').toHaveLength(3);
  });

  it('a landing deeper than the stair is wide reaches as far as asked, the flights still ending where they did on the walking line', () => {
    const u = layoutCirculation({ ...base, landingRun: 1.5, path: [{ x: 0, y: 0 }, { x: 3.75, y: 0 }, { x: 3.75, y: 2 }, { x: 0, y: 2 }] });
    expect(u.flights.map((f) => f.index)).toEqual([0, 2]);
    expect(u.flights[0]!.b.x).toBeCloseTo(3, 9);
    expect(u.flights[1]!.a.x).toBeCloseTo(3, 9);
    const xs = u.landings[0]!.corners.map((p) => p.x), ys = u.landings[0]!.corners.map((p) => p.y);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([3, 4.5, -0.6, 2.6].map((v) => expect.closeTo(v, 9)));
    const inline = layoutCirculation({ ...base, landingRun: 1.6, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }] });
    expect(inline.landings[0]!.run).toBeCloseTo(1.6, 9);
    expect(inline.flights[0]!.b.x).toBeCloseTo(2.2, 9);
    expect(inline.flights[1]!.a.x).toBeCloseTo(3.8, 9);
    const turn = layoutCirculation({ ...base, landingRun: 1.6, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }] });
    expect(turn.flights[0]!.b.x).toBeCloseTo(2.2, 9);
    expect(turn.flights[1]!.a.y, 'the flight leaving square to it starts past half the stair\'s width').toBeCloseTo(0.6, 9);
    expect(layoutCirculation({ ...base, landingRun: undefined, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }] })).toEqual(layoutCirculation({ ...base, landingRun: 1.2, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }] }));
  });

  it('flags risers too high and treads too short', () => {
    const l = layoutCirculation({ ...base, path: [{ x: 0, y: 0 }, { x: 2, y: 0 }], riserTarget: 0.25 });
    expect(l.issues.map((i) => i.kind)).toEqual(expect.arrayContaining(['riserHigh', 'treadShort']));
  });
});

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

describe('a stair built into the model', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('makes inclined plates and a landing, declares one stair, designs each flight, and undoes in one step', () => {
    const spec = { ...base, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }] };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
    expect(r.created).toBe(1);
    expect(r.quads).toBeGreaterThan(2);
    expect(r.stairs).toHaveLength(2);
    const g = modelStore.model.groups.get(r.groupId!)!;
    expect((g.data as { kind: string }).kind).toBe('stair');
    historyStore.undo();
    expect(modelStore.quads.size).toBe(0);
  });

  it('a U stair is one piece with its half landing: borne at its foot and head, it carries its steps to them', () => {
    const spec = { ...base, path: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }, { x: 0, y: 2 }] };
    const lay = layoutCirculation(spec);
    placeCirculation(spec, lay, { materialId: 1, waist: 0.15 });
    expect(modelStore.quads.size, 'the landing in three plates, sharing nodes with both flights').toBe(lay.flights.reduce((t, f) => t + Math.max(1, Math.round(f.length)), 0) + 3);
    const edge = (z: number, x: number) => [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - z) < 1e-9 && Math.abs(n.x - x) < 1e-9);
    for (const n of [...edge(0, 0), ...edge(3, 0)]) modelStore.addSupport(n.id, 'fixed');
    const r = modelStore.solve3D(false, false, true);
    expect(typeof r, String(r)).not.toBe('string');
    const res = r as AnalysisResults3D;
    const applied = modelStore.model.loads.filter((l) => l.type === 'surface3d').reduce((t, l) => {
      const d = l.data as unknown as { quadId: number; q: number };
      const ns = modelStore.quads.get(d.quadId)!.nodes.map((id) => modelStore.nodes.get(id)!);
      const v = (i: number, j: number) => [ns[j]!.x - ns[i]!.x, ns[j]!.y - ns[i]!.y, (ns[j]!.z ?? 0) - (ns[i]!.z ?? 0)];
      const [a, b] = [v(0, 2), v(1, 3)];
      return t + d.q * Math.hypot(a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!) / 2;
    }, 0);
    expect(applied).toBeGreaterThan(0);
    const up = res.reactions.reduce((t, x) => t + x.fz, 0);
    expect(up).toBeCloseTo(applied, 3);
    const landing = res.displacements.filter((d) => Math.abs((modelStore.nodes.get(d.nodeId)!.z ?? 0) - lay.landings[0]!.z) < 1e-9);
    expect(landing.length).toBeGreaterThanOrEqual(8);
    for (const d of landing) expect(Number.isFinite(d.uz) && Math.abs(d.uz) < 0.05, `landing node ${d.nodeId} held by the flights`).toBe(true);
  });
});

describe('a stair put on its supports as loads', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('puts half of a straight flight\'s weight and live load on the beam at its head, across its width, and deletes them with it', () => {
    placeBeamOnPlan({ a: { x: 4.5, y: -2 }, b: { x: 4.5, y: 2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const lay = layoutCirculation(base);
    const rho = modelStore.materials.get(1)?.rho ?? 25;
    const f = lay.flights[0]!;
    const cos = f.length / Math.hypot(f.length, 3);
    const g = rho * 0.15 / cos + rho * f.riser! / 2;
    const r = placeCirculationAsLoads(base, lay, { materialId: 1, waist: 0.15, live: 3 });
    // The foot stands on the building's lowest level: its reaction goes into the ground, not into the structure.
    expect(r.ends).toEqual([{ on: 'ground', covered: 0 }, { on: 'beam', covered: 1 }]);
    expect(r.supported).toEqual([true, true]);
    expect(r.head).toBeCloseTo((g + 3) * 4.5 / 2, 6);
    const total = modelStore.model.loads.filter((l) => l.type === 'distributed3d').reduce((t, l) => {
      const d = l.data as unknown as { qZI: number; a?: number; b?: number };
      return t - d.qZI * ((d.b ?? 0) - (d.a ?? 0));
    }, 0);
    expect(total).toBeCloseTo(r.head * 1.2, 6);
    expect(deleteCirculation(r.groupId!)).toBe(true);
    expect(modelStore.model.loads.filter((l) => l.type === 'distributed3d')).toHaveLength(0);
  });
});

describe('a stair deleted beside a slab drawn but not yet meshed', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('keeps the slab\'s corner it shared: the node is the slab\'s outline as much as the stair\'s', () => {
    // The flight's head edge runs from (4.5, -0.6) to (4.5, 0.6) at 3 m: the slab's corner is one of its ends.
    const slab = placeSlabOnPlan({ corners: [{ x: 4.5, y: 0.6 }, { x: 8, y: 0.6 }, { x: 8, y: 4 }, { x: 4.5, y: 4 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
    const corners = () => (modelStore.model.groups.get(slab.groupId!)!.members.nodes ?? []).length;
    expect(corners()).toBe(4);
    const r = placeCirculation(base, layoutCirculation(base), { materialId: 1, waist: 0.15 });
    const shared = (modelStore.model.groups.get(slab.groupId!)!.members.nodes ?? []).filter((n) => (modelStore.model.groups.get(r.groupId!)!.members.quads ?? []).some((q) => modelStore.quads.get(q)!.nodes.includes(n)));
    expect(shared.length).toBeGreaterThan(0);
    expect(deleteCirculation(r.groupId!)).toBe(true);
    expect(corners()).toBe(4);
    for (const n of modelStore.model.groups.get(slab.groupId!)!.members.nodes ?? []) expect(modelStore.nodes.has(n)).toBe(true);
  });
});

describe('a stair on its supports beside a second, parallel beam', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('puts its head reaction once, on the beam it lands on', () => {
    placeBeamOnPlan({ a: { x: 4.5, y: -2 }, b: { x: 4.5, y: 2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeBeamOnPlan({ a: { x: 4.9, y: -2 }, b: { x: 4.9, y: 2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const lay = layoutCirculation(base);
    const r = placeCirculationAsLoads(base, lay, { materialId: 1, waist: 0.15, live: 3 });
    const total = modelStore.model.loads.filter((l) => l.type === 'distributed3d').reduce((t, l) => {
      const d = l.data as unknown as { qZI: number; a?: number; b?: number };
      return t - d.qZI * ((d.b ?? 0) - (d.a ?? 0));
    }, 0);
    expect(total, 'the reaction across the stair\'s width, not twice').toBeCloseTo(r.head * 1.2, 6);
  });
});

describe('panels, beams by typology and ribbed slabs', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('finds the panel a click is in, closed by beams', () => {
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    expect(panelsAt(3)).toHaveLength(1);
    const p = panelAround({ x: 2, y: 2 }, 3)!;
    expect(p.map((q) => [q.x, q.y]).sort()).toEqual([[0, 0], [0, 5], [6, 0], [6, 5]]);
    expect(panelAround({ x: 8, y: 2 }, 3)).toBeNull();
  });

  it('closes a panel with a boundary of no stiffness: the slab takes that side as free, and the panel opens again when it goes', () => {
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    expect(panelsAt(3)).toHaveLength(0);
    const bars = modelStore.elements.size;
    const r = placeBoundaryOnPlan({ a: { x: 6, y: 5 }, b: { x: 0, y: 5 }, level: levels[1]!, width: 0 });
    expect(modelStore.elements.size, 'no bars, no stiffness').toBe(bars);
    expect(panelsAt(3)).toHaveLength(1);
    const slab = placeSlabOnPlan({ corners: panelAround({ x: 3, y: 2.5 }, 3)!, level: levels[1]!, thickness: 0.15, materialId: 1 });
    expect(slab.edges.filter((e) => e.support === 'free')).toHaveLength(1);
    historyStore.undo();
    deleteBoundary(r.groupId!);
    expect(panelsAt(3)).toHaveLength(0);
  });

  it('puts a beam\'s axis where its typology says, against the slab\'s top', () => {
    expect(beamAxisZ('dropped', 0.5, 0.15)).toBeCloseTo(-0.25, 9);
    expect(beamAxisZ('flat', 0.15, 0.15)).toBeCloseTo(-0.075, 9);
    expect(beamAxisZ('inverted', 0.5, 0.15)).toBeCloseTo(0.1, 9);
    expect(beamAxisZ('below', 0.4, 0.15)).toBeCloseTo(-0.35, 9);
  });

  it('keeps a ribbed slab\'s topping as its plate, its ribs as members, and its real weight', () => {
    const g = ribbedGeometry('waffle', DEFAULT_RIBS)!;
    const m = ribbedModel(g);
    expect(m.thickness, 'the topping').toBeCloseTo(DEFAULT_RIBS.c, 9);
    const s = ribSystem({ typology: 'waffle', ribs: DEFAULT_RIBS }, 0)!;
    expect(s.angles).toEqual([0, 90]);
    expect(s.h).toBeCloseTo(DEFAULT_RIBS.h - DEFAULT_RIBS.c, 9);
    expect(25 * m.thickness + ribWeight(s, 25) + m.extraWeight, 'the topping, the rib members and the load weigh the slab').toBeCloseTo(ribbedProperties(g).selfWeight, 9);
    expect(ribbedGeometry('solid', DEFAULT_RIBS)).toBeNull();
  });

  it('gives a waffle slab solid drop panels at its columns reaching L/6, thicker shells there, and still meshes again', () => {
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const r = placeSlabOnPlan({ corners: panelAround({ x: 3, y: 2.5 }, 3)!, level: levels[1]!, thickness: 0.15, materialId: 1, typology: 'waffle' });
    seatSlabSystem(r.groupId!, 'waffle', DEFAULT_RIBS, 'x');
    const e = physicalPlates().find((p) => p.id === r.groupId)!;
    expect(e.surface.zones).toHaveLength(4);
    const z0 = e.surface.zones![0]!;
    const xs = z0.outline.map(([x]) => x);
    expect(Math.max(...xs) - Math.min(...xs), 'from the column axis 6/6 = 1 m into the bay').toBeCloseTo(1, 6);
    expect(z0.thickness).toBeCloseTo(DEFAULT_RIBS.h, 6);
    preparePlatesForAnalysis();
    const grp = modelStore.model.groups.get(r.groupId!)!;
    const shells = [...(grp.members.quads ?? []).map((q) => modelStore.quads.get(q)!), ...(grp.members.plates ?? []).map((p) => modelStore.plates.get(p)!)];
    expect(shells.some((q) => Math.abs((q.thickness ?? 0) - DEFAULT_RIBS.h) < 1e-9), 'the shells in the drop panels are solid').toBe(true);
    expect(shells.some((q) => Math.abs((q.thickness ?? 0) - DEFAULT_RIBS.c) < 1e-9), 'the rest is the topping').toBe(true);
    const ribs = [...modelStore.model.groups.values()].find((x) => x.kind === RIB_GROUP_KIND && (x.data as { slab?: number }).slab === r.groupId)!;
    const zones = e.surface.zones!.map((z) => { const xs = z.outline.map(([x]) => x), ys = z.outline.map(([, y]) => y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });
    const inDrop = (ribs.members.elements ?? []).some((id) => { const el = modelStore.elements.get(id)!; const a = modelStore.nodes.get(el.nodeI)!, b = modelStore.nodes.get(el.nodeJ)!; const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return zones.some((z) => m.x > z.x0 + 1e-6 && m.x < z.x1 - 1e-6 && m.y > z.y0 + 1e-6 && m.y < z.y1 - 1e-6); });
    expect((ribs.members.elements ?? []).length, 'its ribs both ways as members').toBeGreaterThan(20);
    expect(inDrop, 'none in a drop panel').toBe(false);
    expect(planPlateMesh(r.groupId!)?.refused, 'the face offsets it gave are not taken for hand edits').not.toBe('shellEdits');
    seatSlabSystem(r.groupId!, 'solid', DEFAULT_RIBS, 'x');
    expect(physicalPlates().find((p) => p.id === r.groupId)!.surface.zones).toBeUndefined();
  });
});

describe('the shells of a stair and a ramp face up', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });
  const normalsUp = (quads: number[]) => quads.map((id) => {
    const [a, b, , d] = modelStore.quads.get(id)!.nodes.map((n) => modelStore.nodes.get(n)!);
    return (b!.x - a!.x) * (d!.y - a!.y) - (b!.y - a!.y) * (d!.x - a!.x) > 0;
  });
  for (const [kind, spec] of [
    ['dog-leg stair', { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2.4 }, { x: 0, y: 2.4 }], width: 1.1, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 }],
    ['ramp', { path: [{ x: 0, y: 0 }, { x: 12, y: 0 }], kinds: ['ramp'], width: 1.5, zFrom: 0, zTo: 0.9, riserTarget: 0.175, maxSlope: 0.08 }],
    ['stair running the other way', { path: [{ x: 4, y: 0 }, { x: 0, y: 0 }], width: 1.1, zFrom: 0, zTo: 2.8, riserTarget: 0.175, maxSlope: 0.08 }],
  ] as Array<[string, CirculationSpec]>) {
    it(`${kind}: every flight and landing shell has its local z up`, () => {
      const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
      const g = modelStore.model.groups.get(r.groupId!)!;
      expect(g.members.quads!.length).toBeGreaterThan(0);
      expect(normalsUp(g.members.quads!).every(Boolean)).toBe(true);
    });
  }
});

describe('a stair drawn as plates meets what bears it, and carries its live load', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('a foot and a head drawn a few centimetres short of the beams go on to them and share their nodes', () => {
    for (const level of levels) {
      placeBeamOnPlan({ a: { x: -0.15, y: -1 }, b: { x: -0.15, y: 2 }, width: 0.2, height: 0.5, level, materialId: 1 });
      placeBeamOnPlan({ a: { x: 4.65, y: -1 }, b: { x: 4.65, y: 2 }, width: 0.2, height: 0.5, level, materialId: 1 });
    }
    const spec = { ...base, path: [{ x: 0, y: 0.6 }, { x: 4.5, y: 0.6 }] };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
    const nodes = [...new Set(modelStore.model.groups.get(r.groupId!)!.members.quads!.flatMap((q) => modelStore.quads.get(q)!.nodes))];
    const onBeams = nodes.filter((n) => [...modelStore.elements.values()].some((e) => e.nodeI === n || e.nodeJ === n));
    expect(onBeams.map((n) => +modelStore.nodes.get(n)!.x.toFixed(6)).sort((a, b) => a - b)).toEqual([-0.15, -0.15, 4.65, 4.65]);
  });

  it('its live load is per m² of plan: on a flight, times the slope\'s cosine, on the shell', () => {
    const live = liveCaseId()!;
    const spec = { ...base, path: [{ x: 0, y: 0 }, { x: 4.5, y: 0 }] };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15, live: 3 });
    const quads = modelStore.model.groups.get(r.groupId!)!.members.quads!;
    const area = (id: number) => { const [a, b, , d] = modelStore.quads.get(id)!.nodes.map((n) => modelStore.nodes.get(n)!); return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) * Math.hypot(d.x - a.x, d.y - a.y, (d.z ?? 0) - (a.z ?? 0)); };
    const total = modelStore.model.loads.filter((l) => l.type === 'surface3d' && (l.data as { caseId?: number }).caseId === live)
      .reduce((s, l) => s + (l.data as { q: number; quadId: number }).q * area((l.data as { quadId: number }).quadId), 0);
    expect(quads.length).toBeGreaterThan(0);
    expect(total, 'the plan\'s 4.5 × 1.2 m at 3 kN/m²').toBeCloseTo(3 * 4.5 * 1.2, 6);
    expect((modelStore.model.groups.get(r.groupId!)!.data as { circulation: { live?: number } }).circulation.live).toBe(3);
  });
});
