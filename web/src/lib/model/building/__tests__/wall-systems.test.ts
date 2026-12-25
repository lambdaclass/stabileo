import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore } from '../../../store';
import type { Level } from '../../grid';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeWallOnPlan } from '../wall-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { editWallSystem, setAnyWallOpenings, wallLine, wallState, wallWeightPerMetre } from '../wall-systems';
import { masonryModulus } from '../masonry-units';
import { specialElements } from '../../../store/special-elements';
import { deadCaseId } from '../../../store/use-zones';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }, { id: 'N2', name: 'P2', z: 6 }];
const corners: Array<[number, number]> = [[0, 0], [6, 0], [6, 4], [0, 4]];

/** Four columns through both storeys, fixed at the foot, and beams round them at both floors. */
function frame() {
  modelStore.setGrid({ axes: [], levels });
  for (const [x, y] of corners) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N2', materialId: 1, fixBase: true });
  for (const level of levels.slice(1)) corners.forEach(([x, y], i) => {
    const [x2, y2] = corners[(i + 1) % 4]!;
    placeBeamOnPlan({ a: { x, y }, b: { x: x2, y: y2 }, width: 0.2, height: 0.5, level, materialId: 1 });
  });
}

const wallGroup = () => [...modelStore.model.groups.values()].find((g) => (g.data as { kind?: string }).kind === 'wall')!;
const deadLineLoad = () => modelStore.model.loads.filter((l) => l.type === 'distributed3d' && (l.data as { caseId?: number }).caseId === deadCaseId())
  .reduce((s, l) => { const d = l.data as { qZI: number; a?: number; b?: number }; return s + -d.qZI * ((d.b ?? 0) - (d.a ?? 0)); }, 0);

describe('a wall\'s system', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('a partition on the first floor carries nothing: no shells, its weight on the beam under it, γ·t·H per metre', () => {
    frame();
    const r = placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.12, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'partition', masonry: { unit: 'hollowCeramicLight' } });
    expect(r.system).toBeUndefined();
    const g = wallGroup();
    expect(g.members.quads ?? [], 'no shells').toHaveLength(0);
    const w = wallState(g.id)!;
    expect(w.carried?.on).toBe('beam');
    expect(w.carried!.w).toBeCloseTo(10 * 0.12 * 3, 6);
    expect(deadLineLoad(), 'the whole wall weighs on the beam').toBeCloseTo(10 * 0.12 * 3 * 6, 3);
    expect(wallLine(g.id)?.length).toBeCloseTo(6, 6);
  });

  it('turned into concrete it is meshed again on its line and its load goes; turned back the load returns once', () => {
    frame();
    placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.12, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'partition' });
    const id = wallGroup().id;
    expect(editWallSystem(id, { typology: 'concrete' })).toBeNull();
    expect((modelStore.model.groups.get(id)!.members.quads ?? []).length).toBeGreaterThan(0);
    expect(deadLineLoad()).toBeCloseTo(0, 9);
    expect(wallState(id)!.carried).toBeUndefined();
    expect(editWallSystem(id, { typology: 'partition' })).toBeNull();
    expect(deadLineLoad()).toBeCloseTo(14 * 0.12 * 3 * 6, 3);
  });

  it('a door takes its share off the partition\'s weight', () => {
    frame();
    placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.12, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'partition' });
    const id = wallGroup().id;
    expect(setAnyWallOpenings(id, [{ offset: 1, width: 1, sill: 0, height: 2 }])).toBe(id);
    expect(wallState(id)!.carried!.w).toBeCloseTo(14 * 0.12 * (6 * 3 - 2) / 6, 6);
    expect(deadLineLoad()).toBeCloseTo(14 * 0.12 * (6 * 3 - 2), 3);
  });

  it('under the slab above, only its clear height weighs; on a slab with no beam under it, it loads the slab', () => {
    frame();
    placeSlabOnPlan({ corners: corners.map(([x, y]) => ({ x, y })), level: levels[2]!, thickness: 0.15, materialId: 1 });
    const line = { a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, z0: 3, z1: 6, thickness: 0.12, materialId: 1, length: 6, mesh: 0.5 };
    expect(wallWeightPerMetre(line, 0.12, 10)).toBeCloseTo(10 * 0.12 * (3 - 0.15), 6);
    placeSlabOnPlan({ corners: corners.map(([x, y]) => ({ x, y })), level: levels[1]!, thickness: 0.15, materialId: 1 });
    placeWallOnPlan({ a: { x: 2, y: 1 }, b: { x: 2, y: 3 }, thickness: 0.12, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'partition' });
    const w = wallState(wallGroup().id)!;
    expect(w.carried?.on).toBe('slab');
    const defs = [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' && g.name.startsWith(wallGroup().name));
    expect(defs).toHaveLength(1);
    expect((defs[0]!.data as { q: number }).q * 0.12, 'the strip load times its width is the wall\'s line load').toBeCloseTo(w.carried!.w, 6);
  });

  it('on the ground floor it bears on the ground: no load at all', () => {
    frame();
    placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.12, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 0.5, typology: 'partition', fixBase: true });
    expect(wallState(wallGroup().id)!.carried?.on).toBe('ground');
    expect(deadLineLoad()).toBeCloseTo(0, 9);
  });

  it('a beam under half of it does not carry it: refused, it stays load-bearing masonry, none of its weight dropped', () => {
    frame();
    placeBeamOnPlan({ a: { x: 2, y: 0 }, b: { x: 2, y: 2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const r = placeWallOnPlan({ a: { x: 2, y: 1 }, b: { x: 2, y: 3 }, thickness: 0.12, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'partition' });
    expect(r.system).toBe('noSupport');
    expect(wallState(wallGroup().id)!.typology).toBe('masonry');
    expect(deadLineLoad()).toBeCloseTo(0, 9);
  });

  it('with a slab under it too, a beam under half of it gives way to the slab, which takes all of it', () => {
    frame();
    placeBeamOnPlan({ a: { x: 2, y: 0 }, b: { x: 2, y: 2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeSlabOnPlan({ corners: corners.map(([x, y]) => ({ x, y })), level: levels[1]!, thickness: 0.15, materialId: 1 });
    placeWallOnPlan({ a: { x: 2, y: 1 }, b: { x: 2, y: 3 }, thickness: 0.12, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'partition' });
    expect(wallState(wallGroup().id)!.carried?.on).toBe('slab');
    expect(deadLineLoad()).toBeCloseTo(0, 9);
  });

  it('with nothing under it, a partition is refused and stays load-bearing masonry', () => {
    frame();
    const r = placeWallOnPlan({ a: { x: 2, y: 1 }, b: { x: 2, y: 3 }, thickness: 0.12, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'partition' });
    expect(r.system).toBe('noSupport');
    const g = wallGroup();
    expect(wallState(g.id)!.typology).toBe('masonry');
    expect((g.members.quads ?? []).length).toBeGreaterThan(0);
  });

  it('load-bearing masonry: shells of Em = 1200·f\'m and the unit\'s weight, designed as the kind chosen', () => {
    frame();
    placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.18, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 0.5, typology: 'masonry', masonry: { unit: 'hollowConcrete', mortar: 'N', kind: 'armada' }, fixBase: true });
    const g = wallGroup();
    const q = modelStore.quads.get(g.members.quads![0]!)!;
    const m = modelStore.materials.get(q.materialId)!;
    expect(m.e).toBeCloseTo(1200 * 1.4, 6);
    expect(m.e).toBeCloseTo(masonryModulus({ unit: 'hollowConcrete', mortar: 'N' }).em, 6);
    expect(m.rho).toBe(16);
    expect(specialElements().masonry?.[`W${g.id}`]).toMatchObject({ kind: 'armada', unit: 'hollowConcrete', mortar: 'N' });
    expect(editWallSystem(g.id, { typology: 'concrete' })).toBeNull();
    expect(specialElements().masonry?.[`W${g.id}`], 'no masonry design left on a concrete wall').toBeUndefined();
    expect(modelStore.quads.get(modelStore.model.groups.get(g.id)!.members.quads![0]!)!.materialId, 'back to the material it was drawn in').toBe(1);
  });

  it('an infill: its weight on the beam under it and two struts in the frame bay it fills', () => {
    frame();
    placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.18, levels, levelFrom: 'N1', levelTo: 'N2', materialId: 1, meshSize: 0.5, typology: 'infill' });
    const g = wallGroup();
    expect(g.members.quads ?? []).toHaveLength(0);
    const infills = specialElements().infills ?? [];
    expect(infills).toHaveLength(1);
    expect(infills[0]!.strutIds).toHaveLength(2);
    for (const s of infills[0]!.strutIds!) expect(modelStore.elements.get(s)?.type).toBe('truss');
    expect(infills[0]!.em).toBeCloseTo(masonryModulus({ unit: 'solidBrick', mortar: 'I' }).em, 6);
    expect(deadLineLoad()).toBeCloseTo(14 * 0.18 * 3 * 6, 3);
    expect(editWallSystem(g.id, { typology: 'partition' })).toBeNull();
    expect(specialElements().infills ?? [], 'its struts go with it').toHaveLength(0);
  });
});
