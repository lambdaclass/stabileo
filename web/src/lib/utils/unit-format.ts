/**
 * Fixed-decimal readouts in any unit system, for the places that wrote a value
 * with a set number of decimals in kN or metres: the 2D canvas labels and the
 * Basic calculation report. The decimals are given for SI and grow in a system
 * whose unit is larger (a tonne-force is ten kilonewtons, so a label that read
 * to 0.1 kN reads to 0.01 tf), which keeps the same resolution in every system
 * and leaves the SI text exactly as it was.
 */
import { shownDecimals, toDisplay, unitLabel, type Quantity, type UnitSystem } from './units';
import { unitsOf } from './unit-choice';

const againstSI = (q: Quantity, us: UnitSystem) => Math.abs((toDisplay(1, q, us) - toDisplay(0, q, us)) / toDisplay(1, q, 'SI'));

/** How many more decimals a quantity needs in `us` to keep the SI resolution. */
export function extraDecimals(q: Quantity, us: UnitSystem): number {
  if (us === 'SI') return 0;
  const ratio = againstSI(q, us);
  if (!(ratio > 0) || !Number.isFinite(ratio)) return 0;
  return Math.max(0, Math.round(-Math.log10(ratio)));
}

/** Decimals of a column that has four or two in kN or tf: more only for a unit a hundred times larger or so (MN). */
export const tableDecimals = (base: number, q: Quantity, us: UnitSystem): number => base + Math.max(0, extraDecimals(q, us) - 1);

/** «-0.0» reads «0.0». */
function noNegZero(s: string, d: number): string {
  return Number(s) === 0 ? (0).toFixed(d) : s;
}

/** A figure already in its unit, with `d` decimals, or with the `own` ones a project sets for the quantity. */
export const ownDecimals = (shown: number, d: number, own: number | undefined): string => (own === undefined ? shown.toFixed(d) : noNegZero(shown.toFixed(own), own));

/** The zeros after a point say a resolution a unit ten times finer than SI's does not need: «250 kgf/m», not «250.0». */
const dropsZeros = (q: Quantity, us: UnitSystem) => us !== 'SI' && againstSI(q, us) >= 10;

/**
 * A value in `us` with `siDecimals` decimals in SI (more in a larger unit), no unit; the
 * project's own decimals for the quantity when it sets them.
 */
export function fixedNumber(v: number, q: Quantity, siDecimals: number, us: UnitSystem, own = shownDecimals(q)): string {
  if (!Number.isFinite(v)) return '—';
  const d = own ?? siDecimals + extraDecimals(q, us);
  const s = noNegZero(toDisplay(v, q, us).toFixed(d), d);
  return own === undefined && dropsZeros(q, us) ? String(Number(s)) : s;
}

/** `fixedNumber` without the zeros that only fill («96», not «96.00»), unless the decimals were chosen for the project. */
export function bareNumber(v: number, q: Quantity, siDecimals: number, us: UnitSystem, own = shownDecimals(q)): string {
  const s = fixedNumber(v, q, siDecimals, us, own);
  return own === undefined && Number.isFinite(v) ? String(Number(s)) : s;
}

/** Below this, in SI, a value is what arithmetic leaves of a zero. */
const NOTHING = 1e-9;

/**
 * A load as someone put it there, with its unit: `fixedNumber`, and two significant figures for
 * one that would otherwise read 0.
 */
export function loadQuantity(v: number, q: Quantity, siDecimals: number, us: UnitSystem): string {
  const s = fixedNumber(v, q, siDecimals, us);
  if (Number(s) !== 0 || !(Math.abs(v) > NOTHING) || shownDecimals(q) !== undefined) return `${s} ${unitLabel(q, us)}`;
  return `${significantNumber(v, q, us, 2)} ${unitLabel(q, us)}`;
}

/** The same with its unit: «12.5 kN», «1.27 tf». */
export function fixedQuantity(v: number, q: Quantity, siDecimals: number, us: UnitSystem): string {
  return `${fixedNumber(v, q, siDecimals, us)} ${unitLabel(q, us)}`;
}

/**
 * A value as typed rather than computed: at most `siDecimals` decimals (more in a
 * larger unit) with the trailing zeros dropped, so a 10 kN load reads «10 kN»
 * and the same load in tonnes-force «1.02 tf».
 */
export function plainQuantity(v: number, q: Quantity, siDecimals: number, us: UnitSystem): string {
  if (!Number.isFinite(v)) return '—';
  const own = shownDecimals(q);
  const r = Number(toDisplay(v, q, us).toFixed(own ?? siDecimals + extraDecimals(q, us)));
  if (r === 0 && own === undefined && Math.abs(v) > NOTHING) return `${significantNumber(v, q, us, 2)} ${unitLabel(q, us)}`;
  return `${r === 0 ? 0 : r} ${unitLabel(q, us)}`;
}

/**
 * Displacements at the size a structure moves: millimetres in SI (as the
 * results table gives them), centimetres in the technical metric system and
 * inches in imperial. `factor` takes metres to that unit, `extra` is the
 * decimals to add to a millimetre readout to keep its resolution.
 */
export function smallDisplacement(us: UnitSystem): { factor: number; unit: string; extra: number } {
  const own = unitsOf(us);
  if (own.displacement === 'm' && !own.metres) return { factor: 1000, unit: 'mm', extra: 0 };
  const factor = toDisplay(1, 'displacement', us);
  return { factor, unit: unitLabel('displacement', us), extra: Math.max(0, Math.round(Math.log10(1000 / factor))) };
}

/**
 * What a shell's results come in, per metre of its section. The quick SI systems read its stresses
 * in kN/m², as the solver gives them; any other reads them in the unit of a stress.
 */
export type ShellQuantity = 'stress' | 'moment' | 'shear';
const plainShellStress = (us: UnitSystem) => us === 'SI' || us === 'SImm';
export function shellUnitIn(q: ShellQuantity, us: UnitSystem): string {
  if (q === 'stress') return plainShellStress(us) ? 'kN/m²' : unitLabel('stress', us);
  const length = unitLabel('length', us);
  return `${unitLabel(q === 'moment' ? 'moment' : 'force', us)}/${length === 'mm' ? 'm' : length}`;
}
export function toShellIn(v: number, q: ShellQuantity, us: UnitSystem): number {
  if (q === 'stress') return plainShellStress(us) ? v : toDisplay(v / 1000, 'stress', us);
  return toDisplay(v, q === 'moment' ? 'moment' : 'force', us) / (unitLabel('length', us) === 'mm' ? 1 : toDisplay(1, 'length', us));
}

/** A displacement given in metres, with `mmDecimals` decimals in mm (more in cm or in), or with the project's own. */
export function displacementText(v: number, mmDecimals: number, us: UnitSystem, own = shownDecimals('displacement')): string {
  if (!Number.isFinite(v)) return '—';
  const { factor, unit, extra } = smallDisplacement(us);
  const d = own ?? mmDecimals + extra;
  return `${noNegZero((v * factor).toFixed(d), d)} ${unit}`;
}

/**
 * A value in `us` to `digits` significant figures (whole from there up), trailing zeros dropped,
 * no unit: the section catalogue's A, I and Z. Whole inches⁴ read the weak-axis inertia of 116 of
 * the 777 catalogue profiles «0» (an IPE 80's 8.49 cm⁴ is 0.204 in⁴).
 */
export function significantNumber(v: number, q: Quantity, us: UnitSystem, digits = 3): string {
  if (!Number.isFinite(v)) return '—';
  const x = toDisplay(v, q, us);
  if (x === 0) return '0';
  const d = Math.max(0, digits - 1 - Math.floor(Math.log10(Math.abs(x))));
  const r = Number(x.toFixed(Math.min(20, d)));
  return r === 0 ? '0' : String(r);
}
