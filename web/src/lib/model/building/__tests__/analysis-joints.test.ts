/**
 * Buildings drafted the way Stabileo AI drafts them over a real plan, where the drawing's lines do
 * not quite meet: each must reach an analysis without the user remeshing anything.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '../../../store/index';
import { unifiedPlates } from '../../../features';
import { historyStore, modelStore, uiStore } from '../../../store';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { prepareAnalysisModel } from '../../../store/prepare-analysis-model';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { slabOutlines } from '../slab-outlines';
import { buildingIssues } from '../review';
import { physicalGroups } from '../../../store/physical';

const levels = [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }];
const ring = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const beamsAround = (pts: Array<[number, number]>) => pts.map((a, i) => ({ level: 'L1', from: a, to: pts[(i + 1) % pts.length]!, b: 0.2, h: 0.45 }));
const columnsAt = (pts: Array<[number, number]>) => pts.map((at) => ({ at, b: 0.25, h: 0.25, from: 'F', to: 'L1' }));

function solves(): void {
  const prepared = prepareAnalysisModel();
  expect(prepared.plates, JSON.stringify(prepared.plates)).toMatchObject({ ok: true });
  syncDefinedLoadsForAnalysis();
  const r = modelStore.solve3D(true, false, true);
  expect(typeof r === 'string' ? r : 'solved').toBe('solved');
}

describe('a building whose drawing does not quite meet', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; });

  function overlappingSlabs() {
    const placed = draftBuilding(parsePlanBuildingSpec({
      levels, walls: [], stairs: [], dead_load: 2, live_load: 2,
      columns: columnsAt([[0, 0], [4, 0], [8, 0], [8, 1.5], [4, 1.5], [0, 1.5]]),
      beams: [...beamsAround(ring(0, 0, 8, 1.5))],
      slabs: [{ level: 'L1', outline: ring(0, 0, 4.02, 1.5), thickness: 0.15 }, { level: 'L1', outline: ring(4, 0, 8, 1.5), thickness: 0.15 }],
    }));
    expect((placed as { refused?: string[] }).refused).toEqual([]);
  }

  it.runIf(unifiedPlates())('refuses a slab edge inside the column when its rigid link is only translational', () => {
    overlappingSlabs();
    const add = modelStore.addConstraint.bind(modelStore);
    let changed = 0;
    const partial = vi.spyOn(modelStore, 'addConstraint').mockImplementation(link => {
      if (link.type === 'rigidLink' && modelStore.nodes.get(link.slaveNode)?.x === 4.02) {
        changed++;
        add({ ...link, dofs: [0, 1, 2] });
      } else add(link);
    });
    try {
      const prepared = prepareAnalysisModel();
      expect(changed).toBeGreaterThan(0);
      expect(prepared.plates).toMatchObject({ ok: false, reason: 'remeshBlocked' });
      expect(modelStore.quads.size).toBe(0);
    } finally { partial.mockRestore(); }
  });

  it('two slabs drawn over the same thin strip: the second is cut back to the first and both are meshed', () => {
    overlappingSlabs();
    const [a, b] = slabOutlines();
    const xs = (o: typeof a) => o!.pts.map((p) => p.x);
    expect(Math.max(...xs(a)) <= Math.min(...xs(b)) + 1e-9 || Math.max(...xs(b)) <= Math.min(...xs(a)) + 1e-9, 'the two slabs no longer overlap').toBe(true);
    solves();
  });

  it('a wall standing under the middle of a slab: the slab is meshed with edges along the wall top', () => {
    draftBuilding(parsePlanBuildingSpec({
      levels, stairs: [], dead_load: 2, live_load: 2,
      columns: columnsAt(ring(0, 0, 6, 5)),
      walls: [{ from: [3, 0], to: [3, 5], thickness: 0.2, bottom: 'F', top: 'L1' }],
      beams: beamsAround(ring(0, 0, 6, 5)),
      slabs: [{ level: 'L1', outline: ring(0, 0, 6, 5), thickness: 0.15 }],
    }));
    solves();
  });

  it('a wall between two slabs, one of them split by a beam that meets the wall: the wall is meshed again to meet both meshes', () => {
    const beam = (a: [number, number], b: [number, number]) => ({ level: 'L1', from: a, to: b, b: 0.2, h: 0.45 });
    draftBuilding(parsePlanBuildingSpec({
      levels, stairs: [], dead_load: 2, live_load: 2,
      columns: columnsAt([[0, 0], [5.3, 0], [5.3, 6.6], [0, 6.6]]),
      walls: [{ from: [0, 4.1], to: [5.3, 4.1], thickness: 0.2, bottom: 'F', top: 'L1' }],
      beams: [...beamsAround([[0, 0], [5.3, 0], [5.3, 6.6], [0, 6.6]]), beam([2.3, 4.1], [2.3, 6.6])],
      slabs: [{ level: 'L1', outline: ring(0, 0, 5.3, 4.1), thickness: 0.15 }, { level: 'L1', outline: ring(0, 4.1, 2.3, 6.6), thickness: 0.15 }, { level: 'L1', outline: ring(2.3, 4.1, 5.3, 6.6), thickness: 0.15 }],
    }));
    solves();
  });

  it('a stair whose head lands on nothing goes on its supports as loads, said so, and the building solves', () => {
    const placed = draftBuilding(parsePlanBuildingSpec({
      levels, walls: [], dead_load: 2, live_load: 2,
      columns: columnsAt(ring(0, 0, 6, 5)),
      beams: beamsAround(ring(0, 0, 6, 5)),
      slabs: [{ level: 'L1', outline: ring(0, 0, 6, 5), thickness: 0.15 }],
      stairs: [{ path: [[8, -1], [8, 2]], width: 1, bottom: 'F', top: 'L1' }],
    }));
    expect((placed as { refused?: string[] }).refused).toEqual([expect.stringMatching(/^stair 1 .*put on its supports as loads/)]);
    const stair = physicalGroups().find((g) => g.physical.kind === 'stair')!;
    expect((stair.data as { circulation?: { asLoads?: unknown } }).circulation?.asLoads).toBeTruthy();
    expect(buildingIssues().filter((i) => i.kind === 'circulationLoose')).toEqual([]);
    solves();
  });
});
