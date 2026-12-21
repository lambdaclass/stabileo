import type { CodeInputComponent } from '../registry';
import NsrBasisInput from './NsrBasisInput.svelte';
import NsrWindInput from './NsrWindInput.svelte';
import NsrHailInput from './NsrHailInput.svelte';
import NsrSeismicInput from './NsrSeismicInput.svelte';
import { CO_ADAPTER } from '../../../../lib/codes/colombia/inputs';

export const COLOMBIA_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [CO_ADAPTER.basis]: NsrBasisInput as CodeInputComponent,
  [CO_ADAPTER.wind]: NsrWindInput as CodeInputComponent,
  [CO_ADAPTER.snow]: NsrHailInput as CodeInputComponent,
  [CO_ADAPTER.seismic]: NsrSeismicInput as CodeInputComponent,
};
