/** The gallery's sheds and towers, whose members bend off the plane's axes, go down to 2D on every plane and every cut. */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { modelStore, uiStore, historyStore, resultsStore } from '..';
import { tabManager } from '../tabs.svelte';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { leaveProInPlace, needsBasicCopy, viewProInBasic } from '../workspace-switch';
import { cutsOn, projectOnto, restore3D, sliceAt } from '../switch-2d';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('a PRO model taken down to the plane is never refused', () => {
  it.each(['pro-simple-shed', '3d-nave-industrial', 'pro-guyed-tower'])('%s', async (id) => {
    tabManager.init();
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
    await galleryExample(id).load();
    if (needsBasicCopy()) viewProInBasic(); else leaveProInPlace();
    let approximated = 0;
    for (const plane of ['xz', 'yz', 'xy'] as const) {
      const projected = projectOnto(plane);
      if (!projected.ok) throw new Error(`${plane}: ${projected.error}`);
      approximated += projected.stats.approximatedMembers ?? 0;
      restore3D();
      for (const cut of cutsOn(plane).filter((c) => c.elements > 0)) {
        const taken = sliceAt(plane, cut.value);
        if (!taken.ok) throw new Error(`${plane} = ${cut.value}: ${taken.error}`);
        const solved = modelStore.solve(false);
        if (typeof solved === 'string') expect(solved, `${plane} = ${cut.value}`).not.toMatch(/not connected to any member/);
        restore3D();
      }
    }
    expect(approximated).toBeGreaterThan(0);
  }, 120_000);
});
