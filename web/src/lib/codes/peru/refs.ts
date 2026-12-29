import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

// The regulation registry does not list the RNE standards yet: these ids print as they are until it does.
const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const E020 = ref('e-020', '2006');
export const E030 = ref('e-030', '2026');
export const E030_2018 = ref('e-030', '2018');
export const E060 = ref('e-060', '2009');
export const E090 = ref('e-090', '2006');
