/** Whether the joint workspace is on screen, and the way every entry to it takes. */
import { uiStore } from './ui.svelte';
import { jointStudies } from './joint-studies.svelte';

let open = $state(false);
let starting = $state(false);

export const jointView = {
  get open() { return open; },
  /** The workspace opens on the ways to start a study rather than on one. */
  get starting() { return starting; },
  close() { open = false; starting = false; },
  show(studyId?: number) {
    if (studyId !== undefined) jointStudies.pick(studyId);
    starting = false;
    uiStore.proActiveTab = 'jointFe';
    open = true;
  },
  start() {
    starting = true;
    uiStore.proActiveTab = 'jointFe';
    open = true;
  },
  stopStarting() { starting = false; },
};
