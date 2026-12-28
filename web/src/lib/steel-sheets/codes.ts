/**
 * The codes a steel verification sheet checks to: the regulation each one is and the project's
 * steel binding it stands for (`codes/roles.ts`).
 */
export type SteelSheetCode = 'cirsoc301-2018' | 'aisc360-22' | 'en1993-1-1' | 'nsr10-f2' | 'is800-2007' | 'nbr8800-2024' | 'nbr8800-2008' | 'e090-2006' | 'nch427-2016' | 'ntc-acero-2023' | 'bnbc2020-steel' | 'nec15-steel' | 'cythye-2018' | 'sni1729-2020' | 'ce2021-steel' | 'ntc2018-steel';

export interface SteelSheetCodeInfo {
  name: string;
  country: 'AR' | 'MX' | 'US' | 'EU' | 'CO' | 'IN' | 'BR' | 'PE' | 'CL' | 'BD' | 'EC' | 'TR' | 'ID' | 'ES' | 'IT';
  /** The adapter of the project's steel role this code is. */
  adapterId: string;
  /** The regulation id of its check rows (`CheckRow.code`). */
  regulation: string;
  edition: string;
}

export const STEEL_SHEET_CODES: Record<SteelSheetCode, SteelSheetCodeInfo> = {
  'cirsoc301-2018': { name: 'CIRSOC 301-2018', country: 'AR', adapterId: 'cirsoc301-2018', regulation: 'cirsoc-301', edition: '2018' },
  'aisc360-22': { name: 'ANSI/AISC 360-22', country: 'US', adapterId: 'aisc360-22', regulation: 'aisc-360', edition: '2022' },
  'en1993-1-1': { name: 'EN 1993-1-1:2005', country: 'EU', adapterId: 'eurocode3', regulation: 'en-1993-1-1', edition: '2005' },
  'nsr10-f2': { name: 'NSR-10 Título F.2', country: 'CO', adapterId: 'nsr10-f2', regulation: 'nsr-10-f', edition: '2010' },
  'is800-2007': { name: 'IS 800:2007', country: 'IN', adapterId: 'is800-2007', regulation: 'is-800', edition: '2007' },
  'nbr8800-2024': { name: 'ABNT NBR 8800:2024', country: 'BR', adapterId: 'nbr8800-2024', regulation: 'nbr-8800', edition: '2024' },
  'nbr8800-2008': { name: 'ABNT NBR 8800:2008', country: 'BR', adapterId: 'nbr8800-2008', regulation: 'nbr-8800', edition: '2008' },
  'e090-2006': { name: 'E.090 (2006)', country: 'PE', adapterId: 'e090-2006', regulation: 'e-090', edition: '2006' },
  'nch427-2016': { name: 'NCh 427/1:2016', country: 'CL', adapterId: 'nch427-2016', regulation: 'nch-427-1', edition: '2016' },
  'ntc-acero-2023': { name: 'NTC-Acero CDMX 2023', country: 'MX', adapterId: 'ntc-acero-2023', regulation: 'ntc-acero', edition: '2023' },
  'bnbc2020-steel': { name: 'BNBC 2020', country: 'BD', adapterId: 'bnbc2020-steel', regulation: 'bnbc', edition: '2020' },
  'nec15-steel': { name: 'NEC-SE-AC', country: 'EC', adapterId: 'nec15-steel', regulation: 'nec-se-ac', edition: '2015' },
  'cythye-2018': { name: 'ÇYTHYE 2018', country: 'TR', adapterId: 'cythye-2018', regulation: 'cythye', edition: '2018' },
  'sni1729-2020': { name: 'SNI 1729:2020', country: 'ID', adapterId: 'sni1729-2020', regulation: 'sni-1729', edition: '2020' },
  'ce2021-steel': { name: 'Código Estructural, Anejo 22', country: 'ES', adapterId: 'ce2021-steel', regulation: 'codigo-estructural-a22', edition: '2021' },
  'ntc2018-steel': { name: 'NTC 2018', country: 'IT', adapterId: 'ntc2018-steel', regulation: 'ntc-it', edition: '2018' },
};

export const STEEL_SHEET_CODE_LIST = Object.keys(STEEL_SHEET_CODES) as SteelSheetCode[];

/** The sheet code a project's steel binding names, CIRSOC 301 when it names none of them. */
export function sheetCodeOfAdapter(adapterId: string | null | undefined): SteelSheetCode {
  return STEEL_SHEET_CODE_LIST.find((c) => STEEL_SHEET_CODES[c].adapterId === adapterId) ?? 'cirsoc301-2018';
}
