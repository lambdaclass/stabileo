import type { OtherCodeFamily, OtherCodeId } from './types';

export const OTHER_CODE_CATALOG: Readonly<Record<OtherCodeId, { family: OtherCodeFamily; name: string; country: string }>> = {
  aisc360: { family: 'steel', name: 'AISC 360', country: 'US' },
  ec3: { family: 'steel', name: 'EN 1993-1-1', country: 'EU' },
  aisiS100: { family: 'coldFormed', name: 'AISI S100', country: 'US' },
  aci318: { family: 'concrete', name: 'ACI 318', country: 'US' },
  ec2: { family: 'concrete', name: 'EN 1992-1-1', country: 'EU' },
};
