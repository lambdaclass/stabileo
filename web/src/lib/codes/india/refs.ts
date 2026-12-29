import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

// The regulation registry does not list the IS yet: these ids print as they are until it does.
const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const IS_875_2 = ref('is-875-2', '1987');
export const IS_456 = ref('is-456', '2000');
export const IS_800 = ref('is-800', '2007');
export const IS_875_3 = ref('is-875-3', '2015');
export const IS_1893 = ref('is-1893-1', '2016');
