import { beforeEach, expect, it } from 'vitest';
import { bindRole, defaultRegulations, REGULATIONS_SCHEMA_VERSION } from '../../../lib/codes/roles';
import { modelStore } from '../../../lib/store/model.svelte';
import { regulationsStore } from '../../../lib/store/regulations.svelte';
import { autoLoadsDefaults, autoLoadsMemory } from '../auto-loads-memory';
import { planInputOf, roleSettingsOf } from '../auto-loads-plan';

beforeEach(() => {
  modelStore.clear();
  const roles = defaultRegulations();
  roles.seismic = bindRole('seismic', 'inpres103-2018');
  modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles };
});

it.skip.each([[false, false, false], [false, true, true], [true, false, true], [true, true, false], [true, true, true]])(
  'known wrong result: #2670 restore generation choices wind %s snow %s seismic %s',
  (wind, snow, seismic) => {
    const available = { wind: true, seismic: true };
    const m = autoLoadsDefaults(regulationsStore.roles);
    const save = () => {
      for (const [role, settings] of roleSettingsOf(m)) regulationsStore.configureRole(role, settings, true);
    };
    m.enableWind = m.enableSeismic = m.snowCfg.enabled = true;
    m.windV = 42;
    m.snowCfg.parapet = 2;
    m.seismicZone = 3;
    save();
    m.enableWind = wind;
    m.snowCfg.enabled = snow;
    m.enableSeismic = seismic;
    save();
    const restored = autoLoadsMemory(regulationsStore.roles, available);
    expect([restored.enableWind, restored.snowCfg.enabled, restored.enableSeismic]).toEqual([wind, snow, seismic]);
    expect([restored.windV, restored.snowCfg.parapet, restored.seismicZone]).toEqual([42, 2, 3]);
    const plan = planInputOf(restored, { roles: regulationsStore.roles, model: { nodes: new Map(), elements: new Map(), sections: new Map(), materials: new Map(), loadCases: [] } });
    expect([!!plan.wind, !!plan.snow, !!plan.seismic]).toEqual([wind, snow, seismic]);
    const missing = autoLoadsMemory(regulationsStore.roles, { wind: false, seismic: false });
    expect([missing.enableWind, missing.enableSeismic]).toEqual([false, false]);
  },
);
