import type { CodeInputComponent } from '../registry';
import BoBasisInput from './BoBasisInput.svelte';
import BoWindInput from './BoWindInput.svelte';
import BoSeismicInput from './BoSeismicInput.svelte';
import { BO_ADAPTER } from '../../../../lib/codes/bolivia/inputs';

export const BOLIVIA_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [BO_ADAPTER.basis]: BoBasisInput as CodeInputComponent,
  [BO_ADAPTER.wind]: BoWindInput as CodeInputComponent,
  [BO_ADAPTER.seismic]: BoSeismicInput as CodeInputComponent,
};
