import { detailingStore } from '../../store/detailing.svelte';
import { sheetDocuments } from '../../store/rc-sheets-documents';
import type { StructurePiece } from '../structure';

export interface PlannedBar { mark: string; diameterMm: number; quantity: number; length: number; shape: string }
export interface PlannedRebar { bars: PlannedBar[]; text: string[]; outdated: boolean }

/** The reinforcement the project designed for a piece: its bending schedule, or what its reinforcement sheet adopted. */
export function plannedRebar(p: StructurePiece): PlannedRebar {
  const mine = new Set(p.elements), bars: PlannedBar[] = [];
  for (const a of detailingStore.assemblies) {
    if (!a.elementIds.some((id) => mine.has(id))) continue;
    for (const m of a.marks) bars.push({ mark: m.mark, diameterMm: m.diameterMm, quantity: m.quantity, length: m.cuttingLength, shape: m.shape });
  }
  const sheets = sheetDocuments?.ifc([], new Map<number, { fail: boolean; open: boolean }>(), () => ({ fail: false, open: false }));
  const text = new Set<string>();
  for (const id of p.elements) { const s = sheets?.members.get(id); if (s) text.add(s.bars); }
  if ((p.kind === 'slab' || p.kind === 'wall') && sheets) { const r = sheets.surfaceProps(p.kind as 'slab' | 'wall', p.mark).Reinforcement; if (typeof r === 'string') text.add(r); }
  return { bars: bars.sort((a, b) => a.mark.localeCompare(b.mark, undefined, { numeric: true })), text: [...text], outdated: detailingStore.modelStale };
}
