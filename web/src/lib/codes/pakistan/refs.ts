import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const BCP = ref('bcp', '2021');
/** ASCE/SEI 7-16, which BCP 2021 Chapter 16 adopts through IBC 2021. */
export const A716 = ref('asce-7', '2016');
