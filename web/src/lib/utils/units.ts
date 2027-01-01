// Unit system conversion utilities: the factors come from `unit-atoms.ts`, which unit each
// magnitude takes from `unit-choice.ts`.
// Internal model always uses SI (m, kN, kN/m, kN·m, MPa, m², m⁴); files keep SI whatever is shown.
// SI (mm) display is SI with lengths in mm: coordinates, displacements and section properties
//   (mm, mm², mm⁴, mm³); forces, loads per metre and per square metre, stresses stay as in SI.
// Technical metric (MKS) display uses: m, tf, tf/m, tf·m, kgf/cm², cm², cm⁴, cm of displacement
// Imperial display uses: ft, kip, kip/ft, kip·ft, ksi, in², in⁴

import { composedUnit, scaled, type Ratio } from './unit-atoms';
import { isUnitPreset, unitsOf, UNIT_SYSTEMS, type UnitKind, type UnitPreset, type UnitSystem } from './unit-choice';

export { UNIT_SYSTEMS, type UnitPreset, type UnitSystem };
/** Whether a stored value names a quick system (a preference read back from the browser). */
export const isUnitSystem = isUnitPreset;

export type Quantity =
  | 'length'           // m ↔ ft
  | 'force'            // kN ↔ kip
  | 'moment'           // kN·m ↔ kip·ft
  | 'bimoment'         // kN·m² ↔ kip·ft² (the warping DOF's reaction)
  | 'distributedLoad'  // kN/m ↔ kip/ft
  | 'stress'           // MPa ↔ ksi
  | 'area'             // m² ↔ in² (a cross-section's area; `sectionArea` for the section tables)
  | 'planArea'         // m² ↔ ft²: a building's area (tributary, wall, roof), m² in every metric system
  | 'inertia'          // m⁴ ↔ in⁴
  | 'density'          // kN/m³ ↔ pcf (lb/ft³)
  | 'displacement'     // m ↔ in
  | 'rotation'         // rad ↔ rad (same)
  | 'springK'          // kN/m ↔ kip/ft
  | 'springKr'         // kN·m/rad ↔ kip·ft/rad
  | 'temperature'      // °C ↔ °F, a temperature (affine)
  | 'temperatureDelta' // °C ↔ °F, a difference: ΔT and gradients (no 32° offset)
  | 'areaLoad'         // kN/m² ↔ psf
  | 'speed'            // m/s ↔ mph
  // A cross-section's properties: shown in cm in SI, as section tables give them.
  | 'sectionArea'      // m² → cm² ↔ in²
  | 'sectionInertia'   // m⁴ → cm⁴ ↔ in⁴
  | 'sectionModulus'   // m³ → cm³ ↔ in³
  | 'sectionDim';      // m → cm ↔ in (a dimension of a cross-section)

/** Which chosen unit each quantity is written in, and the power of it. */
const WRITTEN: Record<Exclude<Quantity, 'rotation'>, readonly [UnitKind | 'area' | 'plan', string?]> = {
  length: ['length'], force: ['force'], moment: ['moment'], bimoment: ['moment', '²'], distributedLoad: ['distributedLoad'], stress: ['stress'],
  area: ['area', '²'], planArea: ['plan', '²'], inertia: ['area', '⁴'], density: ['density'], displacement: ['displacement'],
  springK: ['springK'], springKr: ['springKr'], temperature: ['temperature'], temperatureDelta: ['temperature'], areaLoad: ['areaLoad'], speed: ['speed'],
  sectionArea: ['sectionProps', '²'], sectionInertia: ['sectionProps', '⁴'], sectionModulus: ['sectionProps', '³'], sectionDim: ['sectionDim'],
};
export const UNIT_QUANTITIES = [...Object.keys(WRITTEN), 'rotation'] as readonly Quantity[];

const SPEEDS: Record<string, Ratio> = { 'm/s': [1, 1], 'km/h': [18, 5], mph: [1, 0.44704] };

/** A display value is `v × num / den + offset`. */
interface Shown { label: string; num: number; den: number; offset: number }

function shownIn(q: Quantity, system: UnitSystem): Shown {
  if (q === 'rotation') return { label: 'rad', num: 1, den: 1, offset: 0 };
  const own = unitsOf(system), [kind, power = ''] = WRITTEN[q];
  const label = (kind === 'plan' ? (own.length === 'ft' || own.length === 'in' ? 'ft' : 'm') : own[kind]) + power;
  if (kind === 'temperature') return label === '°F' ? { label, num: 9, den: 5, offset: q === 'temperature' ? 32 : 0 } : { label, num: 1, den: 1, offset: 0 };
  const ratio = kind === 'speed' ? SPEEDS[label]! : composedUnit(label)!.ratio;
  const [num, den] = kind === 'stress' ? scaled(ratio, 1000) : ratio;
  return { label, num, den, offset: 0 };
}

const tables = new Map<UnitSystem, Map<Quantity, Shown>>();
function shown(q: Quantity, system: UnitSystem): Shown {
  let table = tables.get(system);
  if (!table) tables.set(system, table = new Map(UNIT_QUANTITIES.map((k) => [k, shownIn(k, system)])));
  return table.get(q)!;
}

/** Convert an SI value to display value in the given unit system. */
export function toDisplay(value: number, qty: Quantity, system: UnitSystem): number {
  const { num, den, offset } = shown(qty, system);
  const v = den === 1 ? value * num : value * num / den;
  return offset ? v + offset : v;
}

/** Convert a display value (in the given unit system) back to SI. */
export function fromDisplay(value: number, qty: Quantity, system: UnitSystem): number {
  const { num, den, offset } = shown(qty, system);
  const v = offset ? value - offset : value;
  return den === 1 ? v / num : v * den / num;
}

/** Get the unit label string for a quantity in a given system. */
export const unitLabel = (qty: Quantity, system: UnitSystem): string => shown(qty, system).label;

/**
 * Format a value with appropriate precision for display.
 *
 * A value that rounds to zero is "0", never "-0.00" nor "0.000" beside a "0" elsewhere; a value
 * that is not a number is "—". Without fixed decimals the precision follows the size of the
 * ROUNDED value, so 99.996 reads "100.0" like 100 does, not "100.00".
 */
export function formatValue(value: number, qty: Quantity, system: UnitSystem, decimals?: number): string {
  return formatShown(toDisplay(value, qty, system), decimals);
}

/** A figure already in its unit, as `formatValue` writes one. */
export function formatShown(v: number, decimals?: number): string {
  if (!Number.isFinite(v)) return '—';
  const fixed = (d: number) => { const s = v.toFixed(d); return Number(s) === 0 ? '0' : s; };
  // A fixed number of decimals when the reader asked for one for this quantity.
  if (decimals !== undefined && decimals >= 0) return fixed(decimals);
  const abs = Math.abs(v);
  if (abs < 1e-10) return '0';
  if (abs >= 999.5) return fixed(0);
  if (abs >= 99.95) return fixed(1);
  if (abs >= 0.995) return fixed(2);
  if (abs >= 0.0099995) return fixed(4);
  return v.toExponential(3);
}

/**
 * What a reaction on a degree of freedom is: a force on a translation (ux…), a moment on a
 * rotation (rx…), and a bimoment on the 3D solver's seventh, `warping`, which reading it as
 * «not a rotation» labelled kN.
 */
export function dofQuantity(dof: string): 'force' | 'moment' | 'bimoment' {
  return dof === 'warping' ? 'bimoment' : dof.startsWith('r') ? 'moment' : 'force';
}

/**
 * A coordinate or a member length as a readout: fixed decimals, enough to show a millimetre in
 * the unit the length is shown in (3 in metres and in feet, 1 in centimetres), unless the reader
 * set decimals for lengths. The automatic precision of `formatValue` reads 150.25 m as «150.3»
 * and 1234.567 m as «1235», which is a node half a metre away from where it is.
 */
export function formatCoordinate(value: number, system: UnitSystem, decimals?: number): string {
  const mm = Math.max(0, Math.ceil(-Math.log10(toDisplay(0.001, 'length', system)) - 1e-9));
  return formatValue(value, 'length', system, decimals ?? mm);
}

/**
 * The decimals a reader set per quantity (`store/display-units.svelte.ts` keeps them and calls
 * `setDisplayDecimals`), for the formatters that run outside the store: the diagram labels.
 */
let displayDecimals: Partial<Record<Quantity, number>> = {};
export function setDisplayDecimals(d: Partial<Record<Quantity, number>>): void { displayDecimals = { ...d }; }
export const shownDecimals = (q: Quantity): number | undefined => displayDecimals[q];

/**
 * A diagram value with its unit, the one formatter of the 2D and 3D labels: the reader's decimals
 * for the quantity when set, otherwise 0 decimals from 100, 1 from 10, 2 below; never "-0.00".
 * Moments are shown sagging-positive (the internal sign is hogging-positive), so `moment` negates.
 */
export function formatDiagramValue(value: number, qty: 'force' | 'moment', system: UnitSystem): string {
  if (!Number.isFinite(value)) return '—';
  const v = toDisplay(qty === 'moment' ? -value : value, qty, system);
  const abs = Math.abs(v);
  const sized = abs >= 99.5 ? 0 : abs >= 9.95 ? 1 : 2;
  // What SI reads as something is not nothing in a larger unit: 5 kN is 0.005 MN.
  const d = displayDecimals[qty] ?? (abs < 0.005 && Math.abs(value) >= 0.005 ? 1 - Math.floor(Math.log10(abs)) : sized);
  const s = v.toFixed(d);
  return `${Number(s) === 0 ? (0).toFixed(d) : s} ${unitLabel(qty, system)}`;
}

/**
 * A number for a table cell: at most `maxDecimals` decimals, trailing zeros dropped, a point for
 * the decimals and no grouping, as every other table of the app writes them; "—" when it is not
 * a number; never "-0". It replaces `toLocaleString(undefined, …)`, which followed the BROWSER's
 * locale, not the app's: in a Spanish browser 1234 kN read "1.234", which looks like 1,234 kN.
 */
export function plainNumber(v: number, maxDecimals = 2): string {
  if (!Number.isFinite(v)) return '—';
  const r = Number(v.toFixed(maxDecimals));
  return Object.is(r, -0) || r === 0 ? '0' : String(r);
}
