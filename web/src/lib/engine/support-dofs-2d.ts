import type { SupportType } from './types';

type Restraints = readonly [boolean, boolean, boolean];

const named: Record<SupportType | 'rollerY', Restraints> = {
  fixed: [true, true, true],
  pinned: [true, true, false],
  rollerX: [false, true, false],
  rollerY: [true, false, false],
  rollerZ: [true, false, false],
  guidedX: [false, true, true],
  guidedZ: [true, false, true],
  inclinedRoller: [false, true, false],
  spring: [false, false, false],
};

export function planeSupportDofs(type: SupportType | 'rollerY'): Restraints {
  return named[type];
}
