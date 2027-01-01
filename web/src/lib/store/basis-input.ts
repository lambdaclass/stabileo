import type { CombinationCode } from '../codes/families/load-codes';
import type { LoadPlanInput } from '../engine/loads/load-plan';
import { statedInput } from '../codes/families/stated-input';
import { regulationsStore } from './regulations.svelte';

/** What the project states for its basis code, for one whose combinations read it without a load plan. */
export const basisInput = (code: CombinationCode): LoadPlanInput | undefined => statedInput(code, regulationsStore.roles.basis.settings);

/** State one more setting of the basis code, beside those the project has. */
export function stateBasis(setting: Record<string, unknown>): void {
  const saved = (regulationsStore.roles.basis.settings as { codeInput?: Record<string, unknown> } | undefined)?.codeInput;
  regulationsStore.configureRole('basis', { codeInput: { ...saved, ...setting } }, true);
}
