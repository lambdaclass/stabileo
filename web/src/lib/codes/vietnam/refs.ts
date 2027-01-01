import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const TCVN2737 = ref('tcvn-2737', '2023');
export const QCVN02 = ref('qcvn-02', '2022');
export const TCVN9386 = ref('tcvn-9386-1', '2025');
