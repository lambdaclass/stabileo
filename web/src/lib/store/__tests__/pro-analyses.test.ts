import { describe, it, expect, beforeEach } from 'vitest';
import { uiStore } from '../ui.svelte';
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

  it('groups every analysis once, and names its group', () => {
    expect(new Set(PRO_ANALYSES).size).toBe(PRO_ANALYSES.length);
    expect(PRO_ANALYSES).toEqual(['modal', 'timeHistory', 'harmonic', 'buckling', 'secondOrder', 'pushover', 'influenceLines', 'movingLoads']);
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
    expect(analyse.groups.map((g) => g.id)).toEqual(['run', 'advancedAnalysis', 'diagrams', 'output']);
    expect(analyse.groups.find((g) => g.id === 'run')!.cmds.map((c) => c.id)).toEqual(['solve', 'diagnostics']);
    const advanced = analyse.groups.find((g) => g.id === 'advancedAnalysis')!;
    expect(advanced.labelKey).toBe('proAnalysis.groupStudies');
    expect(advanced.menus!.map((m) => m.id)).toEqual(PRO_ANALYSIS_GROUPS.map((g) => g.id));
    for (const g of PRO_ANALYSIS_GROUPS) expect(advanced.menus!.find((m) => m.id === g.id)!.cmds.map((c) => c.id)).toEqual([...g.analyses]);
    expect(advanced.cmds.map((c) => c.id)).toEqual(PRO_ANALYSES);
    const harmonic = proCmds(stages).find((c) => c.id === 'harmonic')!;
    expect(harmonic.tab).toBe('advanced');
    harmonic.action!();
    uiStore.proActiveTab = 'advanced';
    expect(proAnalyses.view).toBe('harmonic');
    expect(harmonic.activeWhen!()).toBe(true);
  });
});
