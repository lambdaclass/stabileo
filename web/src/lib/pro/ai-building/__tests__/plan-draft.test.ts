import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { physicalGroups } from '../../../store/physical';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec, planBuildingSummary } from '../plan-spec';
import { outcomeFromToolCall } from '../../../ai/capabilities/build-model';
import { modelChecks } from '../../diagnostics-list';
import { toolDefinitions } from '../../../ai/capabilities/registry';
import { addUnderlays } from '../../../store/underlays';
import { flight, reading } from './reading-fixture';
import type { StoredCirculation } from '../../../model/building/circulation-on-plan';

const corners: Array<[number, number]> = [[0, 0], [6, 0], [6, 5], [0, 5]];
const house = {
  levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }, { name: 'Roof', elevation: 6 }],
  columns: corners.map((at) => ({ at, b: 0.25, h: 0.25, from: 'PB', to: 'Roof' })),
  walls: [{ from: [8, 0], to: [8, 5], thickness: 0.2, bottom: 'PB', top: 'P1' }],
  beams: ['P1', 'Roof'].flatMap((level) => corners.map((a, i) => ({ level, from: a, to: corners[(i + 1) % 4]!, b: 0.2, h: 0.45 }))),
  slabs: [
    { level: 'P1', at: [3, 2.5], thickness: 0.3, type: 'joist', direction: 90 },
    { level: 'Roof', outline: corners, thickness: 0.12 },
  ],
  stairs: [{ path: [[3, -3], [3, 0]], width: 1, bottom: 'PB', top: 'P1' }],
  dead_load: 2, live_load: 2,
};

const byKind = (kind: string) => physicalGroups().filter((g) => g.physical.kind === kind);

describe('a building drafted by coordinates on the template', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('places columns, a wall, beams, a slab by its panel and one by its outline, a stair, fixed bases and the floor loads', () => {
    const placed = draftBuilding(parsePlanBuildingSpec(house));
    expect(placed).toMatchObject({ columns: 4, walls: 1, beams: 8, slabs: 2, floorLoads: 4 });
    expect((placed as { refused?: string[] }).refused).toEqual([]);
    expect(byKind('column')).toHaveLength(4);
    expect(byKind('beam')).toHaveLength(8);
    const slabs = byKind('slab');
    expect(slabs.map((g) => g.physical.typology).sort()).toEqual(['joist', 'solid']);
    const joist = slabs.find((g) => g.physical.typology === 'joist')!;
    expect((joist.data as { spanAngle?: number }).spanAngle).toBeCloseTo(90, 6);
    expect(physicalGroups().some((g) => g.physical.kind === 'stair')).toBe(true);
    const base = [...modelStore.supports.values()].map((s) => modelStore.nodes.get(s.nodeId)!);
    expect(base.length).toBeGreaterThanOrEqual(4);
    expect(base.every((n) => Math.abs(n.z ?? 0) < 1e-9)).toBe(true);
    expect(modelStore.grid?.levels.map((l) => l.name)).toEqual(['PB', 'P1', 'Roof']);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(0);
  });

  it('takes the free corners of a balcony slab, not yet meshed, for the slab\'s own nodes rather than loose ones', () => {
    draftBuilding(parsePlanBuildingSpec({ ...house, slabs: [{ level: 'P1', outline: [[6, 1], [7.5, 1], [7.5, 4], [6, 4]], thickness: 0.15 }] }));
    expect(modelChecks().filter((d) => d.code === 'MODEL_DISCONNECTED_NODE')).toEqual([]);
    const loose = modelStore.addNode(20, 20, 3);
    expect(modelChecks().filter((d) => d.code === 'MODEL_DISCONNECTED_NODE').map((d) => d.nodeIds)).toEqual([[loose]]);
  });

  it('refuses a slab laid on another at the same level, naming it', () => {
    const placed = draftBuilding(parsePlanBuildingSpec({ ...house, slabs: [...house.slabs, { level: 'P1', at: [2, 2], thickness: 0.15 }] }));
    expect((placed as { refused?: string[] }).refused).toEqual([expect.stringMatching(/^slab 3 \(P1 at 2, 2\): overlaps L\d+$/)]);
    expect(placed.slabs).toBe(2);
  });

  it('keeps the template it was drawn over', () => {
    addUnderlays([{ id: 'ul-1', name: 'plan', z: 0, segments: [0, 0, 6, 0], dx: 0, dy: 0, rotationDeg: 0, visible: true }]);
    draftBuilding(parsePlanBuildingSpec(house));
    expect(modelStore.underlays.map((u) => u.id)).toEqual(['ul-1']);
  });

  it('reports a slab whose point lies in no panel instead of failing the building', () => {
    const placed = draftBuilding(parsePlanBuildingSpec({ ...house, slabs: [{ level: 'P1', at: [30, 30], thickness: 0.12 }] }));
    expect((placed as { refused?: string[] }).refused).toEqual(['slab 1 (P1 at 30, 30): noPanel']);
    expect(placed.columns).toBe(4);
  });

  it('refuses what cannot be built: an unknown level, a beam on the foundation, a slab with neither point nor outline, a column upside down', () => {
    expect(() => parsePlanBuildingSpec({ ...house, beams: [{ level: 'P9', from: [0, 0], to: [6, 0], b: 0.2, h: 0.4 }] })).toThrow(/P9|levels/);
    expect(() => parsePlanBuildingSpec({ ...house, beams: [{ level: 'PB', from: [0, 0], to: [6, 0], b: 0.2, h: 0.4 }] })).toThrow();
    expect(() => parsePlanBuildingSpec({ ...house, slabs: [{ level: 'P1', thickness: 0.12 }] })).toThrow(/at|outline/);
    expect(() => parsePlanBuildingSpec({ ...house, columns: [{ at: [0, 0], b: 0.25, h: 0.25, from: 'P1', to: 'PB' }] })).toThrow(/below/);
    expect(() => parsePlanBuildingSpec({ ...house, columns: [], walls: [] })).toThrow();
  });

  it('is offered in PRO beside the grid tool, and its call becomes a building with a summary', () => {
    expect(toolDefinitions('3d', false, true).map((d) => d.name)).toContain('create_building_on_plan');
    expect(toolDefinitions('3d', false, false).map((d) => d.name)).not.toContain('create_building_on_plan');
    const out = outcomeFromToolCall('create_building_on_plan', { ...house, interpretation: 'read from the template' }, undefined, true);
    expect(out?.kind).toBe('building');
    expect(out && 'spec' in out && (out.spec as { kind?: string }).kind).toBe('plan');
    expect(planBuildingSummary(parsePlanBuildingSpec(house))).toMatch(/^Concrete building on the template, 2 storeys: 4 columns, 8 beams, 2 slabs, 1 wall, 1 stair; D = 2 and L = 2 kN\/m² on the slabs\.$/);
    expect(() => outcomeFromToolCall('create_building_on_plan', house, undefined, false)).toThrow();
  });
});

describe('a plan building written floor by floor once', () => {
  const levels = [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }, { name: 'P2', elevation: 6 }];
  const columns = [[0, 0], [4, 0], [4, 3], [0, 3]].map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P2' }));

  it('a beam or slab with levels is placed on each of them', () => {
    const s = parsePlanBuildingSpec({
      levels, columns,
      beams: [{ levels: ['P1', 'P2'], from: [0, 0], to: [4, 0], b: 0.2, h: 0.4 }, { level: 'P1', from: [4, 0], to: [4, 3], b: 0.2, h: 0.4 }],
      slabs: [{ levels: ['P1', 'P2', 'P1'], outline: [[0, 0], [4, 0], [4, 3], [0, 3]], thickness: 0.12 }],
    });
    expect(s.beams.map((b) => [b.level, b.from[0], b.to[0]])).toEqual([['P1', 0, 4], ['P2', 0, 4], ['P1', 4, 4]]);
    expect(s.slabs.map((x) => x.level)).toEqual(['P1', 'P2']);
  });

  it('refuses levels that are empty, unknown or the foundation', () => {
    const beam = (lv: unknown) => ({ levels, columns, slabs: [], beams: [{ levels: lv, from: [0, 0], to: [4, 0], b: 0.2, h: 0.4 }] });
    expect(() => parsePlanBuildingSpec(beam([]))).toThrow('beams[0].levels must list at least one level');
    expect(() => parsePlanBuildingSpec(beam(['P9']))).toThrow(/beams\[0\]\.levels\[0\]\.level must name one of the levels/);
    expect(() => parsePlanBuildingSpec(beam(['PB']))).toThrow();
  });
});

describe('a stair asked of Stabileo AI', () => {
  const spec = (stair: Record<string, unknown>) => ({ levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }], columns: [{ at: [-1, -1], b: 0.3, h: 0.3, from: 'F', to: 'L1' }], stairs: [{ path: [[0, 0], [3, 0], [3, 2], [0, 2]], width: 1.2, bottom: 'F', top: 'L1', ...stair }] });

  it('is modelled as plates unless asked as loads, its landing free unless it says what it rests on', () => {
    expect(parsePlanBuildingSpec(spec({})).stairs[0]).toMatchObject({ plates: true, landing: 'free' });
    expect(parsePlanBuildingSpec(spec({ plates: false, landing: 'wall' })).stairs[0]).toMatchObject({ plates: false, landing: 'wall' });
    expect(() => parsePlanBuildingSpec(spec({ landing: 'column' }))).toThrow(/landing/);
  });

  it('takes the risers of each side and how deep its landings are, 0 for a side crossed on a landing', () => {
    expect(parsePlanBuildingSpec(spec({ risers: [9, 0, 9], landing_run: 1.3 })).stairs[0]).toMatchObject({ risers: [9, null, 9], landingRun: 1.3 });
    expect(() => parsePlanBuildingSpec(spec({ risers: [9, 9] }))).toThrow(/risers/);
    expect(() => parsePlanBuildingSpec(spec({ risers: [9, 0, 1.5] }))).toThrow(/risers/);
    expect(() => parsePlanBuildingSpec(spec({ landing_run: 9 }))).toThrow();
  });
});

describe('a stair Stabileo AI writes over a stair of the confirmed reading', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  const read = reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')]);
  const building = (path: number[][]) => ({
    levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
    columns: [[-0.12, -0.12], [2.58, -0.12], [2.58, 4.96], [-0.12, 4.96]].map((at) => ({ at, b: 0.24, h: 0.24, from: 'PB', to: 'P1' })),
    beams: [[[-0.12, -0.12], [2.58, -0.12]], [[2.58, -0.12], [2.58, 4.96]], [[2.58, 4.96], [-0.12, 4.96]], [[-0.12, 4.96], [-0.12, -0.12]], [[-0.12, 1.33], [2.58, 1.33]]].map(([from, to]) => ({ level: 'P1', from, to, b: 0.2, h: 0.4 })),
    stairs: [{ path, width: 1, bottom: 'PB', top: 'P1' }],
  });
  const stored = () => [...modelStore.model.groups.values()].map((g) => (g.data as { circulation?: StoredCirculation } | undefined)?.circulation).find(Boolean)!;

  it('lays it on the read one: the landing against the wall beyond the flights, not halfway up them', () => {
    draftBuilding(parsePlanBuildingSpec(building([[0.57, 1.4], [0.57, 2.5], [1.89, 2.5], [1.89, 1.4]])), { reading: read });
    const c = stored();
    expect(c.width).toBeCloseTo(1.14, 9);
    expect(c.landingRun).toBeCloseTo(1.32, 9);
    expect(c.risers).toEqual({ 0: 9, 2: 9 });
    expect(c.path[1]!.y).toBeCloseTo(4.18, 9);
  });

  it('keeps a stair that stands elsewhere as written', () => {
    draftBuilding(parsePlanBuildingSpec(building([[6, 0], [6, 3]])), { reading: read });
    const c = stored();
    expect(c.path[0]!.x).toBeCloseTo(6, 9);
    expect(c.landingRun).toBeUndefined();
  });
});
