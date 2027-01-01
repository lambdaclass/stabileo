import type { CodeInputComponent } from '../registry';
import ClBasisInput from './ClBasisInput.svelte';
import ClWindInput from './ClWindInput.svelte';
import ClSnowInput from './ClSnowInput.svelte';
import ClSeismicInput from './ClSeismicInput.svelte';
import ClIndustrialInput from './ClIndustrialInput.svelte';
import { CL_ADAPTER } from '../../../../lib/codes/chile/inputs';

export const CHILE_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [CL_ADAPTER.basis]: ClBasisInput as CodeInputComponent,
  [CL_ADAPTER.wind]: ClWindInput as CodeInputComponent,
  [CL_ADAPTER.snow]: ClSnowInput as CodeInputComponent,
  [CL_ADAPTER.seismic]: ClSeismicInput as CodeInputComponent,
  [CL_ADAPTER.industrial]: ClIndustrialInput as CodeInputComponent,
};
