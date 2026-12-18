import type { CodeInputComponent } from '../registry';
import PeBasisInput from './PeBasisInput.svelte';
import PeWindInput from './PeWindInput.svelte';
import PeSnowInput from './PeSnowInput.svelte';
import PeSeismicInput from './PeSeismicInput.svelte';
import { PE_ADAPTER } from '../../../../lib/codes/peru/inputs';

export const PERU_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [PE_ADAPTER.basis]: PeBasisInput as CodeInputComponent,
  [PE_ADAPTER.wind]: PeWindInput as CodeInputComponent,
  [PE_ADAPTER.snow]: PeSnowInput as CodeInputComponent,
  [PE_ADAPTER.seismic]: PeSeismicInput as CodeInputComponent,
};
