import { describe, it, expect } from 'vitest';
import { historyStore, modelStore, uiStore } from '..';
import { coarseAsModelled, physicalPlates, platesNeedingMesh } from '../physical-plates';
import { ensurePhysicalModel } from '../plates-from-shells';

/** A 3 × 2 grid of shells graded along x (1, 1, 4 m wide): its widest edge is far above its mean. */
function gradedPlate(): number[][] {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  const xs = [0, 1, 2, 6], ys = [0, 1, 2];
  const id = ys.map((y) => xs.map((x) => modelStore.addNode(x, y, 0)));
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) modelStore.addQuad([id[j]![i]!, id[j]![i + 1]!, id[j + 1]![i + 1]!, id[j + 1]![i]!], 1, 0.1);
  for (const n of [id[0]![0]!, id[0]![3]!, id[2]![0]!, id[2]![3]!]) modelStore.addSupport(n, 'pinned3d');
  return id;
}

describe('an imported graded mesh', () => {
  it('is meshed again when nothing inside it holds a node', () => {
    gradedPlate();
    ensurePhysicalModel();
    const [plate] = physicalPlates();
    expect(coarseAsModelled(plate!)).toBe(true);
  });

  it('keeps its own shells when a support sits on one of its inner nodes', () => {
    const id = gradedPlate();
    modelStore.addSupport(id[1]![1]!, 'spring3d', { kz: 1e6 });
    ensurePhysicalModel();
    const [plate] = physicalPlates();
    expect(coarseAsModelled(plate!)).toBe(false);
    expect(platesNeedingMesh()).toEqual([]);
  });

  it('keeps its own shells when a nodal load acts on one of its inner nodes', () => {
    const id = gradedPlate();
    modelStore.addNodalLoad3D(id[1]![2]!, 0, 0, -10, 0, 0, 0, modelStore.model.loadCases[0]!.id);
    ensurePhysicalModel();
    const [plate] = physicalPlates();
    expect(coarseAsModelled(plate!)).toBe(false);
  });
});
