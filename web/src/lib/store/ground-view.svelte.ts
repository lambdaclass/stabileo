/** Whether the ground workspace is on screen, and the way every entry to it takes. */
import { uiStore } from './ui.svelte';
import { groundStudies } from './ground-studies.svelte';

let open = $state(false);

export const groundView = {
  get open() { return open; },
  close() { open = false; },
  /** Open the workspace, on the study given when there is one. */
  show(studyId?: number) {
    if (studyId !== undefined) groundStudies.pick(studyId);
    uiStore.proActiveTab = 'groundFe';
    open = true;
  },
};
