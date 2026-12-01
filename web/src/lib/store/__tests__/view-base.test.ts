import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore, uiStore, historyStore } from '../index';
import { beginView, markViewLanded, restoreBase, viewBase, viewEdited, viewBadge, abandonView, storedViewTab } from '../view-base.svelte';
import { buildProjectFile } from '../file';
import { resetSwitchBackup } from '../switch-2d';

function spaceFrame() {
  modelStore.clear();
  historyStore.clear();
  uiStore.analysisMode = '3d';
  historyStore.pushState();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(4, 0, 3), d = modelStore.addNode(4, 5, 3);
  modelStore.addElement(a, b);
  modelStore.addElement(b, c);
  modelStore.addElement(c, d);
}

function showPartOfIt() {
  const kept = new Map([...modelStore.nodes].filter(([id]) => id <= 3));
  const elements = new Map([...modelStore.elements].filter(([, e]) => e.nodeJ <= 3 && e.nodeI <= 3));
  modelStore.replaceModelData(kept, elements, new Map(modelStore.supports), [...modelStore.loads]);
  uiStore.analysisMode = '2d';
}

describe('a tab that shows a reduced view of its own model', () => {
  beforeEach(() => { resetSwitchBackup(); spaceFrame(); });

  it('saves the whole model and its mode, not the view on screen', () => {
    beginView();
    showPartOfIt();
    markViewLanded();
    expect(modelStore.nodes.size).toBe(3);
    const file = buildProjectFile();
    expect(file.snapshot.nodes).toHaveLength(4);
    expect(file.snapshot.elements).toHaveLength(3);
    expect(file.analysisMode).toBe('3d');
    expect(file.appMode).toBe('basico');
  });

  it('saves an edited view as it is, as a saved session does', () => {
    beginView();
    showPartOfIt();
    markViewLanded();
    modelStore.updateNode(1, 1, 0, 0);
    const file = buildProjectFile();
    expect(file.snapshot.nodes).toHaveLength(3);
    expect(file.snapshot.nodes.find(([id]) => id === 1)?.[1].x).toBe(1);
    expect(file.analysisMode).toBe('2d');
  });

  it('counts a self-weight switch flipped in the view as an edit', () => {
    uiStore.includeSelfWeight = true;
    uiStore.selfWeightCaseId = null;
    beginView();
    showPartOfIt();
    markViewLanded();
    expect(viewEdited()).toBe(false);
    uiStore.includeSelfWeight = false;
    expect(viewEdited()).toBe(true);
    uiStore.includeSelfWeight = true;
    expect(viewEdited()).toBe(false);
    const tab = { modelSnapshot: modelStore.snapshot(), analysisMode: '2d', viewBase: viewBase.current!, simplified2D: null, includeSelfWeight: false, selfWeightCaseId: null };
    expect(storedViewTab(tab).viewBase, 'a session keeps the view whose weight was switched off').toBeDefined();
    expect(storedViewTab({ ...tab, includeSelfWeight: true }).viewBase).toBeUndefined();
  });

  it('starts the view with its own undo, and gives the base back with the base’s', () => {
    const undoBefore = historyStore.getStacks().undo.length;
    expect(undoBefore).toBeGreaterThan(0);
    beginView();
    showPartOfIt();
    markViewLanded();
    expect(historyStore.getStacks().undo).toHaveLength(0);
    expect(restoreBase()?.mode).toBe('3d');
    expect(modelStore.nodes.size).toBe(4);
    expect(uiStore.analysisMode).toBe('3d');
    expect(historyStore.getStacks().undo).toHaveLength(undoBefore);
    expect(viewBase.current).toBeNull();
  });

  it('tells an edited view from one only looked at', () => {
    beginView();
    showPartOfIt();
    markViewLanded();
    expect(viewEdited()).toBe(false);
    uiStore.analysisMode = '3d';
    expect(viewEdited()).toBe(false);
    modelStore.updateNode(1, 1, 0, 0);
    expect(viewEdited()).toBe(true);
  });

  it('keeps the first base through a second reduction, and drops a view that never landed', () => {
    beginView();
    showPartOfIt();
    markViewLanded();
    const first = viewBase.current;
    beginView();
    expect(viewBase.current).toBe(first);
    restoreBase();
    beginView();
    abandonView();
    expect(viewBase.current).toBeNull();
  });

  it('forgets the base when another model takes the tab', () => {
    beginView();
    showPartOfIt();
    markViewLanded();
    modelStore.clear();
    expect(viewBase.current).toBeNull();
  });

  it('a saved session keeps a view tab as its own model, unless the view was edited', () => {
    beginView();
    showPartOfIt();
    markViewLanded();
    const tab = { modelSnapshot: modelStore.snapshot(), analysisMode: '2d', viewBase: viewBase.current!, simplified2D: null, includeSelfWeight: uiStore.includeSelfWeight, selfWeightCaseId: uiStore.selfWeightCaseId };
    const kept = storedViewTab(tab);
    expect(kept.viewBase).toBeUndefined();
    expect(kept.analysisMode).toBe('3d');
    expect(kept.modelSnapshot.nodes).toHaveLength(4);

    modelStore.updateNode(1, 1, 0, 0);
    const edited = storedViewTab({ ...tab, modelSnapshot: modelStore.snapshot() });
    expect(edited.modelSnapshot.nodes).toHaveLength(3);
    expect(edited.viewBase?.undo.undo).toEqual([]);
  });

  it('reads its badge as the base mode, then the mode shown', () => {
    expect(viewBadge('pro', '3d')).toBe('PRO → 3D');
    expect(viewBadge('pro', '2d')).toBe('PRO → 2D');
    expect(viewBadge('3d', '2d')).toBe('3D → 2D');
    expect(viewBadge(undefined, 'pro')).toBe('PRO');
    expect(viewBadge(undefined, 'edu')).toBe('2D');
  });
});
