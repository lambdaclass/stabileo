import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

/** The public drafts of IBNORCA's load and wind standards; the printed ones are sold. */
export const NB2 = ref('apnb-1225002', '1');
export const NB3 = ref('apnb-1225003', '1');
export const NBDS = ref('nbds', '2023');
