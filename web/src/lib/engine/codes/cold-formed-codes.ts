/**
 * The cold-formed specification that goes with each steel code: the one the engine reads, the name
 * it is shown under, and the clauses the declarations of a member stand on. A steel code absent
 * here has no cold-formed check, and its members are reported not checked.
 */
import type { SteelSpec } from './argentina/cirsoc301';

export type ColdFormedCode = 'cirsoc303-2009' | 'nch427-2-2019' | 'nsr10-f4' | 'is801-1975' | 'nbr14762-2010';

/** What a declaration is asked for by: the twist of a C, the R factor, the end connection, the critical moment. */
export type ColdFormedClause = 'torsion' | 'throughFastened' | 'connections' | 'ltb';

export interface ColdFormedCodeInfo {
  name: string;
  /** Registry id and edition of its rows on the sheet. */
  regulation: string;
  edition: string;
  /** The texts that carry their clause as a parameter; CIRSOC 303 names its own. */
  clauses?: Readonly<Record<ColdFormedClause, string>>;
  /** Checked by working stresses, on the service combinations. */
  workingStress?: true;
  /** Shear modulus the code states; absent, the engine's 77 200 MPa. */
  gMPa?: number;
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
  'nbr14762-2010': {
    name: 'NBR 14762', regulation: 'nbr-14762', edition: '2010', gMPa: 77000,
    clauses: { torsion: '9.8.2', throughFastened: 'Anexo F', connections: '9.6.2', ltb: '9.8.2.2' },
  },
  'is801-1975': {
    name: 'IS 801', regulation: 'is-801', edition: '1975', workingStress: true,
    clauses: { torsion: '8.2', throughFastened: '8.2', connections: '6.1', ltb: '6.3' },
  },
};

/** The steel codes a cold-formed member is read under; IS 800 has a member checker of its own for the rest. */
export type ColdFormedSteel = SteelSpec | 'is800-2007';

const OF_STEEL: Partial<Record<ColdFormedSteel, ColdFormedCode>> = {
  'cirsoc301-2018': 'cirsoc303-2009',
  'nch427-2016': 'nch427-2-2019',
  'nsr10-f2': 'nsr10-f4',
  'is800-2007': 'is801-1975',
  'nbr8800-2024': 'nbr14762-2010',
  'nbr8800-2008': 'nbr14762-2010',
};

export const coldFormedCodeOf = (steel: string): ColdFormedCode | undefined => OF_STEEL[steel as ColdFormedSteel];
