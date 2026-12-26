import type { CodeInputComponent } from '../registry';
import BdBasisInput from './BdBasisInput.svelte';
import BdWindInput from './BdWindInput.svelte';
import BdSeismicInput from './BdSeismicInput.svelte';
import { BD_ADAPTER } from '../../../../lib/codes/bangladesh/inputs';

export const BANGLADESH_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [BD_ADAPTER.basis]: BdBasisInput as CodeInputComponent,
  [BD_ADAPTER.wind]: BdWindInput as CodeInputComponent,
  [BD_ADAPTER.seismic]: BdSeismicInput as CodeInputComponent,
};
