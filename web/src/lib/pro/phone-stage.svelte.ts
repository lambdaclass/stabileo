import { uiStore } from '../store';
import { PRO_TAB_STAGE } from './stages';

let picked = $state<string | null>(null);
let gridOpen = $state(true);

/** Which stage the phone sheet shows, shared by the bar's stage buttons and the sheet itself. */
export const proPhoneStage = {
  get picked() { return picked; },
  get gridOpen() { return gridOpen; },
  /** Folding the commands without choosing one returns the sheet to the stage of the tab it shows. */
  set gridOpen(v: boolean) { gridOpen = v; if (!v) picked = null; },
  /** Folds the commands but keeps the stage they came from (a diagram picked from Analyse while a Model tab is open). */
  foldKeepingStage() { gridOpen = false; },
  /** The stage the sheet is about: the one asked for from the bar, else the open tab's. */
  get shown(): string | null { return picked ?? (PRO_TAB_STAGE[uiStore.proActiveTab] || null); },
  show(stage: string) {
    picked = stage;
    gridOpen = true;
  },
  settle() {
    picked = null;
    gridOpen = false;
  },
  /** A stage button pressed in the bar: open its commands, or close the sheet when they are already up. */
  press(stage: string) {
    const open = uiStore.rightDrawerOpen;
    if (open && gridOpen && this.shown === stage) { uiStore.rightDrawerOpen = false; picked = null; return; }
    this.show(stage);
    uiStore.rightDrawerOpen = true;
  },
};
