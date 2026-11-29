import { it, expect } from 'vitest';
import { render } from 'svelte/server';
import WhatIfLoads from '../../../components/whatif/WhatIfLoads.svelte';
import { whatIf } from '../../store/whatif.svelte';
import { modelStore, uiStore } from '../../store';
import { fmtQ, unitQ } from '../../store/display-units.svelte';
import { t } from '../../i18n';

it.skip('known wrong result: #2491 identifies original prestress in the project force unit', () => {
  const units = uiStore.unitSystem;
  try {
    modelStore.clear();
    uiStore.unitSystem = 'MKS';
    const member = modelStore.addElement(modelStore.addNode(0, 0), modelStore.addNode(4, 0));
    modelStore.addLoadEntry({ type: 'prestress3d', data: { id: 0, elementId: member, force: 500, eI: 0, eM: 0.2, eJ: 0 } });
    whatIf.open();
    whatIf.setLoadFactor(0, 2);
    const chip = render(WhatIfLoads).body.match(/<div class="wif-item-title[^>]*>(.*?)<\/div>/s)?.[1];
    expect(chip).toContain('P=' + fmtQ(500, 'force') + ' ' + unitQ('force'));
    expect(chip).toContain(t('whatif.resp.original'));
  } finally { whatIf.abandon(); modelStore.clear(); uiStore.unitSystem = units; }
});
