/**
 * How numbers are shown: in the project's units and, per quantity, with a fixed number of
 * decimals when the project sets one (`project-setup.svelte.ts`, `utils/units.ts`).
 */
import { uiStore } from './ui.svelte';
import { projectSetup } from './project-setup.svelte';
import { t } from '../i18n';
import { i18n } from '../i18n/store.svelte';
import { setTextUnits, type TextUnit } from '../i18n/text-units';
import { chosenUnits, systemOf, type UnitChoice } from '../utils/unit-choice';
import { formatValue, formatCoordinate, fromDisplay, isUnitSystem, plainNumber, unitLabel, toDisplay, type Quantity } from '../utils/units';
import { unitInputText } from '../utils/unit-input';
import { displacementText, bareNumber, fixedNumber, ownDecimals, shellUnitIn, significantNumber, smallDisplacement, toShellIn, type ShellQuantity } from '../utils/unit-format';
import { elasticToDisplay, type DisplayQuantities } from '../engine/unit-types';

export const displayUnits = {
  get decimals() { return projectSetup.decimals; },
  setDecimals(q: Quantity, n: number | null) { projectSetup.setDecimals(q, n); },
};

/** A value in the chosen units, with the decimals set for its quantity (or automatic). */
export function fmtQ(v: number, q: Quantity): string {
  if (!Number.isFinite(v)) return '—';
  return formatValue(v, q, uiStore.unitSystem, projectSetup.decimals[q]);
}

/** A coordinate or a member length in the chosen units, to the millimetre (`formatCoordinate`). */
export function fmtCoord(v: number): string {
  if (!Number.isFinite(v)) return '—';
  return formatCoordinate(v, uiStore.unitSystem, projectSetup.decimals.length);
}

/** The unit a quantity is shown in. */
export const unitQ = (q: Quantity) => unitLabel(q, uiStore.unitSystem);

/** `fmtQ` and `toQ` for a typed engine value: the quantity must be the value's own unit. */
export function fmtTypedQ<Q extends keyof DisplayQuantities>(v: DisplayQuantities[NoInfer<Q>], q: Q): string {
  return fmtQ(v, q);
}
export const toTypedQ = <Q extends keyof DisplayQuantities>(v: DisplayQuantities[NoInfer<Q>], q: Q): number => elasticToDisplay(v, q, uiStore.unitSystem);

/** A value converted to the chosen units, full precision, for exports. */
export const toQ = (v: number, q: Quantity) => toDisplay(v, q, uiStore.unitSystem);

/** What was typed in the chosen units, in SI. */
export const fromQ = (v: number, q: Quantity) => fromDisplay(v, q, uiStore.unitSystem);

/** A section property in the chosen units, three significant figures (`significantNumber`). */
export const sigQ = (v: number, q: Quantity) => significantNumber(v, q, uiStore.unitSystem);

/** What a choice of units is called: a quick system's name, or «custom» with the length and the force it is built on. */
export function unitChoiceName(c: UnitChoice): string {
  const system = systemOf(c);
  if (isUnitSystem(system)) return t(`config.unit${system}`);
  const own = chosenUnits(c);
  return `${t('projectUnits.custom')} (${own.length}, ${own.force})`;
}
export const unitsInUse = (): string => unitChoiceName(projectSetup.units);

/** A plate's or a profile's own dimension: millimetres, or inches where sections are read in inches. */
export const fineUnit = (): 'mm' | 'in' => (unitQ('sectionDim') === 'in' ? 'in' : 'mm');
export const toFine = (m: number): number => (fineUnit() === 'in' ? toQ(m, 'sectionDim') : m * 1000);
export const fromFine = (v: number): number => (fineUnit() === 'in' ? fromQ(v, 'sectionDim') : v / 1000);
/** `mm` decimals, and two more in inches. */
export const fmtFine = (m: number, mm = 0): string => {
  if (!Number.isFinite(m)) return '—';
  const s = toFine(m).toFixed(fineUnit() === 'in' ? mm + 2 : mm);
  return Number(s) === 0 ? s.replace('-', '') : s;
};

/** A table's cell: `si` decimals in SI, as many more as a larger unit needs, and no unit. */
export const fmtAt = (v: number | null | undefined, q: Quantity, si: number): string => (v === null || v === undefined ? '—' : fixedNumber(v, q, si, uiStore.unitSystem, projectSetup.decimals[q]));

/** A result in the chosen units with `d` decimals in any of them, or with the project's own. */
export const fmtResult = (v: number, q: Quantity, d: number): string => ownDecimals(toQ(v, q), d, projectSetup.decimals[q]);

/** `fmtAt` without the zeros that only fill. */
export const fmtBare = (v: number | null | undefined, q: Quantity, si: number): string => (v === null || v === undefined ? '—' : bareNumber(v, q, si, uiStore.unitSystem, projectSetup.decimals[q]));

/** `fmtAt` with the reader's decimal and thousands marks; `fixed` keeps the trailing zeros. */
export function localQ(v: number, q: Quantity, si: number, fixed = false): string {
  const s = fmtAt(v, q, si), d = (s.split('.')[1] ?? '').length;
  return Number(s).toLocaleString(i18n.locale, { minimumFractionDigits: fixed ? d : 0, maximumFractionDigits: d });
}

/** A heading that ends in a unit, «Tension [kN]», with the one it is shown in. */
export const headed = (text: string, unit: string): string => text.replace(/([([])[^()[\]]*([)\]])(\s*[:：]?)\s*$/, `$1${unit}$2$3`);

/** A slab's or a beam's dimension, said short: «20 cm», «7.87 in». */
export const dimText = (m: number, si = 1): string => String(Number(fmtAt(m, 'sectionDim', unitQ('sectionDim') === 'in' ? si + 1 : si)));
export const dimSaid = (m: number, si = 1): string => `${dimText(m, si)} ${unitQ('sectionDim')}`;
export const lengthSaid = (m: number, si = 2): string => `${fmtAt(m, 'length', si)} ${unitQ('length')}`;
/** A value as it was given, with no more digits than it has, and its unit. */
export const saidPlainly = (v: number, q: Quantity): string => `${uiStore.unitSystem === 'SI' ? +v.toFixed(4) : unitInputText(v, q, uiStore.unitSystem)} ${unitQ(q)}`;
export const areaSaid = (m2: number, si = 2): string => `${fmtAt(m2, 'planArea', si)} ${unitQ('planArea')}`;

/** A structure's displacement, in the unit its size asks for (`smallDisplacement`): the number, its unit, and the factor a column of them is exported with. */
export const smallUnit = (): string => smallDisplacement(uiStore.unitSystem).unit;
export const toSmall = (m: number): number => m * smallDisplacement(uiStore.unitSystem).factor;
export const fmtSmall = (m: number, mm = 2): string => displacementText(m, mm, uiStore.unitSystem, projectSetup.decimals.displacement).split(' ')[0]!;

/** A peak to three significant figures, which never reads 0 when it is not one. */
export const fmtPeak = (m: number): string => {
  const x = toSmall(m), size = Math.abs(x);
  return !Number.isFinite(x) ? '—' : x === 0 ? '0' : size >= 0.01 && size < 1e6 ? String(Number(x.toPrecision(3))) : x.toExponential(2);
};

/** A volume of material: cubic metres, or cubic feet where plans are read in feet. */
export const volumeUnit = (): string => (unitQ('planArea') === 'ft²' ? 'ft³' : 'm³');
export const toVolume = (m3: number): number => (volumeUnit() === 'ft³' ? m3 * toQ(1, 'planArea') ** 1.5 : m3);

/** A warping constant (length⁶), from the unit the section's other properties are in. */
export const warpingUnit = (): string => unitQ('sectionModulus').replace('³', '⁶');
export const toWarping = (m6: number): number => m6 * toQ(1, 'sectionModulus') ** 2;
/** A warping constant to read: whole cm⁶, or six figures of any other unit. */
export const fmtWarping = (m6: number): string => (warpingUnit() === 'cm⁶' ? plainNumber(toWarping(m6), 0) : String(+toWarping(m6).toPrecision(6)));

const STATED_AS: Record<Exclude<TextUnit, 'kN·m/m' | 'm³' | 'cm' | 'mm'>, Quantity> = {
  'kN·m': 'moment', 'kN/m²': 'areaLoad', 'kN/m³': 'density', 'kN/m': 'distributedLoad', kN: 'force', MPa: 'stress', kPa: 'areaLoad', 'm²': 'planArea', 'm/s': 'speed', m: 'length',
};
/** A number a sentence states in `unit`, in the project's units; null where the two are the same. */
export function statedIn(v: number, unit: TextUnit): { text: string; unit: string } | null {
  if (uiStore.unitSystem === 'SI') return null;
  if (unit === 'mm' || unit === 'cm') return fineUnit() === 'in' ? { text: fmtFine(v / (unit === 'mm' ? 1000 : 100)), unit: 'in' } : null;
  if (unit === 'm³') return volumeUnit() === 'm³' ? null : { text: String(+toVolume(v).toPrecision(4)), unit: volumeUnit() };
  if (unit === 'kN·m/m') {
    const per = toQ(1, 'moment') / toQ(1, 'length');
    return per === 1 ? null : { text: String(+(v * per).toPrecision(4)), unit: `${unitQ('moment')}/${unitQ('length')}` };
  }
  const q = STATED_AS[unit];
  return toQ(1, q) === 1 ? null : { text: fmtQ(v, q), unit: unitQ(q) };
}
setTextUnits(statedIn, () => (1.1).toLocaleString(i18n.locale).charAt(1));

/** A shell's results in the project's units (`shellUnitIn`). */
export type { ShellQuantity };
export const shellUnit = (q: ShellQuantity): string => shellUnitIn(q, uiStore.unitSystem);
export const toShell = (v: number, q: ShellQuantity): number => toShellIn(v, q, uiStore.unitSystem);
/** A shell's result with the decimals set for a stress, a moment or a force, or as `auto` writes it. */
export function fmtShell(v: number, q: ShellQuantity, auto: (shown: number) => string): string {
  const own = projectSetup.decimals[q === 'shear' ? 'force' : q], x = toShell(v, q);
  return own === undefined ? auto(x) : ownDecimals(x, own, own);
}
