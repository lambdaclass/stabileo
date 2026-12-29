import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const BNBC = ref('bnbc', '2020');
