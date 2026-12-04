/**
 * Whether a code's sheet may show a pass as verified (green): only once its checks reproduce the
 * published worked examples on file for it (`__tests__/benchmarks/`). Until then a pass reads as
 * provisional and the member is never counted as verified.
 */
import type { SteelSheetCode } from './codes';

const VALIDATED: Record<SteelSheetCode, boolean> = {
  'cirsoc301-2018': false,
  'aisc360-22': false,
  'en1993-1-1': false,
};

export const codeValidated = (code: SteelSheetCode): boolean => VALIDATED[code];
