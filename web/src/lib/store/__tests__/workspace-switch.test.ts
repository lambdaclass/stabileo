import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { tabManager } from '../tabs.svelte';
import { resultsStore } from '../results.svelte';
import type { ModelSnapshot } from '../history.svelte';
import type { AnalysisResults } from '../model.svelte';
import type { AnalysisResults3D } from '../../engine/types-3d';
import {
  basicCopySnapshot, basicSelfWeight, currentWorkspace, enterPlane, enterPro, enterSpace,
  leaveProInPlace, moveCutToNewTab, needsBasicCopy, openBasicCopy, proOnlyContent, viewNoticeClosable,
  viewProInBasic,
} from '../workspace-switch';
import { hasBackup, sliceAt } from '../switch-2d';

function portal2D() {
  modelStore.addNode(0, 0);
  modelStore.addNode(0, 4);
  modelStore.addNode(6, 4);
  modelStore.addNode(6, 0);
  modelStore.addElement(1, 2, 'frame');
  modelStore.addElement(2, 3, 'frame');
  modelStore.addElement(3, 4, 'frame');
  modelStore.addSupport(1, 'fixed');
  modelStore.addSupport(4, 'fixed');
}

function twoPostsAndABeam() {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3);
  const c = modelStore.addNode(0, 5, 0), d = modelStore.addNode(0, 5, 3);
  modelStore.addElement(a, b, 'frame');
  modelStore.addElement(c, d, 'frame');
  modelStore.addElement(b, d, 'frame');
}

const geometry = () => ({
  nodes: [...modelStore.nodes.values()].map((n) => [n.x, n.y, n.z ?? 0]),
  elements: [...modelStore.elements.values()].map((e) => [e.nodeI, e.nodeJ]),
  supports: modelStore.supports.size,
});

describe('one model, three ways of working on it', () => {
  beforeEach(() => {
    tabManager.init();
    uiStore.analysisMode = '2d';
    modelStore.clear();
  });

  it('goes up from 2D to 3D to PRO and back down without touching the model', () => {
    portal2D();
    const before = geometry();
    expect(currentWorkspace()).toBe('plane');

    enterSpace();
    expect(currentWorkspace()).toBe('space');
    enterPro();
    expect(currentWorkspace()).toBe('pro');
    expect(geometry()).toEqual(before);
    expect(needsBasicCopy()).toBe(false);

    leaveProInPlace();
    expect(currentWorkspace()).toBe('space');
    expect(enterPlane()).toBe('done');
    expect(currentWorkspace()).toBe('plane');
    expect(geometry()).toEqual(before);
  });

  it('drops a solution taken in the plane, and a stale space one, on the way up to space', () => {
    portal2D();
    enterSpace();
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [] } as unknown as AnalysisResults3D);
    expect(enterPlane()).toBe('done');
    resultsStore.setResults({ displacements: [], reactions: [], elementForces: [] } as unknown as AnalysisResults);

    enterSpace();
    expect(currentWorkspace()).toBe('space');
    expect(resultsStore.results).toBeNull();
    expect(resultsStore.results3D).toBeNull();
  });

  it('gives an empty model PRO’s material pair, and leaves a model with members as it is', () => {
    enterPro();
    expect(modelStore.materials.size).toBeGreaterThan(1);
    modelStore.clear();
    uiStore.analysisMode = '2d';
    portal2D();
    const materials = modelStore.materials.size;
    enterPro();
    expect(modelStore.materials.size).toBe(materials);
  });
});

describe('what PRO holds that Basic computes differently', () => {
  beforeEach(() => {
    tabManager.init();
    uiStore.analysisMode = 'pro';
    modelStore.clear();
  });

  it('reads a plain gravity rule as Basic’s toggle, and anything else as a difference', () => {
    expect(basicSelfWeight([])).toEqual({ on: false, caseId: null });
    expect(basicSelfWeight([{ caseId: 2, direction: 'Z', factor: -1 }])).toEqual({ on: true, caseId: 2 });
    expect(basicSelfWeight([{ caseId: 2, direction: 'Z', factor: -1, groupId: 1 }])).toBeNull();
    expect(basicSelfWeight([{ caseId: 2, direction: 'X', factor: 1 }])).toBeNull();
    expect(basicSelfWeight([{ caseId: 1, direction: 'Z', factor: -1 }, { caseId: 2, direction: 'Z', factor: -1 }])).toBeNull();
  });

  it('leaves Basic’s self-weight off when PRO’s rule is one Basic cannot state', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    modelStore.addElement(a, b, 'frame');
    const rules = [
      [{ caseId: 1, direction: 'Z', factor: -1, groupId: 1 }],
      [{ caseId: 1, direction: 'X', factor: 1 }],
      [{ caseId: 1, direction: 'Z', factor: -1 }, { caseId: 2, direction: 'Z', factor: -1 }],
    ] as const;
    for (const rule of rules) {
      const proTab = tabManager.activeTabId!;
      modelStore.restore({ ...modelStore.snapshot(), analysis: { selfWeight: rule.map((r) => ({ ...r })) } });
      uiStore.includeSelfWeight = true;
      uiStore.selfWeightCaseId = 1;
      openBasicCopy('Basic');
      expect(uiStore.includeSelfWeight, JSON.stringify(rule)).toBe(false);
      expect(uiStore.selfWeightCaseId).toBeNull();
      tabManager.switchTab(proTab);
    }
  });

  it('counts shells and constraints, and asks for a copy when there are any', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    const c = modelStore.addNode(4, 4, 0), d = modelStore.addNode(0, 4, 0);
    modelStore.addQuad([a, b, c, d], 1, 0.2);
    expect(proOnlyContent().shells).toBe(1);
    expect(needsBasicCopy()).toBe(true);
  });

  it('says which beams it could not join to the slab because they cannot be weighed', () => {
    const snap: ModelSnapshot = {
      ...modelStore.snapshot(),
      nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 2, y: 0, z: 0 }], [3, { id: 3, x: 2, y: 2, z: 0 }], [4, { id: 4, x: 0, y: 2, z: 0 }]],
      materials: [[1, { id: 1, name: 'H-25', e: 30000, nu: 0.2, rho: 25 }]],
      sections: [[1, { id: 1, name: 'Drawn', a: 0.03, iy: 2.5e-5, iz: 2.25e-4, j: 8e-5, b: 0.3, h: 0.1, drawn: { version: 1, parts: [] } } as never]],
      elements: [[7, { id: 7, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: { my: false, mz: false, t: false }, releaseJ: { my: false, mz: false, t: false } }]],
      quads: [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }]],
      loads: [],
    };
    const before = uiStore.toasts.length;
    basicCopySnapshot(snap);
    expect(uiStore.toasts.slice(before).map((x) => [x.type, x.message])).toEqual([['error', expect.stringContaining('7')]]);
    expect(uiStore.toasts.at(-1)!.message).toContain('cannot be weighed');
  });

  it('copies the model without shells, their loads, constraints or a PRO self-weight rule', () => {
    const snap: ModelSnapshot = {
      ...modelStore.snapshot(),
      plates: [[1, { id: 1, nodes: [1, 2, 3], materialId: 1, thickness: 0.2 }]],
      quads: [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }]],
      constraints: [{ type: 'rigidDiaphragm' }],
      loads: [
        { type: 'surface3d', data: { quadId: 1, q: -2 } },
        { type: 'nodal3d', data: { nodeId: 1, fz: -10 } },
      ],
      groups: [[1, { id: 1, name: 'slab', kind: 'custom', origin: 'user', members: { elements: [3], quads: [1] } }]],
      analysis: { selfWeight: [{ caseId: 1, direction: 'Z', factor: -1, groupId: 1 }] },
    };
    const copy = basicCopySnapshot(snap);
    expect(copy.plates).toEqual([]);
    expect(copy.quads).toEqual([]);
    expect(copy.constraints).toEqual([]);
    expect(copy.loads.map((l) => l.type)).toEqual(['nodal3d']);
    expect(copy.groups?.[0]?.[1].members).toEqual({ elements: [3], plates: undefined, quads: undefined });
    expect(copy.analysis).toBeUndefined();
  });

  it('opens the copy in a new tab and leaves the PRO tab as it was', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    const c = modelStore.addNode(4, 4, 0), d = modelStore.addNode(0, 4, 0);
    modelStore.addQuad([a, b, c, d], 1, 0.2);
    const tabsBefore = tabManager.tabs.length;
    const proTab = tabManager.activeTabId;

    openBasicCopy('Basic');
    expect(tabManager.tabs.length).toBe(tabsBefore + 1);
    expect(tabManager.activeTabId).not.toBe(proTab);
    expect(currentWorkspace()).toBe('space');
    expect(modelStore.quads.size).toBe(0);
    expect(modelStore.nodes.size).toBe(4);

    tabManager.switchTab(proTab!);
    expect(currentWorkspace()).toBe('pro');
    expect(modelStore.quads.size).toBe(1);
  });
});

describe('a cut into the plane goes to its own tab', () => {
  beforeEach(() => {
    tabManager.init();
    uiStore.analysisMode = '3d';
    modelStore.clear();
  });

  it('keeps the space model in its tab, and the cut and its banner in the new one', () => {
    twoPostsAndABeam();
    const spaceTab = tabManager.activeTabId!;

    expect(sliceAt('xz', 0).ok).toBe(true);
    moveCutToNewTab('2D');

    expect(tabManager.activeTabId).not.toBe(spaceTab);
    expect(currentWorkspace()).toBe('plane');
    expect(modelStore.elements.size).toBe(1);
    expect(uiStore.simplified2DStats?.offset).toBe(0);
    expect(uiStore.simplified2DMode, 'the new tab is there to edit the cut').toBe(false);
    const cutTab = tabManager.activeTabId!;

    tabManager.switchTab(spaceTab);
    expect(currentWorkspace()).toBe('space');
    expect(modelStore.elements.size).toBe(3);
    expect(uiStore.simplified2DMode).toBe(false);

    tabManager.switchTab(cutTab);
    expect(uiStore.simplified2DStats?.offset).toBe(0);
    expect(uiStore.simplified2DMode).toBe(false);

    enterSpace();
    expect(currentWorkspace()).toBe('space');
    expect(uiStore.simplified2DStats, 'a cut taken up to space is a model of its own').toBeNull();
  });
});

describe('a cut kept without a view, taken up to PRO', () => {
  beforeEach(() => {
    tabManager.init();
    uiStore.analysisMode = '3d';
    modelStore.clear();
  });

  it('brings the space model back, not the slice', () => {
    twoPostsAndABeam();
    expect(sliceAt('xz', 0).ok).toBe(true);
    expect(modelStore.elements.size).toBe(1);
    expect(hasBackup()).toBe(true);

    enterPro();
    expect(currentWorkspace()).toBe('pro');
    expect(modelStore.elements.size).toBe(3);
    expect(hasBackup()).toBe(false);
    expect(uiStore.simplified2DStats).toBeNull();
  });

  it('taken up to space, brings the space model back without the slice’s solution or a stale space one', () => {
    twoPostsAndABeam();
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [] } as unknown as AnalysisResults3D);
    expect(sliceAt('xz', 0).ok).toBe(true);
    resultsStore.setResults({ displacements: [], reactions: [], elementForces: [] } as unknown as AnalysisResults);
    expect(hasBackup()).toBe(true);

    enterSpace();
    expect(currentWorkspace()).toBe('space');
    expect(modelStore.elements.size).toBe(3);
    expect(resultsStore.results).toBeNull();
    expect(resultsStore.results3D).toBeNull();
  });
});

describe('which view notices may be closed', () => {
  beforeEach(() => {
    tabManager.init();
    uiStore.analysisMode = 'pro';
    modelStore.clear();
  });

  const slabOnPosts = () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    const c = modelStore.addNode(4, 4, 0), d = modelStore.addNode(0, 4, 0);
    modelStore.addQuad([a, b, c, d], 1, 0.2);
  };

  it('a view that only reads shells as members may be closed', () => {
    slabOnPosts();
    viewProInBasic();
    expect(viewNoticeClosable()).toBe(true);
  });

  it('a view that leaves out part of the PRO model may not', () => {
    slabOnPosts();
    modelStore.restore({ ...modelStore.snapshot(), analysis: { selfWeight: [{ caseId: 1, direction: 'Z', factor: -1, groupId: 1 }] } });
    viewProInBasic();
    expect(viewNoticeClosable()).toBe(false);
  });

  it('a cut may not, for as long as it is on screen', () => {
    uiStore.analysisMode = '3d';
    twoPostsAndABeam();
    expect(sliceAt('xz', 0).ok).toBe(true);
    expect(uiStore.simplified2DStats?.offset).toBe(0);
    expect(viewNoticeClosable()).toBe(false);
  });
});
