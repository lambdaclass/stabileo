import type { MemberShape } from '../built-shape';
import { toSectionFields } from '../section-choice';
import { defaultProfileSpec } from '../profile-spec';

export const steelProfileSectionFields = (profileName: string): MemberShape =>
  toSectionFields({ kind: 'standard', spec: { ...defaultProfileSpec(profileName), rotationDeg: 0 } }, 0) as MemberShape;
