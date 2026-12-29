import type { CodeInputComponent } from '../registry';
import NbrBasisInput from './NbrBasisInput.svelte';
import NbrWindInput from './NbrWindInput.svelte';
import NbrSeismicInput from './NbrSeismicInput.svelte';
import { BR_ADAPTER } from '../../../../lib/codes/brazil/inputs';

export const BRAZIL_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [BR_ADAPTER.basis]: NbrBasisInput as CodeInputComponent,
  [BR_ADAPTER.wind]: NbrWindInput as CodeInputComponent,
  [BR_ADAPTER.seismic]: NbrSeismicInput as CodeInputComponent,
};
