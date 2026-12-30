import { jurisdictionOfOption } from '../codes/jurisdictions';
import { regulationsStore } from '../store/regulations.svelte';

/** The concrete a draft starts in, by the country whose concrete code the project uses. */
export const DRAFT_CONCRETE: Readonly<Record<string, string>> = { AR: 'cirsoc-h25', US: 'aci-4000', EU: 'en-c25', GB: 'en-c25', ES: 'en-c25', IT: 'en-c25', TR: 'en-c25', BR: 'nbr-c25', IN: 'is-m25', CO: 'aci-4000', CL: 'aci-4000', PE: 'aci-4000', MX: 'aci-4000', BD: 'aci-4000', ID: 'aci-4000', VN: 'tcvn-b25' };

export function concreteRegion(): string {
  const id = jurisdictionOfOption(regulationsStore.roles.concrete.adapterId ?? '')?.id ?? 'AR';
  return Object.hasOwn(DRAFT_CONCRETE, id) ? id : 'AR';
}
