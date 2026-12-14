import type { AnyLoadCode } from './load-codes';

export function internationalLoadCodes(): readonly AnyLoadCode[] {
  return [];
}

export const systemPermitted: typeof import('../asce7/seismic-systems').systemPermitted = () => false;
