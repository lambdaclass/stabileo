/**
 * The open project's own units, decimals and global axes (`model/project-setup.ts`).
 *
 * One value for the project on screen. A tab keeps its own while another is shown
 * (`tabs.svelte.ts`), and files, links, the autosave and the account carry it. It is not in the
 * model: choosing units is no edit of the structure, retires no result and takes no undo step.
 */
import { setDisplayDecimals, type Quantity, type UnitSystem } from '../utils/units';
import { chosenUnits, PRESET_UNITS, systemOf, type UnitChoice, type UnitKind, type UnitPreset } from '../utils/unit-choice';
import { MAX_DECIMALS, readSetup, readUnits, type Decimals, type ProjectSetup, type ProjectUnits } from '../model/project-setup';
import type { AxesChoice } from '../axes/frame';
import { projectStart, startUnits } from './project-start';

function starting(): ProjectSetup {
  const start = projectStart();
  return { units: startUnits(start), ...(start.axes ? { axes: start.axes } : {}) };
}

const first = starting();
let setup = $state.raw<ProjectSetup>(first);
let system = $state.raw<UnitSystem>(systemOf(first.units));
setDisplayDecimals(first.units.decimals ?? {});

/** Moves whenever another project comes on screen: a field left half typed belongs to the one before. */
let visit = $state(0);
let visits = 0;

/** Counts what the person chose, so that the shell keeps it at once and not at its next timed save. */
let choices = $state(0);
let chosen = 0;

function take(next: ProjectSetup): void {
  setup = next;
  system = systemOf(next.units);
  setDisplayDecimals(next.units.decimals ?? {});
}

/** The stated setup, or the person's own for a project that states none. */
export const statedSetup = (stated: unknown): ProjectSetup => readSetup(stated) ?? starting();

export const projectSetup = {
  get units(): ProjectUnits { return setup.units; },
  get system(): UnitSystem { return system; },
  get decimals(): Decimals { return setup.units.decimals ?? {}; },
  get axes(): AxesChoice | undefined { return setup.axes; },

  setUnits(units: ProjectUnits): void {
    const read = readUnits(units);
    if (!read) return;
    take({ ...setup, units: read });
    choices = ++chosen;
  },
  /** A quick system, with nothing chosen apart from it. The decimals stay. */
  setSystem(system: UnitPreset): void { this.setUnits({ system, ...(setup.units.decimals ? { decimals: setup.units.decimals } : {}) }); },
  /** The length or the force the rest derives from. A magnitude chosen on its own stays as chosen. */
  setBase(part: Pick<UnitChoice, 'length' | 'force'>): void {
    const own = chosenUnits(setup.units);
    this.setUnits({ ...setup.units, length: own.length as UnitChoice['length'], force: own.force as UnitChoice['force'], ...part });
  },
  /** One magnitude on its own; null returns it to what the rest gives. */
  setUnit(kind: UnitKind, unit: string | null): void {
    const { [kind]: _, ...others } = setup.units.per ?? {}, { per: __, ...rest } = setup.units;
    const per = unit === null || chosenUnits({ ...rest, per: others })[kind] === unit ? others : { ...others, [kind]: unit };
    this.setUnits({ ...rest, ...(Object.keys(per).length ? { per } : {}) });
  },
  /** Whether the choice says more than the quick system it starts from. */
  get custom(): boolean { return system !== setup.units.system; },
  startUnits(kind: UnitKind): string { return PRESET_UNITS[setup.units.system][kind]; },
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
