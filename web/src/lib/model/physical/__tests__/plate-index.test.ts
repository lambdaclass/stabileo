/** The model-wide reading every plate's mesh shares, read once for a pass: the same features as read plate by plate. */
import { it, expect } from 'vitest';
import '../../../store/index';
import { historyStore, modelStore, uiStore } from '../../../store';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import { physicalPlateProblems, plateMeshFeatures, withPlateIndex } from '../plate-analysis';
import { plateSurfaceOf } from '../plate';

it('features read inside a pass are those read plate by plate, and the plates meshed are all current', () => {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  const ring = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const xs = [0, 5, 9.5], ys = [0, 4, 8.5];
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }], walls: [{ from: [5, 0], to: [5, 4], thickness: 0.2, bottom: 'F', top: 'L1' }], stairs: [], dead_load: 2, live_load: 2,
    columns: xs.flatMap((x) => ys.map((y) => ({ at: [x, y], b: 0.25, h: 0.25, from: 'F', to: 'L1' }))),
    beams: [...xs.map((x) => ({ level: 'L1', from: [x, 0], to: [x, 8.5], b: 0.2, h: 0.45 })), ...ys.map((y) => ({ level: 'L1', from: [0, y], to: [9.5, y], b: 0.2, h: 0.45 }))],
    slabs: [{ level: 'L1', outline: ring(0, 0, 5, 4), thickness: 0.15 }, { level: 'L1', outline: ring(5, 0, 9.5, 4), thickness: 0.15 }, { level: 'L1', at: [2.5, 6], thickness: 0.3, type: 'joist', direction: 0 }, { level: 'L1', at: [7, 6], thickness: 0.35, type: 'waffle', direction: 0 }],
  }));
  expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
  const plates = [...modelStore.model.groups.values()].filter((g) => plateSurfaceOf(g));
  expect(plates.length).toBeGreaterThanOrEqual(4);
  const one = plates.map((g) => JSON.stringify(plateMeshFeatures(modelStore.model, g as never, plateSurfaceOf(g)!.mesh)));
  const pass = withPlateIndex(modelStore.model, () => plates.map((g) => JSON.stringify(plateMeshFeatures(modelStore.model, g as never, plateSurfaceOf(g)!.mesh))));
  expect(pass).toEqual(one);
  expect(physicalPlateProblems(modelStore.model).needsMesh).toEqual([]);
});
