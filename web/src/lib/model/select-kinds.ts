import type { SelectMode } from '../store/ui.svelte';

/** The kinds a click or a drag can pick up, in the order they are offered. */
export const SELECT_KINDS = [
  { id: 'elements', key: 'float.selectElements', hint: 'float.selectElementsHint' },
  { id: 'nodes', key: 'float.selectNodes', hint: 'float.selectNodesHint' },
  { id: 'shells', key: 'float.selectShells', hint: 'float.selectShellsHint' },
  { id: 'supports', key: 'float.selectSupports', hint: 'float.selectSupportsHint' },
  { id: 'loads', key: 'float.selectLoads', hint: 'float.selectLoadsHint' },
] as const satisfies ReadonlyArray<{ id: SelectMode; key: string; hint: string }>;

/** Shells are PRO's alone: Basic has no plates to pick. */
export function selectKindsFor(pro: boolean) {
  return pro ? SELECT_KINDS : SELECT_KINDS.filter((k) => k.id !== 'shells');
}
