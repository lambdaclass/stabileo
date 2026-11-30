import type { SelectMode } from '../store/ui.svelte';
import type { DiagramType } from '../store/results.svelte';

export interface DiagramQuery {
  elementId: number;
  t: number;
  value: number;
  worldX: number;
  worldY: number;
  mode: SelectMode;
  diagram: DiagramType;
}

export function queryInMode(query: DiagramQuery | null, mode: SelectMode, drawn: DiagramType): DiagramQuery | null {
  return query && query.mode === mode && query.diagram === drawn ? query : null;
}
