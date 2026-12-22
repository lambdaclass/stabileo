import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

// The regulation registry does not list the NBR yet: these ids print as they are until it does.
const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const NBR_8681 = ref('nbr-8681', '2003');
export const NBR_6118 = ref('nbr-6118', '2023');
export const NBR_8800 = ref('nbr-8800', '2024');
export const NBR_6120 = ref('nbr-6120', '2019');
export const NBR_6123 = ref('nbr-6123', '2023');
export const NBR_15421 = ref('nbr-15421', '2023');
