import type { SheetCode } from '../../types';
import type { MemberRules } from './types';

export { momentOn, type AxialMoment, type MemberRules } from './types';

const LOADERS = {
  'cirsoc201-2025': async () => (await import('./cirsoc201')).cirsoc201Members,
  'aci318-19': async () => (await import('./cirsoc201')).aci318Members,
  'en1992-1-1': async () => (await import('./ec2')).ec2Members,
  'bs-en1992-1-1': async () => (await import('./ec2')).ukMembers,
  'ts500-2000': async () => (await import('./ts500')).ts500Members,
  'is456-2000': async () => (await import('./is456')).is456Members,
  'nbr6118-2023': async () => (await import('./nbr6118')).nbr6118Members,
  'tcvn5574-2018': async () => (await import('./tcvn5574')).tcvn5574Members,
} satisfies Partial<Record<SheetCode, () => Promise<MemberRules>>>;

/** The codes with single-member rules; the sheets may offer more. */
export type MemberCode = keyof typeof LOADERS;

/** The beam and column rows of one code, loaded without the slabs, walls and footings of `rulesFor`. */
export const memberRulesFor = (code: MemberCode): Promise<MemberRules> => LOADERS[code]();
