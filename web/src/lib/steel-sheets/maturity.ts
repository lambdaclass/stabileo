/**
 * Whether a code's sheet may show a pass as verified (green). The steel sheets are a module in
 * testing, said once for the whole sheet, so no code is promoted yet, whatever benchmarks it
 * already reproduces.
 */
import type { SteelSheetCode } from './codes';

const VALIDATED: Record<SteelSheetCode, boolean> = {
  'cirsoc301-2018': false,
  'aisc360-22': false,
  'en1993-1-1': false,
  'nsr10-f2': false,
  'is800-2007': false,
  'nbr8800-2024': false,
  'nbr8800-2008': false,
  'e090-2006': false,
  'nch427-2016': false,
  'ntc-acero-2023': false,
  'bnbc2020-steel': false,
  'nec15-steel': false,
  'cythye-2018': false,
  'sni1729-2020': false,
  'ce2021-steel': false,
  'ntc2018-steel': false,
};

export const codeValidated = (code: SteelSheetCode): boolean => VALIDATED[code];
