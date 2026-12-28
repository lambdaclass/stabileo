import { modelStore, uiStore } from '../store';
import { markEngineReady } from '../store/engine-status.svelte';
import { t } from '../i18n';
import { initSolver, isWasmReady } from './wasm-solver';

let waiting: Promise<string | null> | null = null;

/**
 * Waits for the engine and resolves the sections created before it was up, which until then only
 * carry their declared properties. Null once a solve may start, else why it cannot.
 */
export async function engineForSolve(): Promise<string | null> {
  if (isWasmReady()) return null;
  return (waiting ??= load().finally(() => { waiting = null; }));
}

async function load(): Promise<string | null> {
  try {
    await initSolver();
  } catch (e) {
    console.error('The calculation engine failed to load:', e);
    return (e instanceof Error && e.message) || t('toast.solverInitFailed');
  }
  if (!isWasmReady()) return t('toast.solverInitFailed');
  markEngineReady();
  modelStore.refreshCanonicalSections();
  return null;
}

let asked = 0;

/** Whether an analysis asked for now may start: of several asked for during the wait, only the last, and in the space it was asked in. */
export async function lastAskedOnceEngineIsUp(): Promise<boolean> {
  const mine = ++asked, space = uiStore.is3DWorkspace;
  const error = await engineForSolve();
  if (mine !== asked) return false;
  if (error) uiStore.toast(error, 'error');
  return !error && uiStore.is3DWorkspace === space;
}
