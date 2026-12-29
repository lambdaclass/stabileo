import type { CodeInputComponent } from '../registry';
import IsBasisInput from './IsBasisInput.svelte';
import IsWindInput from './IsWindInput.svelte';
import IsSeismicInput from './IsSeismicInput.svelte';
import { IN_ADAPTER } from '../../../../lib/codes/india/inputs';

export const INDIA_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [IN_ADAPTER.basis]: IsBasisInput as CodeInputComponent,
  [IN_ADAPTER.wind]: IsWindInput as CodeInputComponent,
  [IN_ADAPTER.seismic]: IsSeismicInput as CodeInputComponent,
};
