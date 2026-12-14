import type { CodeInputComponent } from '../registry';
import IsBasisInput from './IsBasisInput.svelte';
import { IN_ADAPTER } from '../../../../lib/codes/india/inputs';

export const INDIA_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [IN_ADAPTER.basis]: IsBasisInput as CodeInputComponent,
};
