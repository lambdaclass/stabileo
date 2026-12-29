import type { CodeInputComponent } from '../registry';
import NecWindInput from './NecWindInput.svelte';
import NecHailInput from './NecHailInput.svelte';
import NecSeismicInput from './NecSeismicInput.svelte';
import { EC_ADAPTER } from '../../../../lib/codes/ecuador/inputs';

export const ECUADOR_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [EC_ADAPTER.wind]: NecWindInput as CodeInputComponent,
  [EC_ADAPTER.snow]: NecHailInput as CodeInputComponent,
  [EC_ADAPTER.seismic]: NecSeismicInput as CodeInputComponent,
};
