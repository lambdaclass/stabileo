/**
 * What the assistant's cards say in the units the project is read in, and what the assistant is
 * told of them. Its tools and the model it sees stay in m, kN and MPa.
 */
import { i18n } from '../i18n';
import { projectSetup } from '../store/project-setup.svelte';
import { uiStore } from '../store/ui.svelte';
import { columnReader } from '../utils/column-units';
import { fromDisplay, toDisplay, unitLabel, type Quantity, type UnitSystem } from '../utils/units';

/** In the reader's decimals: a list of them is joined with semicolons, which a decimal comma leaves unambiguous. */
export const localNumber = (v: number): string => (Math.round(v * 1000) / 1000).toLocaleString(i18n.locale, { maximumFractionDigits: 3, useGrouping: false });

/** A decimal point as the reader writes it. */
const marked = (s: string): string => s.replace('.', (1.1).toLocaleString(i18n.locale).charAt(1));

/** A value given in `token`, without and with its unit; `plain` writes it in SI. */
export function saidIn(v: number, token: string, key = '', plain = localNumber): { text: string; unit: string } {
  const r = columnReader(uiStore.unitSystem, projectSetup.decimals);
  return { text: marked(r.text(v, token, 3, plain, key)), unit: r.unit(token, key) };
}
export const said = (v: number, token: string, key = '', plain = localNumber): string => { const s = saidIn(v, token, key, plain); return `${s.text} ${s.unit}`; };

/** The sizes of a section given in metres: «30 × 50 cm», «12 × 20 in». */
export function sizesSaid(...metres: number[]): string {
  const us = uiStore.unitSystem;
  return `${metres.map((v) => localNumber(toDisplay(v, 'sectionDim', us))).join(' × ')} ${unitLabel('sectionDim', us)}`;
}

/** How a card's field edits a value kept in cm or kN/m²: its unit, and how many of it make one of those. */
export function editedIn(of: 'cm' | 'kN/m²'): { unit: string; per: number } {
  const us = uiStore.unitSystem;
  return of === 'cm' ? { unit: unitLabel('sectionDim', us), per: toDisplay(0.01, 'sectionDim', us) } : { unit: unitLabel('areaLoad', us), per: toDisplay(1, 'areaLoad', us) };
}

/** Whether two values are the same one written with few figures in another unit. */
export const roundedAs = (a: number, b: number): boolean => Math.abs(a - b) <= 0.006 * Math.abs(b) && b !== 0;

const TOLD: ReadonlyArray<[string, Quantity, string]> = [
  ['lengths and coordinates', 'length', 'm'], ['section sizes', 'sectionDim', 'm'], ['displacements', 'displacement', 'm'], ['forces', 'force', 'kN'], ['line loads', 'distributedLoad', 'kN/m'],
  ['area loads', 'areaLoad', 'kN/m²'], ['moments', 'moment', 'kN·m'], ['stresses', 'stress', 'MPa'], ['unit weights', 'density', 'kN/m³'], ['temperature changes', 'temperatureDelta', '°C'],
];

/** The section of a prompt that says which units the person works in; empty in plain SI. */
export function userUnitsSection(us: UnitSystem, inSi = 'Tools, JSON and the current model below'): string {
  if (us === 'SI') return '';
  const lines = TOLD.map(([what, q, si]) => `${what} in ${unitLabel(q, us)} (1 ${unitLabel(q, us)} = ${Number(fromDisplay(1, q, us).toPrecision(9))} ${si})`);
  return `

## The user's units
The user reads and writes this project in their own units: ${lines.join('; ')}.
- ${inSi} stay in m, kN, kN·m and MPa, exactly as the rules say.
- A number the user gives with a unit is in that unit. Without one, read it in THE USER'S unit for what it measures. Convert it before calling a tool, and do not round what you pass.
- When you write to the user, give every value in THE USER'S units, with its unit. What a design code states stays as the code states it.
- A mass in kg or t is not a force in kgf or tf: say which one you mean.`;
}
