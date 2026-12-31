import type { LoadPlanInput } from '../../engine/loads/load-plan';

/** EN 1990 A1.3.1(1) leaves to each country whether strength is combined by 6.10 or by the less favourable of 6.10a and 6.10b. */
export type Expression = '6.10' | '6.10ab';

export interface Annex {
  document: string;
  /** What the annex takes, or takes unless the project says otherwise. */
  expression: Expression;
  /** Where the annex gives another than the recommended one. */
  xi?: number;
  gInf?: number;
  /** `annex`: read in the annex or in the national code that stands for it. `guide`: in a guide to the national annexes (SCIA's; the CSTC's for Belgium). */
  read: 'annex' | 'guide';
}

/**
 * Only the choice of expression, ξ and γG,inf. The reductions of γG,sup some annexes allow are left out: they go with material factors
 * of their own that are not applied here. A country with none here has no source yet: 6.10 covers both choices.
 */
export const ANNEXES: Readonly<Record<string, Annex>> = {
  AT: { document: 'ÖNORM B 1990-1:2004', expression: '6.10', read: 'guide' },
  BE: { document: 'NBN EN 1990 ANB', expression: '6.10', read: 'guide' },
  CY: { document: 'NA to CYS EN 1990:2002', expression: '6.10', read: 'guide' },
  CZ: { document: 'ČSN EN 1990/NA ed. A:2011', expression: '6.10ab', read: 'guide' },
  DE: { document: 'DIN EN 1990/NA:2010-12', expression: '6.10', read: 'annex' },
  DK: { document: 'DS/EN 1990 DK NA:2024', expression: '6.10ab', gInf: 0.9, read: 'annex' },
  ES: { document: 'CTE DB SE 4.2.2', expression: '6.10', read: 'annex' },
  FI: { document: 'SFS-EN 1990 NA', expression: '6.10ab', xi: 1.15 / 1.35, gInf: 0.9, read: 'guide' },
  FR: { document: 'NF P 06-100-2:2004', expression: '6.10', read: 'guide' },
  GR: { document: 'ΕΛΟΤ EN 1990/A1:2006/NA:2010', expression: '6.10ab', read: 'guide' },
  IE: { document: 'I.S. EN 1990/NA:2005', expression: '6.10', read: 'guide' },
  IT: { document: 'NTC 2018 2.5.3', expression: '6.10', read: 'annex' },
  LU: { document: 'EN 1990:2002/AN-LU:2011', expression: '6.10', read: 'guide' },
  NL: { document: 'NEN-EN 1990/NB:2011', expression: '6.10ab', xi: 0.89, gInf: 0.9, read: 'guide' },
  NO: { document: 'NS-EN 1990:2002/NA:2008', expression: '6.10ab', xi: 0.89, read: 'guide' },
  PL: { document: 'PN-EN 1990:2004/NA', expression: '6.10ab', read: 'guide' },
  RO: { document: 'SR EN 1990:2004/NA:2006', expression: '6.10', read: 'guide' },
  SE: { document: 'BFS 2011:10 EKS 8', expression: '6.10ab', xi: 0.89, read: 'guide' },
  SI: { document: 'SIST EN 1990:2004/A101:2005', expression: '6.10', read: 'guide' },
  SK: { document: 'STN EN 1990/NA:2009', expression: '6.10', read: 'guide' },
};

/** CEN members that follow the Eurocodes with recommended values here; the United Kingdom and Türkiye have codes of their own. */
export const EUROCODE_COUNTRIES: readonly string[] = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'LV', 'LT',
  'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'RS', 'SK', 'SI', 'ES', 'SE', 'CH', 'MK',
];

/** `annex`: the country whose national annex the project follows. */
export interface EcBasisInput { annex?: string }

export const EC_BASIS = 'en1990';

/** The country the project names, or null: nothing stands in for it. */
export function annexCountry(input: Pick<LoadPlanInput, 'codeInputs'> | undefined): string | null {
  const country = (input?.codeInputs?.[EC_BASIS] as EcBasisInput | undefined)?.annex;
  return country && EUROCODE_COUNTRIES.includes(country) ? country : null;
}
