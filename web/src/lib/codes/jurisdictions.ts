import { OPTION_EDITION } from './editions';
import type { LoadFamilyChoice } from './families/stacks';

/**
 * The countries and regions Stabileo's codes belong to: which load family each follows and which role options and
 * sheet codes are its own. `id` is also the region of its section catalogue and its reinforcing steels. `lineage`
 * names the node of `lineage.ts` a country's codes hang from, for the ones still planned. One without
 * `loadFamily` has its own design codes only and loads by the Eurocodes.
 */
export interface Jurisdiction {
  id: string;
  loadFamily?: LoadFamilyChoice;
  options: readonly string[];
  lineage?: readonly string[];
}

export const JURISDICTIONS: readonly Jurisdiction[] = [
  {
    id: 'AR', loadFamily: 'cirsoc',
    options: ['cirsoc101-2025-basis', 'cirsoc101-2005-basis', 'cirsoc101-2025-loads', 'cirsoc101-2005-loads', 'cirsoc101-2025-thermal', 'cirsoc102-2025', 'cirsoc102-2005', 'cirsoc104-2005', 'inpres103-2018', 'cirsoc', 'cirsoc-2005', 'cirsoc201-2025', 'cirsoc301-2018', 'inpres103-iii-2018', 'cirsoc601-2016'],
  },
  {
    id: 'US', loadFamily: 'us',
    options: ['asce7-22-basis', 'asce7-22-loads', 'asce7-22-wind', 'asce7-22-snow', 'asce7-22-seismic', 'aci-aisc', 'aci318-19', 'aisc360-22', 'masonry', 'nds'],
  },
  {
    id: 'EU', loadFamily: 'eurocode',
    options: ['en1990', 'en1991-1-1', 'en1991-1-3', 'en1991-1-4', 'en1998-1', 'eurocode', 'en1992-1-1', 'eurocode3'],
  },
  {
    id: 'GB', loadFamily: 'uk',
    options: ['en1990-uk', 'en1991-1-1-uk', 'en1991-1-3-uk', 'en1991-1-4-uk', 'bs-en1992-1-1'],
  },
  { id: 'ES', lineage: ['CE'], options: ['ce2021-concrete', 'ce2021-steel'] },
  { id: 'IT', lineage: ['NTCIT'], options: ['ntc2018-concrete', 'ntc2018-steel'] },
  {
    id: 'TR', loadFamily: 'turkey',
    options: ['ts500-2000-basis', 'ts498-1997-loads', 'ts498-1997-wind', 'ts498-1997-snow', 'tbdy2018', 'ts500-2000', 'cythye-2018'],
  },
  {
    id: 'BR', loadFamily: 'brazil', lineage: ['NBR'],
    options: ['nbr8681-basis', 'nbr6120-loads', 'nbr6123-wind', 'nbr15421-seismic', 'nbr6118-2023', 'nbr8800-2024', 'nbr8800-2008', 'nbr7190-2022'],
  },
  { id: 'IN', loadFamily: 'india', lineage: ['IS'], options: ['is456-basis', 'is875-loads', 'is875-3-wind', 'is1893-seismic', 'is456-2000', 'is800-2007'] },
  { id: 'CO', loadFamily: 'colombia', lineage: ['NSR', 'NSRC'], options: ['nsr10-basis', 'nsr10-loads', 'nsr10-wind', 'nsr10-hail', 'nsr10-seismic', 'nsr10-c-2010', 'nsr10-f2'] },
  { id: 'PE', loadFamily: 'peru', lineage: ['E030', 'E060', 'E090'], options: ['e060-2009', 'e060-basis', 'e020-loads', 'e020-wind', 'e020-snow', 'e030-seismic', 'e090-2006'] },
  { id: 'BD', loadFamily: 'bangladesh', lineage: ['BNBC'], options: ['bnbc2020-concrete', 'bnbc2020-steel', 'bnbc2020-basis', 'bnbc2020-loads', 'bnbc2020-wind', 'bnbc2020-seismic'] },
  { id: 'PK', loadFamily: 'pakistan', lineage: ['BCP'], options: ['bcp2021-basis', 'bcp2021-loads', 'bcp2021-wind', 'bcp2021-seismic'] },
  { id: 'CL', loadFamily: 'chile', lineage: ['NCH433', 'NCH2369', 'NCH432', 'DS60', 'NCH427'], options: ['nch3171-basis', 'nch1537-loads', 'nch432-wind', 'nch431-snow', 'nch433-seismic', 'nch2369-seismic', 'ds60-2011', 'nch427-2016'] },
  { id: 'BO', loadFamily: 'bolivia', lineage: ['NBBO'], options: ['nb1225002-basis', 'nb1225002-loads', 'nb1225003-wind', 'nbds2023-seismic'] },
  { id: 'VN', loadFamily: 'vietnam', lineage: ['TCVN2737', 'TCVN9386', 'TCVN5574'], options: ['tcvn5574-2018', 'tcvn2737-basis', 'tcvn2737-loads', 'tcvn2737-wind', 'tcvn9386-seismic'] },
  { id: 'ID', loadFamily: 'indonesia', lineage: ['SNI1726', 'SNI1727', 'SNI2847', 'SNI1729'], options: ['sni2847-2019', 'sni1729-2020', 'sni1726-basis', 'sni1727-loads', 'sni1727-wind', 'sni1726-seismic'] },
  {
    id: 'MX', loadFamily: 'mexico', lineage: ['NTC'],
    options: ['ntc-concreto-2023', 'ntc23-basis', 'ntc23-loads', 'ntc23-wind', 'ntc23-hail', 'ntc23-seismic', 'ntc-acero-2023'],
  },
  {
    id: 'EC', loadFamily: 'ecuador', lineage: ['NEC'],
    options: ['nec15-basis', 'nec15-loads', 'nec15-wind', 'nec15-hail', 'nec15-seismic', 'nec15-steel'],
  },
];

const byOption = new Map(JURISDICTIONS.flatMap((j) => j.options.map((o) => [o, j] as const)));

export function jurisdictionOfOption(adapterId: string): Jurisdiction | undefined {
  return byOption.get(adapterId);
}

/** The country of a design code that has no load codes of its own here (Spain, Italy): its loads cannot name it. */
export function designOnlyHome(adapterId: string | null | undefined): Jurisdiction | undefined {
  const home = jurisdictionOfOption(adapterId ?? '');
  return home && !home.loadFamily ? home : undefined;
}

export function jurisdictionOfLoadFamily(family: LoadFamilyChoice | null | undefined): Jurisdiction | undefined {
  return family ? JURISDICTIONS.find((j) => j.loadFamily === family) : undefined;
}

/** Whether every option the editions registry knows belongs to exactly one jurisdiction. */
export function unassignedOptions(): string[] {
  return Object.keys(OPTION_EDITION).filter((id) => JURISDICTIONS.filter((j) => j.options.includes(id)).length !== 1);
}
