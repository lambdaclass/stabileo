import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { LATERAL_CASES } from '../engine/detailing/service-reaction';

/**
 * The gravity cases shown and the wind and earthquake ones hidden, each a case to show from the
 * list: drawn together, every direction and sense of them crowds every member.
 */
export function showGravityCases(): void {
  const cases = modelStore.model.loadCases;
  uiStore.visibleLoadCases3D = cases.some((c) => LATERAL_CASES.has(c.type)) ? cases.filter((c) => !LATERAL_CASES.has(c.type)).map((c) => c.id) : null;
}
