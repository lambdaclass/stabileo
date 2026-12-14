import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { currentFootingDemands } from '../rc-sheets-footings';
import { createPlate } from '../physical-plates';

function frame(slab: 'none' | 'quad' | 'plate') {
  const mat = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  const col = modelStore.addSection({ name: '40×40', a: 0.16, iy: 0.4 ** 4 / 12, iz: 0.4 ** 4 / 12, j: 0.1406 * 0.4 ** 4, b: 0.4, h: 0.4, shape: 'rect' } as never);
  const foot = [0, 5].map((x) => modelStore.addNode(x, 0, 0));
  const first = [0, 5].map((x) => modelStore.addNode(x, 0, 3));
  const roof = [0, 5].map((x) => modelStore.addNode(x, 0, 6));
  for (let i = 0; i < 2; i++) {
    for (const [a, b] of [[foot[i]!, first[i]!], [first[i]!, roof[i]!]]) {
      const e = modelStore.addElement(a, b, 'frame');
      modelStore.updateElementSection(e, col); modelStore.updateElementMaterial(e, mat);
    }
    modelStore.addSupport(foot[i]!, 'fixed3d' as never);
  }
  modelStore.addElement(roof[0]!, roof[1]!, 'frame');
  const far = [modelStore.addNode(5, 4, 3), modelStore.addNode(0, 4, 3)];
  if (slab === 'quad') modelStore.addQuad([first[0]!, first[1]!, far[0]!, far[1]!], mat, 0.15);
  if (slab === 'plate') {
    const made = createPlate({ outline: [first[0]!, first[1]!, far[0]!, far[1]!], holes: [], arcMids: [], materialId: mat, thickness: 0.15 });
    if ('problem' in made) throw Error(made.problem);
  }
  return foot;
}

const storeys = () => currentFootingDemands([]).map((d) => d.column?.storey);

describe('#2670 c60: the storey a slab tie balances an edge footing over', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; });

  it('ends at the first floor a meshed slab frames into', () => {
    frame('quad');
    expect(storeys()).toEqual([3, 3]);
  });

  it('ends at the first floor an unmeshed physical slab frames into', () => {
    frame('plate');
    expect(storeys()).toEqual([3, 3]);
  });

  it('runs up to the first beam where no slab frames in', () => {
    frame('none');
    expect(storeys()).toEqual([6, 6]);
  });
});
