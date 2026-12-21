import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

// The regulation registry does not list the NEC chapters yet: these ids print as they are until it does.
const ref = (id: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, '2015' as RegulationEdition, c, label);

export const NEC_CG = ref('nec-se-cg');
export const NEC_DS = ref('nec-se-ds');
