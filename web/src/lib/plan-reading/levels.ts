/** The building's first levels from its plan sheets: their titles where they say, a 3 m floor otherwise. */
import { newId } from './ops';
import type { PlanLevel, PlanSheet } from './types';

export const DEFAULT_STOREY_M = 3;

export function initialLevels(sheets: readonly PlanSheet[]): PlanLevel[] {
  const out: PlanLevel[] = [];
  let z = 0;
  for (const s of sheets.filter((x) => x.role === 'plan')) {
    const h = s.levelHint?.heightM ?? DEFAULT_STOREY_M;
    const repeats = s.levelHint?.repeats ?? 1;
    const elevationM = s.levelHint?.elevationM ?? z;
    out.push({ id: newId('l'), name: s.levelHint?.name ?? s.name, elevationM, heightM: h, sheetId: s.id, repeats });
    z = elevationM + repeats * h;
  }
  return out;
}
