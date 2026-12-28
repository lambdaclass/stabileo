import type { SheetCode } from '../../types';
import type { MemberRules } from './types';

export { momentOn, type AxialMoment, type MemberRules } from './types';

const LOADERS: Record<SheetCode, () => Promise<MemberRules>> = {
  'cirsoc201-2025': async () => (await import('./cirsoc201')).cirsoc201Members,
  'aci318-19': async () => (await import('./cirsoc201')).aci318Members,
  'en1992-1-1': async () => (await import('./ec2')).ec2Members,
  'bs-en1992-1-1': async () => (await import('./ec2')).ukMembers,
  'ts500-2000': async () => (await import('./ts500')).ts500Members,
  'is456-2000': async () => (await import('./is456')).is456Members,
  'nbr6118-2023': async () => (await import('./nbr6118')).nbr6118Members,
};

/** The beam and column rows of one code, loaded without the slabs, walls and footings of `rulesFor`. */
export const memberRulesFor = (code: SheetCode): Promise<MemberRules> => LOADERS[code]();
