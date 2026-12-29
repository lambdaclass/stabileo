import { FAMILY_STACKS, loadFamilyOfRegulations } from '../../../lib/codes/families/stacks';
import { codeInputStatus } from './nav-status';
import type { CodeInputComponent } from './registry';
import { EUROCODE_INPUTS } from './eurocode';
import { ASCE7_INPUTS } from './asce7';
import { TURKEY_INPUTS } from './turkey';
import { ECUADOR_INPUTS } from './ecuador';
import { BRAZIL_INPUTS } from './brazil';
import { MEXICO_INPUTS } from './mexico';
import { INDIA_INPUTS } from './india';
import { COLOMBIA_INPUTS } from './colombia';
import { PERU_INPUTS } from './peru';
import { BANGLADESH_INPUTS } from './bangladesh';
import { PAKISTAN_INPUTS } from './pakistan';
import { CHILE_INPUTS } from './chile';
import { BOLIVIA_INPUTS } from './bolivia';
import { VIETNAM_INPUTS } from './vietnam';
import { INDONESIA_INPUTS } from './indonesia';

export const CODE_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  ...EUROCODE_INPUTS,
  ...ASCE7_INPUTS,
  ...TURKEY_INPUTS,
  ...ECUADOR_INPUTS,
  ...BRAZIL_INPUTS,
  ...MEXICO_INPUTS,
  ...INDIA_INPUTS,
  ...COLOMBIA_INPUTS,
  ...PERU_INPUTS,
  ...BANGLADESH_INPUTS,
  ...PAKISTAN_INPUTS,
  ...CHILE_INPUTS,
  ...BOLIVIA_INPUTS,
  ...VIETNAM_INPUTS,
  ...INDONESIA_INPUTS,
};

export { default as LoadFamilyChooser } from './LoadFamilyChooser.svelte';

export const familyEditor = { familyOf: loadFamilyOfRegulations, bindings: FAMILY_STACKS, status: codeInputStatus };
