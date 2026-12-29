import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

// The regulation registry does not list the NSR-10 titles yet: these ids print as they are until it does.
const ref = (id: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, '2010' as RegulationEdition, c, label);

export const NSR_A = ref('nsr-10-a');
export const NSR_B = ref('nsr-10-b');
