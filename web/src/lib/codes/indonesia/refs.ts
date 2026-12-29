import { clause, type ClauseRef, type RegulationEdition, type RegulationId } from '../regulation';

const ref = (id: string, edition: string) => (c: string, label?: string): ClauseRef =>
  clause(id as RegulationId, edition as RegulationEdition, c, label);

export const SNI1726 = ref('sni-1726', '2019');
const loads = ref('sni-1727', '2020');
/** SNI 1727 keeps the numbering of ASCE 7-16, with its tables and figures named in Indonesian. */
export const SNI1727 = (c: string, label?: string): ClauseRef => loads(c.replace('Table ', 'Tabel ').replace('Figure ', 'Gambar '), label);
