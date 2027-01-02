import { sheetCode } from '../../store/rc-sheets.svelte';
import { openingChecks } from '../../store/special-elements';
import { beamPasses, slabPasses, toOpen, wallPasses } from './passes';

/** Where a pass stands with the structure it goes through. None of them says it is fine: that is the design's to say. */
export type PassState = 'fails' | 'steel' | 'notSolved' | 'noCheck' | 'otherCode' | 'small' | 'open' | 'ribbed' | 'wallSmall' | 'wallOpen';
export const BAD: ReadonlySet<PassState> = new Set(['fails']);
export const WAITS: ReadonlySet<PassState> = new Set(['steel', 'notSolved', 'noCheck', 'otherCode', 'open', 'ribbed', 'wallOpen']);

export function passStates(): Map<string, PassState> {
  const out = new Map<string, PassState>(), beams = beamPasses(), due = toOpen();
  if (beams.length) {
    const covered = sheetCode() === 'cirsoc201-2025', checks = new Map(openingChecks().map((c) => [c.entry.id, c]));
    for (const p of beams) {
      const c = checks.get(p.entry.id), state: PassState = !p.checked || !c ? 'noCheck' : !covered ? 'otherCode' : !c.design ? 'notSolved' : c.status === 'fail' ? 'fails' : 'steel';
      for (const m of p.meetings) out.set(m, state);
    }
  }
  const slabs = new Set(due.slabs.map((p) => p.meeting)), walls = new Set(due.walls.map((p) => p.meeting));
  for (const p of slabPasses()) out.set(p.meeting, slabs.has(p.meeting) ? 'open' : p.solid ? 'small' : 'ribbed');
  for (const p of wallPasses()) out.set(p.meeting, walls.has(p.meeting) ? 'wallOpen' : 'wallSmall');
  return out;
}
