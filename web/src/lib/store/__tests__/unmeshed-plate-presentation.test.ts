import { beforeEach, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '..';
import { createPlate } from '../physical-plates';
import { prepareAnalysisModel } from '../prepare-analysis-model';

beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });

it('a slab drawn at z = 0 and not meshed yet lies flat through a change of mode, and is meshed where it was drawn', () => {
  const outline = [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  createPlate({ outline, materialId: [...modelStore.materials.keys()][0]!, thickness: 0.2 });
  uiStore.analysisMode = '3d';
  expect(uiStore.viewportPresentation3D).toBe('native3d');
  uiStore.analysisMode = 'pro';
  expect(prepareAnalysisModel().plates.ok).toBe(true);
  expect(modelStore.quads.size).toBeGreaterThan(0);
  expect([...modelStore.nodes.values()].every((n) => (n.z ?? 0) === 0)).toBe(true);
  expect(outline.map((id) => modelStore.nodes.get(id)!.y)).toEqual([0, 0, 4, 4]);
});
