import { architecture } from '../../store/architecture';
import { exportProjectIfc } from '../../store/ifc-export';
import { verificationStore } from '../../store/verification.svelte';
import { currentBuilding } from '../project';
import { withArchitecture } from './write';

/** The whole building as IFC4: the structure as PRO exports it, and the architecture with it. */
export function exportBuildingIfc(tr: Parameters<typeof exportProjectIfc>[0], locale: string, name: string): string {
  const spans = new Map<number, string>();
  for (const c of verificationStore.contexts.values()) if (c.span) for (const id of c.span.elements) spans.set(id, c.span.key);
  return withArchitecture(exportProjectIfc(tr, locale, name), currentBuilding(), architecture(), (id) => spans.get(id));
}
