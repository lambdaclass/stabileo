/**
 * What new projects start with, kept in this browser: the units, the global axes and the people
 * who sign. An office template carries the same record (`OfficeTemplate.start`), so a person's
 * own defaults and an office's are one thing, set from the same page.
 *
 * Read again on every use: another window may have changed it, and what it changes is only what
 * projects created from then on start with.
 */
import { readDecimals, readStart, type ProjectStart, type ProjectUnits } from '../model/project-setup';
import { isUnitSystem } from '../utils/units';
import { DEFAULT_AXES, validChoice, type AxesChoice } from '../axes/frame';

export const START_KEY = 'stabileo-new-projects';
/** Where the browser-wide preferences were kept while units, decimals and axes were not the project's. */
const OLD_SYSTEM = 'stabileo-unitSystem', OLD_DECIMALS = 'stabileo-decimals', OLD_AXES = 'stabileo-axes';

const read = (key: string): string | null => {
  try { return globalThis.localStorage?.getItem?.(key) ?? null; } catch { return null; }
};
const parsed = (raw: string | null): unknown => {
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
};

function earlierPreferences(): ProjectStart {
  const system = read(OLD_SYSTEM) ?? read('dedaliano-unitSystem'), decimals = readDecimals(parsed(read(OLD_DECIMALS))), axes = parsed(read(OLD_AXES));
  const some = Object.keys(decimals).length > 0;
  return {
    ...(isUnitSystem(system) || some ? { units: { system: isUnitSystem(system) ? system : 'SI', ...(some ? { decimals } : {}) } } : {}),
    ...(validChoice(axes as AxesChoice) ? { axes: axes as AxesChoice } : {}),
  };
}

export function projectStart(): ProjectStart {
  const own = parsed(read(START_KEY));
  return own ? readStart(own) : earlierPreferences();
}

/** Changes the parts given and keeps the rest; `undefined` goes back to the app's own. False when the browser kept nothing. */
export function setProjectStart(patch: Partial<ProjectStart>): boolean {
  const next = readStart({ ...projectStart(), ...patch });
  try { localStorage.setItem(START_KEY, JSON.stringify(next)); return true; } catch { return false; }
}

export const startUnits = (start = projectStart()): ProjectUnits => start.units ?? { system: 'SI' };
export const startAxes = (start = projectStart()): AxesChoice => start.axes ?? DEFAULT_AXES;
