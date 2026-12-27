/**
 * The cold-formed specification that goes with each steel code: the one the engine reads, the name
 * it is shown under, and the clauses the declarations of a member stand on. A steel code absent
 * here has no cold-formed check, and its members are reported not checked.
 */
import type { SteelSpec } from './argentina/cirsoc301';

export type ColdFormedCode = 'cirsoc303-2009' | 'nch427-2-2019' | 'nsr10-f4';

/** What a declaration is asked for by: the twist of a C, the R factor, the end connection, the critical moment. */
export type ColdFormedClause = 'torsion' | 'throughFastened' | 'connections' | 'ltb';

export interface ColdFormedCodeInfo {
  name: string;
  /** Registry id and edition of its rows on the sheet. */
  regulation: string;
  edition: string;
  /** The texts that carry their clause as a parameter; CIRSOC 303 names its own. */
  clauses?: Readonly<Record<ColdFormedClause, string>>;
}

export const COLD_FORMED_CODES: Readonly<Record<ColdFormedCode, ColdFormedCodeInfo>> = {
  'cirsoc303-2009': { name: 'CIRSOC 303', regulation: 'cirsoc-303', edition: '2009' },
  'nch427-2-2019': {
    name: 'NCh 427/2', regulation: 'nch-427-2', edition: '2019',
    clauses: { torsion: 'C3.1', throughFastened: 'D6.1.1', connections: 'C2', ltb: 'C3.1.2.1' },
  },
  'nsr10-f4': {
    name: 'NSR-10 F.4', regulation: 'nsr-10-f', edition: '2010',
    clauses: { torsion: 'F.4.3.3.1', throughFastened: 'F.4.4.6.1.1', connections: 'F.4.3.2(c)', ltb: 'F.4.3.3.1.2.1' },
  },
};

const OF_STEEL: Partial<Record<SteelSpec, ColdFormedCode>> = {
  'cirsoc301-2018': 'cirsoc303-2009',
  'nch427-2016': 'nch427-2-2019',
  'nsr10-f2': 'nsr10-f4',
};

export const coldFormedCodeOf = (steel: string): ColdFormedCode | undefined => OF_STEEL[steel as SteelSpec];
