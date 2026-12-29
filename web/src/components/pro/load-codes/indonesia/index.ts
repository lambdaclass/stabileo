import type { CodeInputComponent } from '../registry';
import IdBasisInput from './IdBasisInput.svelte';
import IdWindInput from './IdWindInput.svelte';
import IdSeismicInput from './IdSeismicInput.svelte';
import { ID_ADAPTER } from '../../../../lib/codes/indonesia/inputs';

export const INDONESIA_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [ID_ADAPTER.basis]: IdBasisInput as CodeInputComponent,
  [ID_ADAPTER.wind]: IdWindInput as CodeInputComponent,
  [ID_ADAPTER.seismic]: IdSeismicInput as CodeInputComponent,
};
