import { europeanLoadCodes } from '../eurocode/family';
import { ASCE7_FAMILY } from '../asce7/family';
import { TURKEY_FAMILY } from '../turkey/family';
import { ECUADOR_FAMILY } from '../ecuador/family';
import { BRAZIL_FAMILY } from '../brazil/family';
import type { AnyLoadCode } from './load-codes';

export { systemPermitted } from '../asce7/seismic-systems';

export function internationalLoadCodes(): readonly AnyLoadCode[] {
  return [...europeanLoadCodes('eurocode'), ...europeanLoadCodes('uk'), ...ASCE7_FAMILY, ...TURKEY_FAMILY, ...ECUADOR_FAMILY, ...BRAZIL_FAMILY];
}
