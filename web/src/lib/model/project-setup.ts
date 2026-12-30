/**
 * How a project is read: the units its numbers are shown and typed in, their decimals, and the
 * global axes it names. Kept with the project (its tab, its file, its links) and never part of
 * the model: the model and every result stay in SI and in the solver's axes whatever is chosen.
 *
 * Pure.
 */
import { isUnitSystem, UNIT_QUANTITIES, type Quantity, type UnitSystem } from '../utils/units';
import { validChoice, type AxesChoice } from '../axes/frame';
import type { ProjectInfo } from './project-info';

export type Decimals = Partial<Record<Quantity, number>>;

export interface ProjectUnits {
  system: UnitSystem;
  /** Fixed decimals per quantity. A quantity that is not here is automatic. */
  decimals?: Decimals;
}

export interface ProjectSetup {
  units: ProjectUnits;
  /** Absent: the default axes. */
  axes?: AxesChoice;
}

export const MAX_DECIMALS = 8;

/** What new projects start with. Absent parts are the app's own. */
export interface ProjectStart {
  units?: ProjectUnits;
  axes?: AxesChoice;
  /** Names only: a signature's date belongs to the job it signs. */
  people?: { designer?: string; checker?: string; approver?: string };
}

export const PEOPLE = ['designer', 'checker', 'approver'] as const;

export function readDecimals(v: unknown): Decimals {
  const out: Decimals = {};
  if (!v || typeof v !== 'object') return out;
  for (const q of UNIT_QUANTITIES) {
    const n = (v as Record<string, unknown>)[q];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0) out[q] = Math.min(MAX_DECIMALS, Math.floor(n));
  }
  return out;
}

/** A stated choice of units, or null when what is stored states none this version can read. */
export function readUnits(v: unknown): ProjectUnits | null {
  const system = (v as { system?: unknown } | null | undefined)?.system;
  if (!isUnitSystem(system)) return null;
  const decimals = readDecimals((v as { decimals?: unknown }).decimals);
  return { system, ...(Object.keys(decimals).length ? { decimals } : {}) };
}

export function readAxes(v: unknown): AxesChoice | undefined {
  const c = v as AxesChoice;
  return validChoice(c) ? { up: c.up, right: c.right, hand: c.hand } : undefined;
}

/** What a stored project states about its reading, field by field; null when it states no units. */
export function readSetup(v: unknown): ProjectSetup | null {
  const units = readUnits((v as { units?: unknown } | null | undefined)?.units);
  if (!units) return null;
  const axes = readAxes((v as { axes?: unknown }).axes);
  return { units, ...(axes ? { axes } : {}) };
}

export function readStart(v: unknown): ProjectStart {
  if (!v || typeof v !== 'object') return {};
  const s = v as { units?: unknown; axes?: unknown; people?: unknown };
  const units = readUnits(s.units), axes = readAxes(s.axes);
  const people: NonNullable<ProjectStart['people']> = {};
  for (const r of PEOPLE) {
    const n = (s.people as Record<string, unknown> | null | undefined)?.[r];
    if (typeof n === 'string' && n.trim()) people[r] = n.trim();
  }
  return { ...(units ? { units } : {}), ...(axes ? { axes } : {}), ...(Object.keys(people).length ? { people } : {}) };
}

const decimalsKey = (d: Decimals | undefined) => UNIT_QUANTITIES.map((q) => d?.[q] ?? '').join(',');

export const sameUnits = (a: ProjectUnits, b: ProjectUnits): boolean => a.system === b.system && decimalsKey(a.decimals) === decimalsKey(b.decimals);

export function peopleOf(info: ProjectInfo | undefined): NonNullable<ProjectStart['people']> {
  return Object.fromEntries(PEOPLE.flatMap((r) => (info?.[r]?.name.trim() ? [[r, info[r]!.name.trim()]] : [])));
}

/** The data a new project starts from: who signs it, undated. */
export function startingInfo(start: ProjectStart): ProjectInfo | undefined {
  const people = start.people ?? {};
  const out: ProjectInfo = Object.fromEntries(PEOPLE.flatMap((r) => (people[r] ? [[r, { name: people[r]! }]] : [])));
  return Object.keys(out).length ? out : undefined;
}

/** `info` with the people it does not name yet. */
export function withPeople(info: ProjectInfo | undefined, people: ProjectStart['people']): ProjectInfo {
  const out: ProjectInfo = { ...info };
  for (const r of PEOPLE) if (people?.[r] && !out[r]?.name) out[r] = { ...out[r], name: people[r]! };
  return out;
}

/** Whether the data says no more than what every new project starts with. */
export function onlyStarts(info: ProjectInfo | undefined, start: ProjectStart): boolean {
  if (!info) return true;
  const { designer, checker, approver, ...job } = info;
  if (Object.keys(job).length > 0) return false;
  const people = { designer, checker, approver };
  return PEOPLE.every((r) => !people[r] || (!people[r]!.date && people[r]!.name === start.people?.[r]));
}
