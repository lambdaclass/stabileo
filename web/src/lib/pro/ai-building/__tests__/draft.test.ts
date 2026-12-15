import { describe, it, expect, beforeEach } from 'vitest';
import { unifiedPlates } from '../../../features';
import { physicalPlates } from '../../../store/physical-plates';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { physicalGroups } from '../../../store/physical';
import { draftBuilding } from '../draft';
import { parseBuildingSpec } from '../spec';

const all = (nx: number, ny: number) => {
  const cells: Array<[number, number]> = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) cells.push([i, j]);
  return cells;
};
const lines = (nx: number, ny: number) => [
  ...Array.from({ length: ny }, (_, j) => ({ from: [0, j], to: [nx - 1, j] })),
  ...Array.from({ length: nx }, (_, i) => ({ from: [i, 0], to: [i, ny - 1] })),
];

const twoStoreys = {
  axes_x: [0, 4, 8], axes_y: [0, 5],
  levels: [
    { name: 'PB', elevation: 0 },
    { name: 'P1', elevation: 3, columns: all(3, 2), beams: lines(3, 2), slabs: [[0, 0], [1, 0]] },
    { name: 'P2', elevation: 6, columns: all(3, 2), beams: lines(3, 2), slabs: [[0, 0]] },
  ],
  column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: 0.45 }, slab_thickness: 0.12,
  dead_load: 2, live_load: 3,
};

const byKind = (kind: string) => physicalGroups().filter((g) => g.physical.kind === kind);
const levelName = (id: string | undefined) => modelStore.grid?.levels.find((l) => l.id === id)?.name;

describe('a building drafted from a spec', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('places columns, beams, slabs and fixed supports on the right levels with the floor loads', () => {
    const placed = draftBuilding(parseBuildingSpec(twoStoreys));
    expect(placed).toMatchObject({ columns: 6, beams: 10, slabs: 3, walls: 0, supports: 6, floorLoads: 4 });
    expect(modelStore.grid?.axes.map((a) => a.name)).toEqual(['1', '2', '3', 'A', 'B']);
    expect(modelStore.grid?.levels.map((l) => [l.name, l.z])).toEqual([['PB', 0], ['P1', 3], ['P2', 6]]);

    const cols = byKind('column');
    expect(cols).toHaveLength(6);
    expect(cols.every((c) => levelName(c.physical.levelFrom) === 'PB' && levelName(c.physical.levelTo) === 'P2' && c.members.elements?.length === 2)).toBe(true);
    const beams = byKind('beam');
    expect(beams.map((b) => levelName(b.physical.levelFrom)).sort()).toEqual([...Array(5).fill('P1'), ...Array(5).fill('P2')]);
    const slabs = byKind('slab');
    expect(slabs.map((s) => levelName(s.physical.levelFrom)).sort()).toEqual(['P1', 'P1', 'P2']);
    expect(modelStore.quads.size, unifiedPlates() ? 'each slab a plate meshed at the analysis' : 'one shell per panel').toBe(unifiedPlates() ? 0 : 3);

    const supported = [...modelStore.supports.values()].map((s) => modelStore.nodes.get(s.nodeId)!);
    expect(supported.every((n) => (n.z ?? 0) === 0)).toBe(true);
    expect(new Set([...modelStore.supports.values()].map((s) => s.type))).toEqual(new Set(['fixed3d']));

    const concrete = [...modelStore.materials.values()].find((m) => m.name === 'H-25')!;
    expect(concrete).toBeDefined();
    const sections = [...modelStore.elements.values()].map((e) => modelStore.sections.get(e.sectionId)!);
    expect(new Set(sections.map((s) => `${s.b}x${s.h}`))).toEqual(new Set(['0.3x0.3', '0.2x0.45']));
    expect([...modelStore.elements.values()].every((e) => e.materialId === concrete.id)).toBe(true);
    const beamSection = sections.find((x) => x.h === 0.45)!;
    expect(beamSection.iy).toBeCloseTo((0.2 * 0.45 ** 3) / 12, 12);
    expect(beamSection.iz).toBeCloseTo((0.45 * 0.2 ** 3) / 12, 12);
    expect([...modelStore.quads.values()].every((q) => q.thickness === 0.12 && q.materialId === concrete.id)).toBe(true);

    const defs = [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').map((g) => g.data as { q: number; target: { z: number }; distribution: string });
    expect(defs.map((d) => [d.q, d.target.z, d.distribution]).sort()).toEqual([[2, 3, 'slab'], [2, 6, 'slab'], [3, 3, 'slab'], [3, 6, 'slab']]);
    expect(modelStore.analysis?.selfWeight).toEqual([{ caseId: modelStore.model.loadCases.find((c) => c.type === 'D')!.id, direction: 'Z', factor: -1 }]);
    const surface = modelStore.loads.filter((l) => l.type === 'surface3d');
    expect(surface, unifiedPlates() ? 'the definitions reach the shells at the analysis' : 'on the shells').toHaveLength(unifiedPlates() ? 0 : 6);
    if (unifiedPlates()) expect(physicalPlates().map((x) => [x.surface.thickness, x.surface.materialId])).toEqual(Array(3).fill([0.12, concrete.id]));
  });

  it('replaces the model there was in one undo step, and undo puts it back', () => {
    const n = modelStore.addNode(1, 1, 1);
    modelStore.addSupport(n, 'fixed3d');
    historyStore.clear();
    draftBuilding(parseBuildingSpec(twoStoreys));
    expect(modelStore.nodes.has(n) && modelStore.nodes.get(n)!.x === 1).toBe(false);
    historyStore.undo();
    expect([...modelStore.nodes.values()].map((p) => [p.x, p.y, p.z])).toEqual([[1, 1, 1]]);
    expect(modelStore.grid).toBeUndefined();
    expect(physicalGroups()).toHaveLength(0);
  });

  it('walls from the base are fixed along their whole foot', () => {
    const spec = parseBuildingSpec({
      axes_x: [0, 4], axes_y: [0, 5],
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0], [1, 0], [0, 1], [1, 1]], beams: lines(2, 2), walls: [{ from: [0, 0], to: [1, 0] }], slabs: [[0, 0]] }],
    });
    const placed = draftBuilding(spec);
    expect(placed.walls).toBe(1);
    expect(byKind('wall')).toHaveLength(1);
    expect(placed.supports).toBeGreaterThan(4);
    expect([...modelStore.supports.values()].every((s) => (modelStore.nodes.get(s.nodeId)!.z ?? 0) === 0)).toBe(true);
  });
});
