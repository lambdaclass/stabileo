/**
 * The open project's own units, decimals and global axes (`model/project-setup.ts`).
 *
 * One value for the project on screen. A tab keeps its own while another is shown
 * (`tabs.svelte.ts`), and files, links, the autosave and the account carry it. It is not in the
 * model: choosing units is no edit of the structure, retires no result and takes no undo step.
 */
import { setDisplayDecimals, type Quantity, type UnitSystem } from '../utils/units';
import { MAX_DECIMALS, readSetup, readUnits, type Decimals, type ProjectSetup, type ProjectUnits } from '../model/project-setup';
import type { AxesChoice } from '../axes/frame';
import { projectStart, startUnits } from './project-start';

function starting(): ProjectSetup {
  const start = projectStart();
  return { units: startUnits(start), ...(start.axes ? { axes: start.axes } : {}) };
}

const first = starting();
let setup = $state.raw<ProjectSetup>(first);
setDisplayDecimals(first.units.decimals ?? {});

/** Moves whenever another project comes on screen: a field left half typed belongs to the one before. */
let visit = $state(0);
let visits = 0;

/** Counts what the person chose, so that the shell keeps it at once and not at its next timed save. */
let choices = $state(0);
let chosen = 0;

function take(next: ProjectSetup): void {
  setup = next;
  setDisplayDecimals(next.units.decimals ?? {});
}

/** The stated setup, or the person's own for a project that states none. */
export const statedSetup = (stated: unknown): ProjectSetup => readSetup(stated) ?? starting();

export const projectSetup = {
  get units(): ProjectUnits { return setup.units; },
  get system(): UnitSystem { return setup.units.system; },
  get decimals(): Decimals { return setup.units.decimals ?? {}; },
  get axes(): AxesChoice | undefined { return setup.axes; },

  setUnits(units: ProjectUnits): void {
    const read = readUnits(units);
    if (!read) return;
    take({ ...setup, units: read });
    choices = ++chosen;
  },
  setSystem(system: UnitSystem): void { this.setUnits({ ...setup.units, system }); },
  setDecimals(q: Quantity, n: number | null): void {
    const { [q]: _, ...rest } = this.decimals;
    const own = n === null || !Number.isFinite(n) || n < 0 ? rest : { ...rest, [q]: Math.min(MAX_DECIMALS, Math.floor(n)) };
    this.setUnits({ ...setup.units, decimals: own });
  },
  setAxes(axes: AxesChoice): void { take({ ...setup, axes: { ...axes } }); choices = ++chosen; },
  get choices(): number { return choices; },

  /** What a tab, a file or a link keeps. */
  capture(): ProjectSetup { return JSON.parse(JSON.stringify(setup)) as ProjectSetup; },
  /** A project comes on screen with what it states, or with the person's own when it states nothing. */
  adopt(stated: unknown): void { visit = ++visits; take(statedSetup(stated)); },
  startNew(): void { visit = ++visits; take(starting()); },
  get visit(): number { return visit; },
};
