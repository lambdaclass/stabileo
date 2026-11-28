import { deadComponentLoad, findDeadEntry } from '../../lib/codes/cirsoc101/dead-loads';
import { msg, type EngineMessage } from '../../lib/codes/message';
import type { DeadComponent } from '../../lib/engine/loads/load-plan';
import type { DeadRow } from './auto-loads-sections';

export function resolveDeadRow(row: DeadRow): {
  component: DeadComponent; notes: EngineMessage[]; perVolume: boolean; battens: boolean;
} {
  const defaults = { notes: [], perVolume: false, battens: false };
  const labelKey = 'loads.dead.custom';
  if (row.entryKey === null) return { ...defaults, component: { labelKey, q: row.q } };
  const entry = findDeadEntry(row.entryKey);
  if (!entry) {
    const error = msg('loadPlan.blocked.unknownDeadEntry', { key: row.entryKey });
    return { ...defaults, component: { labelKey, q: null, error } };
  }
  const load = deadComponentLoad(entry, { thicknessM: row.thickness, onBattens: row.onBattens });
  return {
    component: load.error ? { labelKey: entry.labelKey, q: null, error: load.error } : { labelKey: entry.labelKey, q: load.qKNm2 },
    notes: load.notes, perVolume: entry.areaKNm2 === null, battens: !!entry.battenDeduction,
  };
}

export const deadComponent = (row: DeadRow) => resolveDeadRow(row).component;
