import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

// The regulation registry does not list the NTC yet: these ids print as they are until it does.
const ref = (id: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, '2023' as RegulationEdition, c, label);

export const NTC_CRITERIOS = ref('ntc-criterios');
export const NTC_VIENTO = ref('ntc-viento');
export const INIFED_VIENTO = (c: string, label?: string): ClauseRef => clause('inifed-4-3' as RegulationId, '2024' as RegulationEdition, c, label);
export const NTC_SISMO = ref('ntc-sismo');
