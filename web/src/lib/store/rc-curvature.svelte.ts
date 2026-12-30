import { concreteFc } from '../model/design-data';
import { DEFAULT_ASSUMPTIONS, readAssumptions, type CurveAssumptions } from '../rc-sheets/moment-curvature/input';
import { modelStore } from './model.svelte';

const KEY = 'stabileo-rc-curvature';

function stored(): Partial<CurveAssumptions> {
  try {
    const own: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (!own || typeof own !== 'object') return {};
    const { confined, ...rest } = own as Record<string, unknown>;
    const numbers = Object.fromEntries(Object.entries(rest).filter(([k, v]) => k in DEFAULT_ASSUMPTIONS && typeof v === 'number'));
    return { ...numbers, ...(typeof confined === 'boolean' ? { confined } : {}) };
  } catch { return {}; }
}

let own = $state.raw(readAssumptions(stored()));

export const curveAssumptions = (): CurveAssumptions => own;

export function setCurveAssumptions(patch: Partial<CurveAssumptions>): void {
  own = readAssumptions({ ...own, ...patch });
  try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* lasts the session */ }
}

export function resetCurveAssumptions(): void {
  own = { ...DEFAULT_ASSUMPTIONS };
  try { localStorage.removeItem(KEY); } catch { /* lasts the session */ }
}

/** The weakest cylinder strength of the members behind some rows, MPa: a row of IS 456 may hold the cube's. */
export function cylinderStrengthOf(keys: readonly string[]): number | undefined {
  const fcs = keys.flatMap((k) => [...(modelStore.model.groups.get(Number(k.split(':')[1]))?.members.elements ?? [])]).flatMap((id) => {
    const e = modelStore.elements.get(id), fc = e && concreteFc(modelStore.materials.get(e.materialId));
    return fc ? [fc] : [];
  });
  return fcs.length ? Math.min(...fcs) : undefined;
}
