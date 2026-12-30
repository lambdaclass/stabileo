import { deskUi } from './design-desk-ui.svelte';
import { rebarWorkspace } from './rebar-workspace.svelte';
/** The out-of-date results notice as the notice board shows it: its sentence and what its buttons do, set by the recheck notice that owns them. */
export const recheckBanner = $state<{ text: string | null; solved: boolean; project: string; alert: boolean; canRerun: boolean; busy: boolean; review: () => void; rerun: () => void; dismiss: () => void }>({
  text: null, solved: false, project: '', alert: false, canRerun: false, busy: false, review: () => {}, rerun: () => {}, dismiss: () => {},
});

/** Whether a full-window workspace covers the notices board: the stale notice then stands over it on its own. */
export const boardCovered = (): boolean => deskUi.open || rebarWorkspace.open;

/** The notices board was closed: the stale notice goes with it only when it was on it. */
export function dismissFromBoard(): void {
  if (recheckBanner.text && !boardCovered()) recheckBanner.dismiss();
}
