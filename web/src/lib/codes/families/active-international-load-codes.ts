import { europeanLoadCodes } from '../eurocode/family';
import { ASCE7_FAMILY } from '../asce7/family';
import { TURKEY_FAMILY } from '../turkey/family';
import { ECUADOR_FAMILY } from '../ecuador/family';
import { BRAZIL_FAMILY } from '../brazil/family';
import { MEXICO_FAMILY } from '../mexico/family';
import { INDIA_FAMILY } from '../india/family';
import { COLOMBIA_FAMILY } from '../colombia/family';
import { PERU_FAMILY } from '../peru/family';
import { BANGLADESH_FAMILY } from '../bangladesh/family';
import { PAKISTAN_FAMILY } from '../pakistan/family';
import { CHILE_FAMILY } from '../chile/family';
import { BOLIVIA_FAMILY } from '../bolivia/family';
import { VIETNAM_FAMILY } from '../vietnam/family';
import { INDONESIA_FAMILY } from '../indonesia/family';
import type { AnyLoadCode } from './load-codes';

export { systemPermitted } from '../asce7/seismic-systems';

export function internationalLoadCodes(): readonly AnyLoadCode[] {
  return [...europeanLoadCodes('eurocode'), ...europeanLoadCodes('uk'), ...ASCE7_FAMILY, ...TURKEY_FAMILY, ...ECUADOR_FAMILY, ...BRAZIL_FAMILY, ...MEXICO_FAMILY, ...INDIA_FAMILY, ...COLOMBIA_FAMILY, ...PERU_FAMILY, ...BANGLADESH_FAMILY, ...PAKISTAN_FAMILY, ...CHILE_FAMILY, ...BOLIVIA_FAMILY, ...VIETNAM_FAMILY, ...INDONESIA_FAMILY];
}
