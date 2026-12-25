import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resultsStore, uiStore } from '../../store';
import { createPhoneShell, type PhoneShell } from '../phone-shell.svelte';
import { proPhoneStage } from '../phone-stage.svelte';
import { PRO_TAB_STAGE, proCmds } from '../stages';
import { PRO_TAB_TITLE } from '../tab-title';
import { showResult } from '../show-result';

describe('a result picked', () => {
  let shell: PhoneShell;
  beforeEach(() => {
    uiStore.analysisMode = 'pro';
    resultsStore.clear();
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [] } as never);
    shell = createPhoneShell({ hasModel: () => true, solving: () => false, onSolve: () => {}, onReport: () => {}, clearTabError: () => {} });
  });
  afterEach(() => { resultsStore.clear(); uiStore.proActiveTab = 'nodes'; });

  it('opens the results panel over whichever was there', () => {
    for (const tab of ['settings', 'rcSheets', 'steelSheets', 'diagnostics', 'project', 'ai', 'advanced', 'nodes']) {
      uiStore.proActiveTab = tab;
      showResult('deformed');
      expect(uiStore.proActiveTab, tab).toBe('results');
      expect(resultsStore.diagramType).toBe('deformed');
    }
  });

  it('on a phone, leaves the head and the content on the same place, from any tab', () => {
    for (const tab of ['settings', 'project', 'ai', 'loads', 'rcSheets']) {
      uiStore.proActiveTab = tab;
      proPhoneStage.show('analyse');
      shell.run(shell.cmds.find((c) => c.id === 'deformed')!);
      expect([uiStore.proActiveTab, shell.here?.id, shell.gridOpen], tab).toEqual(['results', 'deformed', false]);
    }
  });

  it('stays drawn while another tab is open, without the head taking its name', () => {
    showResult('momentY');
    for (const tab of ['settings', 'diagnostics', 'nodes']) {
      uiStore.proActiveTab = tab;
      expect(shell.here?.diagram, tab).toBeUndefined();
    }
  });

  it('every place the panel can show has a name', () => {
    const tabs = new Set([...Object.keys(PRO_TAB_STAGE).filter((k) => !['desk', 'designData'].includes(k)), ...proCmds(shell.stages).flatMap((c) => (c.tab ? [c.tab] : []))]);
    expect([...tabs].filter((k) => !PRO_TAB_TITLE[k])).toEqual([]);
  });
});
