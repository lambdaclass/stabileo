import type { StoredRegulations } from '../../codes/roles';
import { autoLoadsMemory, type AutoLoadsMemory } from '../../../components/pro/auto-loads-memory';
import { roleSettingsOf } from '../../../components/pro/auto-loads-plan';

export function essentialSettings(m: AutoLoadsMemory): AutoLoadsMemory {
  const axes = new Set(m.windDirs.map((d) => d.slice(1)));
  return {
    ...m,
    windCaseSet: 'case1',
    windDirs: [...axes].map((a) => `+${a}` as AutoLoadsMemory['windDirs'][number]),
    livePatterns: 'none',
    seismicMethod: { ...m.seismicMethod, vertical: false, diagonal: false },
  };
}

export function essentialRegulations(stored: StoredRegulations, available: { wind: boolean; seismic: boolean }): StoredRegulations {
  const memory = essentialSettings(autoLoadsMemory(stored.roles, available));
  const roles = structuredClone(stored.roles);
  for (const [role, saved] of roleSettingsOf(memory)) roles[role] = { ...roles[role], settings: { ...roles[role].settings, ...saved } };
  return { ...stored, roles };
}
