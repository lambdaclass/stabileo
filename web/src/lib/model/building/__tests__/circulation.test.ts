import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { layoutCirculation, type CirculationSpec } from '../circulation';
import { deleteCirculation, placeCirculation, placeCirculationAsLoads } from '../circulation-on-plan';
import { panelAround, panelsAt } from '../slab-panels';
import { placeSlabOnPlan } from '../slab-on-plan';
import { deleteBoundary, placeBoundaryOnPlan } from '../boundary-on-plan';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { ribbedGeometry, ribbedModel, seatSlabSystem, DEFAULT_RIBS } from '../slab-systems';
import { physicalPlates, planPlateMesh, preparePlatesForAnalysis } from '../../../store/physical-plates';
import { beamAxisZ } from '../typology-defaults';
import type { Level } from '../../grid';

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

  it('a ramp alone takes the slope of the rise over its length, and says when it is too steep', () => {
    const l = layoutCirculation({ ...base, kinds: ['ramp'], path: [{ x: 0, y: 0 }, { x: 20, y: 0 }], zTo: 1 });
    expect(l.flights[0]!.slope).toBeCloseTo(0.05, 9);
    expect(l.issues).toEqual([]);
    const steep = layoutCirculation({ ...base, kinds: ['ramp'], path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], zTo: 1 });
    expect(steep.issues.map((i) => i.kind)).toContain('slopeSteep');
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
    expect(r.supported).toEqual([false, true]);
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

  it('models a ribbed slab as its equal stiffness, with its ribs\' weight made up', () => {
    const g = ribbedGeometry('waffle', DEFAULT_RIBS)!;
    const m = ribbedModel(g);
    expect(m.thickness).toBeGreaterThan(0.15);
    expect(m.thickness).toBeLessThan(DEFAULT_RIBS.h);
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
    const quads = (modelStore.model.groups.get(r.groupId!)!.members.quads ?? []).map((q) => modelStore.quads.get(q)!);
    expect(quads.some((q) => Math.abs((q.thickness ?? 0) - DEFAULT_RIBS.h) < 1e-9), 'the shells in the drop panels are solid').toBe(true);
    expect(quads.some((q) => Math.abs((q.thickness ?? 0) - DEFAULT_RIBS.h) > 1e-3), 'the rest keeps the ribbed equivalent').toBe(true);
    expect(planPlateMesh(r.groupId!)?.refused, 'the face offsets it gave are not taken for hand edits').not.toBe('shellEdits');
    seatSlabSystem(r.groupId!, 'solid', DEFAULT_RIBS, 'x');
    expect(physicalPlates().find((p) => p.id === r.groupId)!.surface.zones).toBeUndefined();
  });
});
