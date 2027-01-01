import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const N3171 = ref('nch-3171', '2017');
export const N1537 = ref('nch-1537', '2009');
export const N431 = ref('nch-431', '2010');
export const N432 = ref('nch-432', '2025');
export const N433 = ref('nch-433', '2026');
export const N2369 = ref('nch-2369', '2025');
