import type { CodeInputComponent } from '../registry';
import VnBasisInput from './VnBasisInput.svelte';
import VnWindInput from './VnWindInput.svelte';
import VnSeismicInput from './VnSeismicInput.svelte';
import { VN_ADAPTER } from '../../../../lib/codes/vietnam/inputs';

export const VIETNAM_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [VN_ADAPTER.basis]: VnBasisInput as CodeInputComponent,
  [VN_ADAPTER.wind]: VnWindInput as CodeInputComponent,
  [VN_ADAPTER.seismic]: VnSeismicInput as CodeInputComponent,
};
