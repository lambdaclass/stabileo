import { LBF_KN, TF_KN } from '../utils/unit-atoms';
import { displayUnits, fmtAt, toQ, toVolume, unitQ, volumeUnit } from '../store/display-units.svelte';
import type { Quantity } from '../utils/units';

/** A figure in the project's units with the decimals the project set for it, else `usual` of them in SI. */
export function figure(v: number, q: Quantity, usual: number): string {
  if (!Number.isFinite(v)) return '—';
  const set = displayUnits.decimals[q];
  return set === undefined || set === null ? fmtAt(v, q, usual) : toQ(v, q).toFixed(set);
}
const said = (q: Quantity, usual: number) => (v: number) => `${figure(v, q, usual)} ${unitQ(q)}`;

export const sayLength = said('length', 2);
export const sayArea = said('planArea', 2);
export const saySize = said('sectionDim', 1);
export const sayStress = said('stress', 1);
export const sayForce = said('force', 1);
export const volumeFigure = (v: number): string => toVolume(v).toFixed(2);
export const sayVolume = (v: number): string => `${volumeFigure(v)} ${volumeUnit()}`;
/** A column's heading with its unit, which its cells then leave out. */
export const inUnit = (title: string, q: Quantity | 'volume'): string => `${title} (${q === 'volume' ? volumeUnit() : unitQ(q)})`;
/** Bars are weighed in kilograms, and in pounds where plans are read in feet. */
export const massUnit = (): string => (unitQ('planArea') === 'ft²' ? 'lb' : 'kg');
export const toMass = (kg: number): number => (massUnit() === 'lb' ? (kg * TF_KN) / 1000 / LBF_KN : kg);
/** A pipe is named by its bore in millimetres, and in inches where sections are. */
export const pipeUnit = (): string => (unitQ('sectionDim') === 'in' ? 'in' : 'mm');
export const pipeFigure = (v: number): string => (pipeUnit() === 'in' ? String(Math.round(toQ(v, 'sectionDim') * 100) / 100) : String(Math.round(v * 1000)));
/** The thickness and the width of a plate are read in millimetres in a shop, and in inches where sections are. */
export const plateSize = (v: number): string => (pipeUnit() === 'in' ? String(Math.round(toQ(v, 'sectionDim') * 1000) / 1000) : String(Math.round(v * 10000) / 10));
