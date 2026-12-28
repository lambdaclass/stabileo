import { modelStore, uiStore } from '../store';
import { t } from '../i18n';
import { initSolver, isWasmReady } from './wasm-solver';

/**
 * Waits for the engine and resolves the sections created before it was up, which until then only
 * carry their declared properties. Null once a solve may start, else why it cannot.
 */
export async function engineForSolve(): Promise<string | null> {
  if (isWasmReady()) return null;
  try {
    await initSolver();
  } catch (e) {
    console.error('The calculation engine failed to load:', e);
    return (e instanceof Error && e.message) || t('toast.solverInitFailed');
  }
  modelStore.refreshCanonicalSections();
  return null;
}

export async function engineForSolveOrToast(): Promise<boolean> {
  const error = await engineForSolve();
  if (error) uiStore.toast(error, 'error');
  return !error;
}
