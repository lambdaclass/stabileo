import type { CostBasis } from './ads-format';

let basis = $state<CostBasis>('accounts');

export const costBasis = {
  get value() { return basis; },
  set(next: CostBasis) { basis = next; },
};
