import type { CodeInputComponent } from '../registry';
import NtcBasisInput from './NtcBasisInput.svelte';
import NtcWindInput from './NtcWindInput.svelte';
import NtcHailInput from './NtcHailInput.svelte';
import NtcSeismicInput from './NtcSeismicInput.svelte';
import { MX_ADAPTER } from '../../../../lib/codes/mexico/inputs';

export const MEXICO_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [MX_ADAPTER.basis]: NtcBasisInput as CodeInputComponent,
  [MX_ADAPTER.wind]: NtcWindInput as CodeInputComponent,
  [MX_ADAPTER.snow]: NtcHailInput as CodeInputComponent,
  [MX_ADAPTER.seismic]: NtcSeismicInput as CodeInputComponent,
};
