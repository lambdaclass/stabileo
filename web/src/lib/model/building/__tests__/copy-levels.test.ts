import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { placeFrame } from '../build-on-grid';
import { placeSlabOnPlan } from '../slab-on-plan';
import { placeWallOnPlan } from '../wall-on-plan';
import { seatSlabSystem } from '../slab-systems';
import { slabOutlines } from '../slab-outlines';
import { copyToLevels } from '../copy-levels';
import { physicalGroups } from '../../../store/physical';
import type { FrameBetweenAxes, StructuralGrid } from '../../grid';

const grid: StructuralGrid = {
  axes: [
    { id: 'A', name: 'A', axis: 'x', at: 0 }, { id: 'B', name: 'B', axis: 'x', at: 6 },
    { id: '1', name: '1', axis: 'y', at: 0 }, { id: '2', name: '2', axis: 'y', at: 5 },
  ],
  levels: [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }, { id: 'N2', name: 'P2', z: 6 }],
};
const S = { sectionId: 1, materialId: 1 };
const frame = (levels: [string, string], parts: Partial<FrameBetweenAxes>): FrameBetweenAxes =>
  ({ x: ['A', 'B'], y: ['1', '2'], levels, columns: null, beamsX: null, beamsY: null, ...parts });
const at = (id: string) => grid.levels.find((l) => l.id === id)!;

describe('a storey copied up', () => {
  beforeEach(() => {
    modelStore.clear(); historyStore.clear();
    modelStore.setGrid(grid);
    placeFrame(grid, frame(['N0', 'N1'], { columns: S, beamsX: S, beamsY: S }), { fixBase: true });
    placeFrame(grid, frame(['N1', 'N2'], { columns: S, beamsX: S, beamsY: S }));
  });

  it('takes its slab not meshed yet, placed on the level above with its type and its ribs', () => {
    const corners = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }];
    const r = placeSlabOnPlan({ corners, level: at('N1'), thickness: 0.3, materialId: 1, typology: 'joist' });
    seatSlabSystem(r.groupId!, 'joist', { h: 0.3, c: 0.05, spacing: 0.6, rib: 0.12 }, 'x');
    expect(slabOutlines()).toHaveLength(1);
    const out = copyToLevels(modelStore.grid!, { from: 'N1', to: ['N2'], kinds: ['slab'] });
    expect(out.copied).toBe(1);
    const slabs = slabOutlines();
    expect(slabs.map((o) => o.z).sort()).toEqual([3, 6]);
    const up = slabs.find((o) => o.z === 6)!;
    expect(up.typology).toBe('joist');
    expect(up.pts.map((p) => [p.x, p.y]).sort()).toEqual(corners.map((p) => [p.x, p.y]).sort());
    const ribs = (id: number) => (modelStore.model.groups.get(id)!.data as { ribs?: { spacing: number; rib: number } }).ribs;
    const low = slabs.find((o) => o.z === 3)!;
    expect(ribs(up.id)).toEqual(ribs(low.id));
  });

  it('takes its masonry infill as a wall of the same kind, not its struts alone, over the beams copied with it', () => {
    modelStore.clear(); historyStore.clear();
    modelStore.setGrid(grid);
    placeFrame(grid, frame(['N0', 'N1'], { columns: S, beamsX: S, beamsY: S }), { fixBase: true });
    placeFrame(grid, frame(['N1', 'N2'], { columns: S }));
    const r = placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.15, levels: grid.levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 1, typology: 'infill' });
    expect(r.groups).toHaveLength(1);
    const kinds = () => physicalGroups().map((g) => g.physical.kind).sort();
    const struts = () => modelStore.elements.size;
    const before = struts();
    copyToLevels(modelStore.grid!, { from: 'N1', to: ['N2'], kinds: ['column', 'beam', 'brace', 'slab', 'wall'] });
    const walls = physicalGroups().filter((g) => g.physical.kind === 'wall');
    expect(walls.map((g) => [g.physical.levelFrom, g.physical.levelTo, (g.physical as { typology?: string }).typology]).sort())
      .toEqual([['N0', 'N1', 'infill'], ['N1', 'N2', 'infill']]);
    expect(kinds().filter((k) => k === 'brace'), 'no struts copied without their wall').toHaveLength(0);
    expect(struts()).toBeGreaterThanOrEqual(before);
    const beamsAt = (lv: string) => physicalGroups().filter((g) => g.physical.kind === 'beam' && g.physical.levelFrom === lv);
    expect(beamsAt('N2'), 'the beams over the copied wall stay beams').toHaveLength(4);
  });
});
