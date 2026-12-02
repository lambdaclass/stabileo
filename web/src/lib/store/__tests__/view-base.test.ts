import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'svelte/server';
import LoadsTable from '../../../components/tables/LoadsTable.svelte';
import { t } from '../../i18n';
import { modelStore, uiStore, historyStore } from '../index';
import { beginView, markViewLanded, restoreBase, viewBase, viewEdited, viewBadge, abandonView, storedViewTab, chooseSelfWeightCase } from '../view-base.svelte';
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

  it('saves the base after the self-weight switch is flipped in the view, with the switch as the view ends', () => {
    uiStore.includeSelfWeight = true;
    uiStore.selfWeightCaseId = null;
    beginView();
    showPartOfIt();
    markViewLanded();
    uiStore.includeSelfWeight = false;
    expect(viewEdited()).toBe(false);
    const file = buildProjectFile();
    expect(file.snapshot.nodes).toHaveLength(4);
    expect(file.analysisMode).toBe('3d');
    expect(file.includeSelfWeight).toBe(false);

    const tab = { modelSnapshot: modelStore.snapshot(), analysisMode: '2d', viewBase: viewBase.current!, simplified2D: null, includeSelfWeight: false, selfWeightCaseId: null };
    const stored = storedViewTab(tab);
    expect(stored.viewBase).toBeUndefined();
    expect(stored.modelSnapshot.nodes).toHaveLength(4);
    expect(stored.includeSelfWeight).toBe(false);
    expect(storedViewTab({ ...tab, includeSelfWeight: true }).includeSelfWeight).toBe(true);

    restoreBase();
    expect(modelStore.nodes.size).toBe(4);
    expect(uiStore.includeSelfWeight, 'leaving the view keeps the switch too').toBe(false);
  });

  it('reads a view stamped with the switch in front of the model, or without it, as landed', () => {
    uiStore.includeSelfWeight = true;
    uiStore.selfWeightCaseId = null;
    beginView();
    showPartOfIt();
    markViewLanded();
    const geometry = viewBase.current!.landed;
    const tab = { modelSnapshot: modelStore.snapshot(), analysisMode: '2d', simplified2D: null, includeSelfWeight: false, selfWeightCaseId: null };
    const older = storedViewTab({ ...tab, viewBase: { ...viewBase.current!, landed: `true|${geometry}`, landedWeight: undefined } });
    expect(older.viewBase).toBeUndefined();
    expect(older.modelSnapshot.nodes).toHaveLength(4);
    expect(older.includeSelfWeight, 'the stamp said on, the view ends off').toBe(false);
    const oldest = storedViewTab({ ...tab, viewBase: { ...viewBase.current!, landed: geometry, landedWeight: undefined } });
    expect(oldest.viewBase).toBeUndefined();
    expect(oldest.includeSelfWeight, 'with no stamp the base keeps its own').toBe(true);

    viewBase.adopt({ ...viewBase.current!, landed: `true|${geometry}`, landedWeight: undefined });
    expect(viewBase.current!.landed).toBe(geometry);
    expect(viewBase.current!.landedWeight).toBe('true|');
  });

  it('a PRO base takes the switch flipped in its Basic view as its own plain self-weight rule', () => {
    modelStore.clear();
    uiStore.analysisMode = 'pro';
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0), c = modelStore.addNode(4, 4, 0), d = modelStore.addNode(0, 4, 0);
    modelStore.addQuad([a, b, c, d], 1, 0.2);
    const dead = modelStore.model.loadCases.find((lc) => lc.type === 'D')!.id;
    modelStore.restore({ ...modelStore.snapshot(), analysis: { selfWeight: [{ caseId: dead, direction: 'Z', factor: -1 }] } });
    uiStore.includeSelfWeight = true;
    uiStore.selfWeightCaseId = dead;
    beginView();
    modelStore.restore({ ...modelStore.snapshot(), quads: [], analysis: undefined, analysisMode: '3d' });
    uiStore.analysisMode = '3d';
    markViewLanded();

    uiStore.includeSelfWeight = false;
    const off = buildProjectFile();
    expect(off.snapshot.quads).toHaveLength(1);
    expect(off.appMode).toBe('pro');
    expect(off.snapshot.analysis?.selfWeight).toEqual([]);

    uiStore.includeSelfWeight = true;
    expect(buildProjectFile().snapshot.analysis?.selfWeight).toEqual([{ caseId: dead, direction: 'Z', factor: -1 }]);
  });

  it('a PRO base with a rule Basic cannot state never keeps it under a switch turned off in the view, and gets a rule when it is turned on', () => {
    const proSlab = (selfWeight: Array<{ caseId: number; direction: 'Z'; factor: number }> | undefined, on: boolean) => {
      modelStore.clear();
      uiStore.analysisMode = 'pro';
      const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0), c = modelStore.addNode(4, 4, 0), d = modelStore.addNode(0, 4, 0);
      modelStore.addQuad([a, b, c, d], 1, 0.2);
      const dead = modelStore.model.loadCases.find((lc) => lc.type === 'D')!.id;
      modelStore.restore({ ...modelStore.snapshot(), analysis: { selfWeight: selfWeight?.map((r) => ({ ...r, caseId: dead })) } });
      uiStore.includeSelfWeight = on;
      uiStore.selfWeightCaseId = on ? dead : null;
      beginView();
      modelStore.restore({ ...modelStore.snapshot(), quads: [], analysis: undefined, analysisMode: '3d' });
      uiStore.analysisMode = '3d';
      uiStore.includeSelfWeight = on;
      uiStore.selfWeightCaseId = on ? dead : null;
      markViewLanded();
      return dead;
    };
    const heavier = [{ caseId: 0, direction: 'Z' as const, factor: -1.2 }];

    proSlab(heavier, true);
    uiStore.includeSelfWeight = false;
    const off = buildProjectFile();
    expect(off.includeSelfWeight).toBe(false);
    expect(off.snapshot.analysis?.selfWeight, 'saved: the switch is off and no rule is left to apply the weight').toEqual([]);
    restoreBase();
    expect(uiStore.includeSelfWeight).toBe(false);
    expect(modelStore.analysis?.selfWeight, 'back in PRO: no weight either').toEqual([]);

    let dead = proSlab(heavier, false);
    uiStore.includeSelfWeight = true;
    const on = buildProjectFile();
    expect(on.includeSelfWeight).toBe(true);
    expect(on.snapshot.analysis?.selfWeight, 'turned on, the custom rule is the weight').toEqual([{ caseId: dead, direction: 'Z', factor: -1.2 }]);
    restoreBase();
    expect(uiStore.includeSelfWeight).toBe(true);
    expect(modelStore.analysis?.selfWeight).toEqual([{ caseId: dead, direction: 'Z', factor: -1.2 }]);

    dead = proSlab(undefined, false);
    uiStore.includeSelfWeight = true;
    expect(buildProjectFile().snapshot.analysis?.selfWeight, 'no rule yet: the plain one is written').toEqual([{ caseId: dead, direction: 'Z', factor: -1 }]);
    restoreBase();
    expect(uiStore.includeSelfWeight).toBe(true);
    expect(modelStore.analysis?.selfWeight).toEqual([{ caseId: dead, direction: 'Z', factor: -1 }]);
  });

  it('a case picked in the view moves a custom rule on one case there, factor and scope kept; a rule over several cases refuses the pick', () => {
    const proSlab = (rule: (dead: number, live: number) => Array<{ caseId: number; direction: 'Z'; factor: number; groupId?: number }>) => {
      modelStore.clear();
      uiStore.analysisMode = 'pro';
      const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0), c = modelStore.addNode(4, 4, 0), d = modelStore.addNode(0, 4, 0);
      modelStore.addQuad([a, b, c, d], 1, 0.2);
      const dead = modelStore.model.loadCases.find((lc) => lc.type === 'D')!.id;
      const live = modelStore.model.loadCases.find((lc) => lc.type === 'L')!.id;
      modelStore.restore({ ...modelStore.snapshot(), analysis: { selfWeight: rule(dead, live) } });
      uiStore.includeSelfWeight = false;
      uiStore.selfWeightCaseId = null;
      beginView();
      modelStore.restore({ ...modelStore.snapshot(), quads: [], analysis: undefined, analysisMode: '3d' });
      uiStore.analysisMode = '3d';
      markViewLanded();
      return { dead, live };
    };

    const caseSelect = () => {
      uiStore.loadCasesEnabled = true;
      return /<span class="sw-case-wrap[^>]*>\s*<select class="sw-case[^>]*>/.exec(render(LoadsTable).body)![0];
    };
    let { live } = proSlab((dead) => [{ caseId: dead, direction: 'Z', factor: -1.2, groupId: 7 }]);
    uiStore.includeSelfWeight = true;
    expect(caseSelect()).not.toContain('disabled');
    expect(caseSelect()).not.toContain('title=');
    expect(chooseSelfWeightCase(live)).toBe(true);
    expect(buildProjectFile().snapshot.analysis?.selfWeight).toEqual([{ caseId: live, direction: 'Z', factor: -1.2, groupId: 7 }]);
    restoreBase();
    expect(modelStore.analysis?.selfWeight).toEqual([{ caseId: live, direction: 'Z', factor: -1.2, groupId: 7 }]);

    const spread = proSlab((dead, l) => [{ caseId: dead, direction: 'Z', factor: -1.2 }, { caseId: l, direction: 'Z', factor: -0.5 }]);
    ({ live } = spread);
    uiStore.includeSelfWeight = true;
    const toasts = uiStore.toasts.length;
    expect(chooseSelfWeightCase(live)).toBe(false);
    expect(uiStore.selfWeightCaseId).toBe(null);
    expect(uiStore.toasts.length).toBe(toasts + 1);
    expect(caseSelect()).toContain('disabled');
    expect(caseSelect()).toMatch(new RegExp(`^<span class="sw-case-wrap[^>]*title="${t('view.selfWeightCaseLocked')}"[^>]*>`));
    expect(/<select[^>]*>/.exec(caseSelect())![0]).not.toContain('title=');
    expect(buildProjectFile().snapshot.analysis?.selfWeight).toEqual([{ caseId: spread.dead, direction: 'Z', factor: -1.2 }, { caseId: live, direction: 'Z', factor: -0.5 }]);
    uiStore.loadCasesEnabled = false;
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
