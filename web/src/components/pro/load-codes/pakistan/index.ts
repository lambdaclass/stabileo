import type { CodeInputComponent } from '../registry';
import PkBasisInput from './PkBasisInput.svelte';
import PkWindInput from './PkWindInput.svelte';
import PkSeismicInput from './PkSeismicInput.svelte';
import { PK_ADAPTER } from '../../../../lib/codes/pakistan/inputs';

export const PAKISTAN_INPUTS: Readonly<Record<string, CodeInputComponent>> = {
  [PK_ADAPTER.basis]: PkBasisInput as CodeInputComponent,
  [PK_ADAPTER.wind]: PkWindInput as CodeInputComponent,
  [PK_ADAPTER.seismic]: PkSeismicInput as CodeInputComponent,
};
