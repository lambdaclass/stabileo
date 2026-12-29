import { beforeAll, beforeEach, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '..';
import { addPlateLoad, createPlate, holdPlateSides } from '../physical-plates';
import { prepareAnalysisModel } from '../prepare-analysis-model';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); uiStore.includeSelfWeight = false; });

const corners = (z: number) => [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, z));
const plate = (outline: number[]) => (createPlate({ outline, materialId: [...modelStore.materials.keys()][0]!, thickness: 0.2 }) as { id: number }).id;

it('a slab drawn at z = 0 and not meshed yet lies flat through a change of mode, and is meshed where it was drawn', () => {
  const outline = corners(0);
  plate(outline);
  uiStore.analysisMode = '3d';
  expect(uiStore.viewportPresentation3D).toBe('native3d');
  uiStore.analysisMode = 'pro';
  expect(prepareAnalysisModel().plates.ok).toBe(true);
  expect(modelStore.quads.size).toBeGreaterThan(0);
  expect([...modelStore.nodes.values()].every((n) => (n.z ?? 0) === 0)).toBe(true);
  expect(outline.map((id) => modelStore.nodes.get(id)!.y)).toEqual([0, 0, 4, 4]);
});

it.each([0, 3])('a slab at z = %d held after the change of mode bends as one that never changed it', (z) => {
  const solved = (change: boolean) => {
    modelStore.clear();
    const o = corners(z), id = plate(o);
    addPlateLoad(id, 1, 5);
    if (change) { uiStore.analysisMode = '3d'; uiStore.analysisMode = 'pro'; }
    holdPlateSides(id, o.map((n, k) => [n, o[(k + 1) % 4]!] as const), 'fixed3d');
    expect(prepareAnalysisModel().plates.ok).toBe(true);
    const r = modelStore.solve3D(false, false, true) as AnalysisResults3D;
    expect(r.reactions.reduce((s, x) => s + x.fz, 0)).toBeCloseTo(120, 6);
    return Math.max(...r.displacements.map((d) => Math.abs(d.uz)));
  };
  const drawn = solved(false);
  expect(drawn).toBeGreaterThan(1e-5);
  expect(solved(true)).toBeCloseTo(drawn, 12);
});

it('a plane frame with no plate still stands up', () => {
  modelStore.addElement(modelStore.addNode(0, 0), modelStore.addNode(0, 3));
  uiStore.analysisMode = '3d';
  expect(uiStore.viewportPresentation3D).toBe('upright2dIn3d');
});
