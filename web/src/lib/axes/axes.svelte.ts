import { globalAxes } from '../features';
import { projectSetup } from '../store/project-setup.svelte';
import { DEFAULT_AXES, makeFrame, validChoice, type AxesChoice, type AxesFrame } from './frame';

const canonicalFrame = makeFrame(DEFAULT_AXES);
const choice = $derived<AxesChoice>(projectSetup.axes ?? DEFAULT_AXES);
const frame = $derived<AxesFrame>(makeFrame(choice));
let pickerOpen = $state(false);

export const axesStore = {
  get choice(): AxesChoice { return globalAxes() ? choice : DEFAULT_AXES; },
  set choice(c: AxesChoice) {
    if (!globalAxes() || !validChoice(c)) return;
    projectSetup.setAxes(c);
  },
  get frame(): AxesFrame { return globalAxes() ? frame : canonicalFrame; },
  get pickerOpen(): boolean { return globalAxes() && pickerOpen; },
  set pickerOpen(v: boolean) { pickerOpen = globalAxes() && v; },
  reset(): void { this.choice = DEFAULT_AXES; },
};
