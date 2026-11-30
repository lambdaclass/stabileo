import type { SelectMode } from '../store/ui.svelte';

export interface DiagramQuery {
  elementId: number;
  t: number;
  value: number;
  worldX: number;
  worldY: number;
  mode: SelectMode;
}

export function queryInMode(query: DiagramQuery | null, mode: SelectMode): DiagramQuery | null {
  return query && query.mode === mode ? query : null;
}
