/**
 * The server reads and answers every model in kN, metres and z up, whatever the project it came
 * from states. What the project states goes back out with the files and links written of it.
 */
import { projectSetup } from '../store/project-setup.svelte';
import type { ProjectSetup } from '../model/project-setup';
import { DEFAULT_AXES, makeFrame, sameChoice, upLabel } from '../axes/frame';

const READ_IN: ProjectSetup = { units: { system: 'SI' } };
const asRead = (s: ProjectSetup) => JSON.stringify(s.units) === JSON.stringify(READ_IN.units) && sameChoice(s.axes ?? DEFAULT_AXES, DEFAULT_AXES);

/** Puts the app's stores in the server's units and axes; gives what the project loaded stated, when it was anything else. */
export function readAsServer(): ProjectSetup | undefined {
  const stated = projectSetup.capture();
  if (asRead(stated)) return undefined;
  projectSetup.adopt(READ_IN);
  return stated;
}

/** Runs `write` with the units and axes the model's project states, for what it writes to carry them. */
export function asStated<T>(m: { setup?: ProjectSetup }, write: () => T): T {
  if (!m.setup) return write();
  projectSetup.adopt(m.setup);
  try { return write(); } finally { projectSetup.adopt(READ_IN); }
}

/** What to tell the assistant of a project read in other units or axes than its own. */
export function setupNote(setup: ProjectSetup): string {
  const axes = setup.axes && !sameChoice(setup.axes, DEFAULT_AXES) ? `global axes with ${upLabel(makeFrame(setup.axes))} up` : null;
  const units = JSON.stringify(setup.units) !== JSON.stringify(READ_IN.units) ? 'units or decimals of its own' : null;
  return `The project states ${[axes, units].filter(Boolean).join(' and ')}. Here every number, figure and report is in kN, metres and z up; the .ded files and links written of this model keep what the project states.`;
}
