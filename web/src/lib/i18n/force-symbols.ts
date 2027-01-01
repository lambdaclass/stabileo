import { i18n } from './store.svelte';
import { FORCE_SYMBOLS } from './variants/rules';

/** A member force's symbol as the reader's country writes it: N, Vy, Vz, T, My, Mz, or Fx, Fy, Fz, Mx, My, Mz in India. */
export function forceSymbol(symbol: string): string {
  return FORCE_SYMBOLS[i18n.variant]?.[symbol] ?? symbol;
}

/** The same for a plane model's N, V and M, whose shear and moment are the Vz and My of space. */
export function planeForceSymbol(symbol: string): string {
  const map = FORCE_SYMBOLS[i18n.variant];
  return map ? forceSymbol(symbol === 'V' ? 'Vz' : symbol === 'M' ? 'My' : symbol) : symbol;
}
