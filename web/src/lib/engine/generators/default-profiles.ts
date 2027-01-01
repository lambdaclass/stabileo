import type { MemberRole } from './member-roles';

/** The profile each role starts with in the generators, before anyone picks one. */
export const DEFAULT_ROLE_PROFILES: Readonly<Record<MemberRole, string>> = Object.freeze({
  chord: 'IPE 100',
  post: 'L 50x50x5',
  diagonal: 'L 50x50x5',
  rafter: 'IPE 200',
  column: 'HEB 160',
  beam: 'IPE 200',
  purlin: 'UPN 100',
  bracing: 'L 50x50x5',
  craneBeam: 'IPE 450',
  bracket: 'HEB 200',
});
