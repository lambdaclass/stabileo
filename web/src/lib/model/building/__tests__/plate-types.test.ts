import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore } from '../../../store';
import { createPlate } from '../../../store/physical-plates';
import { deadCaseId, liveCaseId } from '../../../store/use-zones';
import type { Level } from '../../grid';
import { layoutCirculation, type CirculationSpec } from '../circulation';
import { placeCirculation, storedCirculations } from '../circulation-on-plan';
import { slabOutlines } from '../slab-outlines';
import { slabState } from '../element-edits';
import { wallState } from '../wall-systems';
import { deleteSlopePlate, editSlope, plateElements, setPlateType, slopePlateIds, slopeOfGroup, tiltOfCosine, typesFor } from '../plate-types';
import { uiStore } from '../../../store';

/** A grid of loose quads n×m of side 1 m on a plane through the origin: x along `u`, y along `v`. */
function looseQuads(n: number, m: number, at: (i: number, j: number) => [number, number, number]): string[] {
  const id = new Map<string, number>();
  const node = (i: number, j: number) => { const k = `${i},${j}`; if (!id.has(k)) id.set(k, modelStore.addNode(...at(i, j))); return id.get(k)!; };
  const keys: string[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) keys.push(`q${modelStore.addQuad([node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)], 1, 0.15)}`);
  return keys;
}

const floorDefs = () => [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').map((g) => g.data as { caseId: number; q: number; perPlanArea?: boolean });

describe('plate types', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('flat within 3°, upright beyond 60°; a flat plate takes slabs, an inclined one slabs, stairs and ramps, an upright one walls', () => {
    const c = (deg: number) => Math.cos((deg * Math.PI) / 180);
    expect(tiltOfCosine(c(0))).toBe('flat');
    expect(tiltOfCosine(c(2))).toBe('flat');
    expect(tiltOfCosine(c(33))).toBe('inclined');
    expect(tiltOfCosine(c(89))).toBe('upright');
    expect(typesFor('flat').flatMap((f) => f.types)).not.toContain('stair');
    expect(typesFor('inclined').flatMap((f) => f.types)).toEqual(expect.arrayContaining(['solid', 'stair', 'ramp']));
    expect(typesFor('upright').flatMap((f) => f.types)).toEqual(['concrete', 'masonry', 'infill', 'partition', 'basement']);
  });

  it('loose flat shells show as one entry and become a joist slab with an outline and holes read off them', () => {
    const keys = looseQuads(3, 3, (i, j) => [i, j, 3]);
    modelStore.removeQuad(Number(keys[4]!.slice(1)));
    const all = keys.filter((_, k) => k !== 4);
    const els = plateElements([], all);
    expect(els).toHaveLength(1);
    expect(els[0]).toMatchObject({ family: 'loose', tilt: 'flat' });
    expect(setPlateType(els[0]!, 'joist')).toBeNull();
    const slab = plateElements([], all);
    expect(slab).toHaveLength(1);
    expect(slab[0]).toMatchObject({ family: 'slab', type: 'joist' });
    const o = slabOutlines().find((x) => x.id === slab[0]!.id)!;
    expect(o.pts, 'every node along the border').toHaveLength(12);
    expect(o.holes, 'the missing middle shell is a hole').toHaveLength(1);
    expect(slabState(slab[0]!.id)?.typology).toBe('joist');
  });

  it('loose upright shells become a load-bearing masonry wall', () => {
    const keys = looseQuads(4, 3, (i, j) => [i, 0, j]);
    const el = plateElements([], keys)[0]!;
    expect(el.tilt).toBe('upright');
    expect(setPlateType(el, 'masonry')).toBeNull();
    const wall = plateElements([], keys)[0]!;
    expect(wall).toMatchObject({ family: 'wall', type: 'masonry' });
    expect(wallState(wall.id)!.masonry.unit).toBe('solidBrick');
    expect(modelStore.materials.get(modelStore.quads.get(Number(keys[0]!.slice(1)))!.materialId)!.rho).toBe(14);
  });

  it('an inclined plate made a stair: its steps on the dead case and its live load, both per m² of plan', () => {
    const rise = Math.tan((30 * Math.PI) / 180) * 3;
    const ns = [[0, 0, 0], [3, 0, rise], [3, 1.2, rise], [0, 1.2, 0]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
    const { id } = createPlate({ outline: ns, materialId: 1, thickness: 0.15 }) as { id: number };
    modelStore.updateMaterial(1, { rho: 25 });
    const el = plateElements([id], [])[0]!;
    expect(el.tilt).toBe('inclined');
    expect(setPlateType(el, 'stair')).toBeNull();
    const defs = floorDefs();
    expect(defs.every((d) => d.perPlanArea)).toBe(true);
    expect(defs.find((d) => d.caseId === deadCaseId())?.q).toBeCloseTo(25 * 0.175 / 2, 9);
    expect(defs.find((d) => d.caseId === liveCaseId())?.q).toBeCloseTo(3, 9);
    expect(editSlope(id, { riser: 0.16, live: 5 })).toBe(true);
    expect(floorDefs(), 'put again, not added').toHaveLength(2);
    expect(floorDefs().find((d) => d.caseId === deadCaseId())?.q).toBeCloseTo(25 * 0.16 / 2, 9);
    const stair = plateElements([id], [])[0]!;
    expect(stair).toMatchObject({ family: 'slope', type: 'stair' });
    expect(setPlateType(stair, 'ramp')).toBeNull();
    expect(floorDefs().map((d) => d.caseId), 'a ramp has no steps').toEqual([liveCaseId()]);
    expect(setPlateType(plateElements([id], [])[0]!, 'solid')).toBeNull();
    expect(floorDefs(), 'a slab again: none of them').toHaveLength(0);
    expect(setPlateType(plateElements([id], [])[0]!, 'concrete'), 'an inclined plate is no wall').toBe('tilt');
  });

  it('a stair of the building is a type too: made a ramp, laid out again as ramps under its name', () => {
    const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 0.5 }];
    modelStore.setGrid({ axes: [], levels });
    const spec: CirculationSpec = { path: [{ x: 0, y: 0 }, { x: 8, y: 0 }], width: 1.2, zFrom: 0, zTo: 0.5, riserTarget: 0.175, maxSlope: 0.08 };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
    const name = modelStore.model.groups.get(r.groupId!)!.name;
    const el = plateElements([r.groupId!], [])[0]!;
    expect(el).toMatchObject({ family: 'circulation', type: 'stair' });
    expect(setPlateType(el, 'ramp')).toBeNull();
    const now = storedCirculations();
    expect(now).toHaveLength(1);
    expect(now[0]!.kind).toBe('ramp');
    expect(modelStore.model.groups.get(now[0]!.id)!.name).toBe(name);
  });

  it('a plate typed a stair is a stair of the building, not one of its slabs, and goes back to the slabs as a slab', () => {
    const rise = Math.tan((30 * Math.PI) / 180) * 3;
    const ns = [[0, 0, 0], [3, 0, rise], [3, 1.2, rise], [0, 1.2, 0]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
    const { id } = createPlate({ outline: ns, materialId: 1, thickness: 0.15 }) as { id: number };
    expect(slopePlateIds().has(id)).toBe(false);
    expect(setPlateType(plateElements([id], [])[0]!, 'stair')).toBeNull();
    expect(slopePlateIds().has(id)).toBe(true);
    expect(slabState(id), 'its slab data stays, for Specifications to edit its waist').not.toBeNull();
    expect(setPlateType(plateElements([id], [])[0]!, 'joist')).toBeNull();
    expect(slopePlateIds().has(id)).toBe(false);
    expect(slabState(id)?.typology).toBe('joist');
  });

  it('an inclined plate takes a ribbed, hollow-core or composite slab as well as a stair', () => {
    for (const ty of ['joist', 'waffle', 'hollowCore', 'composite']) {
      modelStore.clear();
      const rise = Math.tan((40 * Math.PI) / 180) * 3;
      const ns = [[0, 0, 0], [3, 0, rise], [3, 4, rise], [0, 4, 0]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
      const { id } = createPlate({ outline: ns, materialId: 1, thickness: 0.2 }) as { id: number };
      const el = plateElements([id], [])[0]!;
      expect(el.tilt).toBe('inclined');
      expect(setPlateType(el, ty), ty).toBeNull();
      expect(plateElements([id], [])[0]).toMatchObject({ family: 'slab', type: ty });
    }
  });

  it('deleting a plate typed a stair takes the loads of its steps and its live load with it', () => {
    const rise = Math.tan((30 * Math.PI) / 180) * 3;
    const ns = [[0, 0, 0], [3, 0, rise], [3, 1.2, rise], [0, 1.2, 0]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
    const { id } = createPlate({ outline: ns, materialId: 1, thickness: 0.15 }) as { id: number };
    setPlateType(plateElements([id], [])[0]!, 'stair');
    expect(floorDefs()).toHaveLength(2);
    expect(deleteSlopePlate(id)).toBe(true);
    expect(modelStore.model.groups.has(id)).toBe(false);
    expect(floorDefs()).toHaveLength(0);
  });

  it('a straight stair of the building takes any slab: one inclined plate over its flight, its waist as thickness', () => {
    const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
    modelStore.setGrid({ axes: [], levels });
    const spec: CirculationSpec = { path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.18 });
    const el = plateElements([r.groupId!], [])[0]!;
    expect(el).toMatchObject({ family: 'circulation', straight: true });
    expect(typesFor(el.tilt, true, true).flatMap((f) => f.types)).toEqual(expect.arrayContaining(['joist', 'hollowCore', 'composite', 'stair']));
    expect(setPlateType(el, 'solid')).toBeNull();
    expect(storedCirculations()).toHaveLength(0);
    const plate = [...uiStore.selectedPlates];
    expect(plate, 'the new plate is selected, so its card stays open').toHaveLength(1);
    const now = plateElements(plate, [])[0]!;
    expect(now).toMatchObject({ family: 'slab', type: 'solid', tilt: 'inclined' });
    expect(slopeOfGroup(now.id)).toBeCloseTo(Math.atan2(3, 5), 6);
    expect(slabOutlines().find((o) => o.id === now.id)?.thickness).toBeCloseTo(0.18, 9);
    expect(setPlateType(now, 'joist')).toBeNull();
    expect(plateElements(plate, [])[0]).toMatchObject({ family: 'slab', type: 'joist' });
  });

  it('a stair of the building that turns stays a stair or a ramp', () => {
    const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
    modelStore.setGrid({ axes: [], levels });
    const spec: CirculationSpec = { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
    const el = plateElements([r.groupId!], [])[0]!;
    expect(el).toMatchObject({ family: 'circulation', straight: false });
    expect(typesFor(el.tilt, true, false).flatMap((f) => f.types)).toEqual(['stair', 'ramp']);
    expect(setPlateType(el, 'joist')).toBe('tilt');
    expect(storedCirculations()).toHaveLength(1);
  });
});
