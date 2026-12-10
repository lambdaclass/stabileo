import { pathToMode } from './lib/app-mode';
import { loadProShell } from './lib/pro/pro-shell.svelte';

/** Keep App's changing preload dependency list out of the public entry bundle. */
export async function loadApplication() {
  const [application] = await Promise.all([import('./App.svelte'), pathToMode(location.pathname) === 'pro' ? loadProShell().catch(() => null) : null]);
  return application;
}
