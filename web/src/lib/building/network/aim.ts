import { sub, unit } from '../solids';
import { currentSteel } from '../steel/current';
import { seenPast } from '../steel/seen';
import { bimUi } from '../ui.svelte';
import type { Meeting } from './clashes';
import { currentNetwork } from './current';

/** Goes in 3D to where a run meets a joint of the steel, with both chosen. */
export function goToJoint(m: Meeting): void {
  const r = currentNetwork().runs.get(m.run), j = currentSteel().joints.find((x) => x.id === m.other);
  bimUi.pick([m.run]); bimUi.inspectorOpen = false;
  Object.assign(bimUi.steel, { on: true, picked: m.other, aim: { at: m.at, side: r && j ? seenPast(j, m.at, unit(sub(r.b, r.a))) : undefined } });
  bimUi.view = 'space';
}
