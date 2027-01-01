import { describe, it, expect, beforeEach } from 'vitest';
import { uiStore } from '../ui.svelte';
import { modelStore } from '../model.svelte';
import { historyStore } from '../history.svelte';
import { proAnalyses, PRO_ANALYSES, PRO_ANALYSIS_GROUPS, analysisGroup, analysisGroupLabel } from '../pro-analyses.svelte';
import { buildProStages, proCmds } from '../../pro/stages';

beforeEach(() => {
  uiStore.proActiveTab = 'nodes';
  uiStore.proPanelVisible = false;
});

describe('PRO analyses', () => {
  it('opens an analysis in the advanced panel, shown', () => {
    proAnalyses.open('buckling');
    expect(uiStore.proActiveTab).toBe('advanced');
    expect(uiStore.proPanelVisible).toBe(true);
    expect(proAnalyses.view).toBe('buckling');
    expect(proAnalyses.isOpen('buckling')).toBe(true);
    expect(proAnalyses.isOpen('modal')).toBe(false);
  });

  it('is not open while another panel is shown', () => {
    proAnalyses.open('pushover');
    uiStore.proActiveTab = 'loads';
    expect(proAnalyses.isOpen('pushover')).toBe(false);
  });

  it('is not open while the panel is hidden, though the analysis stays selected', () => {
    proAnalyses.open('secondOrder');
    expect(proAnalyses.isOpen('secondOrder')).toBe(true);
    uiStore.proPanelVisible = false;
    expect(uiStore.proActiveTab).toBe('advanced');
    expect(proAnalyses.view).toBe('secondOrder');
    expect(proAnalyses.isOpen('secondOrder')).toBe(false);
  });

  it('groups every analysis once, and names its group', () => {
    expect(new Set(PRO_ANALYSES).size).toBe(PRO_ANALYSES.length);
    expect(PRO_ANALYSES).toEqual(['modal', 'timeHistory', 'harmonic', 'buckling', 'secondOrder', 'pushover', 'staged', 'influenceLines', 'movingLoads']);
    expect(analysisGroup('harmonic')).toBe('dynamics');
    expect(analysisGroup('secondOrder')).toBe('stability');
    expect(analysisGroupLabel('movingLoads')).toBe('proAnalysis.groupMoving');
  });

  it('asks Loads for its mass and spectra section once', () => {
    proAnalyses.openMassAndSpectra();
    expect(uiStore.proActiveTab).toBe('loads');
    expect(proAnalyses.takeLoadsSection()).toBe('dynamics');
    expect(proAnalyses.takeLoadsSection()).toBeNull();
  });

  it('puts the three groups in the Analyse stage as menus under one label, each command opening its analysis', () => {
    const stages = buildProStages({
      design: true, solved: true, canSolve: true, canReport: true, onSolve: () => {}, onReport: () => {},
      onRebar3D: () => {}, canRebar3D: () => true, rebar3DMissingSteps: () => [],
    });
    const analyse = stages.find((s) => s.id === 'analyse')!;
    expect(analyse.groups.map((g) => g.id)).toEqual(['run', 'advancedAnalysis', 'diagrams', 'sheets', 'export']);
    expect(analyse.groups.find((g) => g.id === 'sheets')!.cmds.map((c) => c.id)).toEqual(['steelSheets', ...(__PUBLIC_FEATURES__.proRcSheets ? ['rcSheets'] : []), 'masonrySheets', 'otherSheets']);
    expect(analyse.groups.find((g) => g.id === 'run')!.cmds.map((c) => c.id)).toEqual(['solve', 'diagnostics']);
    const advanced = analyse.groups.find((g) => g.id === 'advancedAnalysis')!;
    expect(advanced.labelKey).toBe('proAnalysis.groupStudies');
    expect(advanced.menus!.map((m) => m.id)).toEqual(PRO_ANALYSIS_GROUPS.map((g) => g.id));
    for (const g of PRO_ANALYSIS_GROUPS) expect(advanced.menus!.find((m) => m.id === g.id)!.cmds.map((c) => c.id)).toEqual([...g.analyses]);
    expect(advanced.cmds.map((c) => c.id)).toEqual(PRO_ANALYSES);
    for (const a of PRO_ANALYSES) {
      const cmd = proCmds(stages).find((c) => c.id === a)!;
      expect(cmd.tab).toBe('advanced');
      const other = PRO_ANALYSES.find((x) => x !== a)!;
      proAnalyses.view = other;
      uiStore.proActiveTab = 'loads';
      uiStore.proPanelVisible = false;
      expect(cmd.activeWhen!(), `${a} is not active before it is invoked`).toBe(false);
      cmd.action!();
      expect(uiStore.proActiveTab, a).toBe('advanced');
      expect(uiStore.proPanelVisible, a).toBe(true);
      expect(proAnalyses.view, a).toBe(a);
      expect(cmd.activeWhen!(), a).toBe(true);
      expect(proCmds(stages).find((c) => c.id === other)!.activeWhen!(), `${other} is not active with ${a} shown`).toBe(false);
    }
  });

  it('keeps the mass report only for the project and model it was computed on', () => {
    modelStore.clear();
    proAnalyses.massReport = { totals: [] } as never;
    expect(proAnalyses.massReport).not.toBeNull();
    modelStore.clear();
    expect(proAnalyses.massReport, 'another project does not show this one\'s mass').toBeNull();
  });

  it('drops the mass breakdown when the model is edited or an edit is undone', () => {
    modelStore.clear();
    historyStore.clear();
    proAnalyses.massReport = { totals: [] } as never;
    expect(proAnalyses.massReport).not.toBeNull();
    modelStore.addNode(0, 0, 0);
    expect(proAnalyses.massReport, 'an edit retires the earlier model\'s mass').toBeNull();
    proAnalyses.massReport = { totals: [] } as never;
    expect(proAnalyses.massReport).not.toBeNull();
    historyStore.undo();
    expect(proAnalyses.massReport, 'an undo retires it too').toBeNull();
  });

  it('keeps staged construction stages for the project they were written for', () => {
    modelStore.clear();
    proAnalyses.stages = [{ name: 'S1', elementsAdded: [1], elementsRemoved: [], platesAdded: [], platesRemoved: [], quadsAdded: [], quadsRemoved: [], caseIds: [1] }];
    expect(proAnalyses.stages.map((s) => s.name)).toEqual(['S1']);
    modelStore.clear();
    expect(proAnalyses.stages).toEqual([]);
  });
});
