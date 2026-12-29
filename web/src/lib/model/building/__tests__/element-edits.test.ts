import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan, type P2 } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { panelAround } from '../slab-panels';
import { placeWallOnPlan } from '../wall-on-plan';
import { layoutCirculation, type CirculationSpec } from '../circulation';
import { placeCirculation, storedCirculations } from '../circulation-on-plan';
import { physicalGroups } from '../../../store/physical';
import { beamShape } from '../edit-physical';
import { columnPieces } from '../column-range';
import { DEFAULT_RIBS } from '../slab-systems';
import { editBeam, editCirculation, editColumn, editSlab, editWall, renameElement, slabState, wallThickness } from '../element-edits';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }, { id: 'N2', name: 'P2', z: 6 }];
const byName = (name: string) => physicalGroups().find((g) => g.name === name)!;
const beam = (a: P2, b: P2) => placeBeamOnPlan({ a, b, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1, typology: 'dropped', axisZ: -0.25 }).groupId!;

function bay() {
  for (const [x, y] of [[0, 0], [4, 0], [4, 5], [0, 5]] as const) {
    placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
  }
  const ids = [beam({ x: 0, y: 0 }, { x: 4, y: 0 }), beam({ x: 4, y: 0 }, { x: 4, y: 5 }), beam({ x: 4, y: 5 }, { x: 0, y: 5 }), beam({ x: 0, y: 5 }, { x: 0, y: 0 })];
  const slab = placeSlabOnPlan({ corners: panelAround({ x: 2, y: 2.5 }, 3)!, level: levels[1]!, thickness: 0.15, materialId: 1, typology: 'solid' }).groupId!;
  return { beams: ids, slab };
}

beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

describe('editing the building\'s elements from their lists', () => {
  it('renames an element, refusing an empty name or one another element has, in one undo step', () => {
    const { beams } = bay();
    const name = modelStore.model.groups.get(beams[0]!)!.name;
    expect(renameElement(beams[0]!, '  ')).toBe('empty');
    expect(renameElement(beams[0]!, modelStore.model.groups.get(beams[1]!)!.name)).toBe('taken');
    expect(renameElement(beams[0]!, 'VT-1')).toBeNull();
    expect(byName('VT-1')).toBeDefined();
    historyStore.undo();
    expect(byName(name)).toBeDefined();
  });

  it('gives a column another typology and material on every piece, keeping its size as a rectangle', () => {
    bay();
    const c = physicalGroups().find((g) => g.physical.kind === 'column')!;
    expect(editColumn(c.id, { typology: 'steel' }), 'a steel column needs its profile').toBe(false);
    expect(editColumn(c.id, { typology: 'steel', profile: 'HEB 200', materialId: 1 })).toBe(true);
    const piece = modelStore.elements.get(columnPieces(c.id)[0]!.id)!;
    expect(modelStore.sections.get(piece.sectionId)!.name).toBe('HEB 200');
    expect(byName(c.name).physical.typology).toBe('steel');
    expect(editColumn(c.id, { typology: 'concrete' })).toBe(true);
    const back = modelStore.sections.get(modelStore.elements.get(columnPieces(c.id)[0]!.id)!.sectionId)!;
    expect(back.composite).toBeUndefined();
    expect(back.b! * back.h!).toBeGreaterThan(0);
  });

  it('places a beam again with another typology, fitted to the slab along it', () => {
    const { beams } = bay();
    const name = modelStore.model.groups.get(beams[0]!)!.name;
    const id = editBeam(beams[0]!, { typology: 'inverted', height: 0.6 })!;
    const sh = beamShape(byName(name))!;
    expect(modelStore.model.groups.get(id)!.name).toBe(name);
    expect(sh.typology).toBe('inverted');
    expect(sh.axisZ - sh.height / 2, 'its bottom on the slab\'s underside').toBeCloseTo(-0.15, 6);
    editBeam(id, { typology: 'flat', width: 0.8 });
    expect(beamShape(byName(name))!.height, 'a flat beam as deep as the slab').toBeCloseTo(0.15, 6);
  });

  it('reads a slab back as the drawing asks for it, and gives it another type with its beams fitted again', () => {
    const { slab, beams } = bay();
    expect(slabState(slab)).toMatchObject({ typology: 'solid', thickness: 0.15, rise: 0 });
    expect(editSlab(slab, { typology: 'waffle', ribs: DEFAULT_RIBS })).toBe(true);
    const s = slabState(slab)!;
    expect(s.typology).toBe('waffle');
    expect(s.ribs.h).toBeCloseTo(DEFAULT_RIBS.h, 9);
    const name = modelStore.model.groups.get(beams[0]!)?.name ?? 'V1';
    expect(beamShape(byName(name))!.axisZ, 'a dropped beam keeps its top on the slab').toBeCloseTo(-0.25, 6);
    expect(editSlab(slab, { rise: 0.2 })).toBe(true);
    expect(slabState(slab)!.rise).toBeCloseTo(0.2, 9);
  });

  it('turns a slab\'s joists, planks or ribs to any angle, and gives a hollow-core floor its plank width; the axis buttons still work', () => {
    const { slab } = bay();
    expect(editSlab(slab, { typology: 'joist', ribs: DEFAULT_RIBS, angle: 30 })).toBe(true);
    let s = slabState(slab)!;
    expect(s.angle).toBeCloseTo(30, 9);
    expect(s.direction, 'the axis nearer it, which the design reads').toBe('x');
    const data = modelStore.model.groups.get(slab)!.data as { spanAngle?: number; ribs?: { direction?: string } };
    expect(data.spanAngle).toBeCloseTo(30, 9);
    expect(editSlab(slab, { ribs: { ...s.ribs, spacing: 0.7 } })).toBe(true);
    s = slabState(slab)!;
    expect(s.ribs.spacing, 'a new spacing kept').toBeCloseTo(0.7, 9);
    expect(s.angle, 'and the angle kept with it').toBeCloseTo(30, 9);
    expect(editSlab(slab, { angle: 200 })).toBe(true);
    expect(slabState(slab)!.angle, 'an angle within a half turn').toBeCloseTo(20, 9);
    expect(editSlab(slab, { direction: 'y' })).toBe(true);
    expect(slabState(slab)).toMatchObject({ angle: 90, direction: 'y' });
    expect(editSlab(slab, { typology: 'hollowCore', thickness: 0.2, plankWidth: 0.6, angle: 75 })).toBe(true);
    s = slabState(slab)!;
    expect(s).toMatchObject({ typology: 'hollowCore', plankWidth: 0.6, direction: 'y' });
    expect(s.angle).toBeCloseTo(75, 9);
    expect((modelStore.model.groups.get(slab)!.data as { hollowCore?: { width: number; cores: number } }).hollowCore).toMatchObject({ width: 0.6, cores: 3 });
    expect(editSlab(slab, { typology: 'solid', thickness: 0.15 })).toBe(true);
    const after = modelStore.model.groups.get(slab)!.data as Record<string, unknown>;
    expect(after.spanAngle, 'a solid slab keeps no direction').toBeUndefined();
    expect(after.precast).toBeUndefined();
  });

  it('gives a wall another thickness on every shell, the wall of each storey on its own, and reads it back', () => {
    placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N2', materialId: 1, meshSize: 1 });
    const walls = physicalGroups().filter((g) => g.physical.kind === 'wall');
    expect(walls.length).toBe(2);
    expect(editWall(walls[0]!.id, { thickness: 0.25, typology: 'masonry' })).toBeNull();
    expect(wallThickness(walls[0]!.id)).toBeCloseTo(0.25, 9);
    expect(byName(walls[0]!.name).physical.typology).toBe('masonry');
    expect(wallThickness(walls[1]!.id), 'the storey above is its own wall').toBeCloseTo(0.2, 9);
    expect(editWall(walls[0]!.id, { thickness: 0.01 })).toBe('thickness');
    expect(renameElement(walls[0]!.id, 'M-A')).toBeNull();
    expect(physicalGroups().filter((g) => g.name === 'M-A')).toHaveLength(1);
  });

  it('lays a stair out again with another width and riser, under its name, as one undo step', () => {
    const spec: CirculationSpec = { path: [{ x: 10, y: 0 }, { x: 14.5, y: 0 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
    const name = modelStore.model.groups.get(r.groupId!)!.name;
    const quads = modelStore.quads.size;
    historyStore.clear();
    const id = editCirculation(r.groupId!, { width: 1.5, riserTarget: 0.15, waist: 0.18 }, 1)!;
    const st = storedCirculations().find((s) => s.id === id)!;
    expect(modelStore.model.groups.get(id)!.name).toBe(name);
    expect(st.circulation.width).toBeCloseTo(1.5, 9);
    expect(st.layout.risers).toBe(20);
    expect(modelStore.quads.get(st.quads[0]!)!.thickness).toBeCloseTo(0.18, 9);
    expect(modelStore.quads.size).toBe(quads);
    historyStore.undo();
    expect(storedCirculations()[0]!.circulation.width).toBeCloseTo(1.2, 9);
  });
});
