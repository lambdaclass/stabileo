/**
 * Which unit each magnitude is shown in: the four quick systems, a pair of length and force the
 * rest derives from, and any magnitude chosen on its own. It resolves to a `UnitSystem`: the name
 * of a quick system when it says no more than that system does, otherwise a code that states every
 * unit, so two choices that read the same are the same string.
 *
 * Pure.
 */
import { composedUnit, FORCE_UNITS, LENGTH_UNITS, type Dimension, type ForceUnit, type LengthUnit } from './unit-atoms';

export type UnitPreset = 'SI' | 'SImm' | 'MKS' | 'Imperial';
export type UnitSystem = UnitPreset | `custom:${string}`;

/** Every quick system, in the order a selector offers them. */
export const UNIT_SYSTEMS: readonly UnitPreset[] = ['SI', 'SImm', 'MKS', 'Imperial'];
export const isUnitPreset = (v: unknown): v is UnitPreset => (UNIT_SYSTEMS as readonly unknown[]).includes(v);

/** The magnitudes a person chooses a unit for. */
export const UNIT_KINDS = [
  'length', 'force', 'distributedLoad', 'areaLoad', 'moment', 'stress', 'displacement', 'sectionDim', 'sectionProps', 'density', 'springK', 'springKr', 'temperature', 'speed',
] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

export type KindUnits = Record<UnitKind, string> & {
  /** The unit an area and an inertia of the model are written in; the quick systems write them apart from a section table's. */
  area: string;
  /** A displacement chosen in metres stays in metres; the quick SI writes its small ones in mm. */
  metres?: true;
};

export const PRESET_UNITS: Record<UnitPreset, KindUnits> = {
  SI: {
    length: 'm', force: 'kN', distributedLoad: 'kN/m', areaLoad: 'kN/m²', moment: 'kN·m', stress: 'MPa', displacement: 'm', sectionDim: 'cm', sectionProps: 'cm',
    density: 'kN/m³', springK: 'kN/m', springKr: 'kN·m/rad', temperature: '°C', speed: 'm/s', area: 'm',
  },
  SImm: {
    length: 'mm', force: 'kN', distributedLoad: 'kN/m', areaLoad: 'kN/m²', moment: 'kN·m', stress: 'MPa', displacement: 'mm', sectionDim: 'mm', sectionProps: 'mm',
    density: 'kN/m³', springK: 'kN/m', springKr: 'kN·m/rad', temperature: '°C', speed: 'm/s', area: 'mm',
  },
  MKS: {
    length: 'm', force: 'tf', distributedLoad: 'tf/m', areaLoad: 'kgf/m²', moment: 'tf·m', stress: 'kgf/cm²', displacement: 'cm', sectionDim: 'cm', sectionProps: 'cm',
    density: 'tf/m³', springK: 'tf/m', springKr: 'tf·m/rad', temperature: '°C', speed: 'm/s', area: 'cm',
  },
  Imperial: {
    length: 'ft', force: 'kip', distributedLoad: 'kip/ft', areaLoad: 'psf', moment: 'kip·ft', stress: 'ksi', displacement: 'in', sectionDim: 'in', sectionProps: 'in',
    density: 'pcf', springK: 'kip/ft', springKr: 'kip·ft/rad', temperature: '°F', speed: 'mph', area: 'in',
  },
};

/** What a menu offers. Any other unit of the right dimension is read and kept when a project states it. */
export const UNIT_OPTIONS: Record<UnitKind, readonly string[]> = {
  length: LENGTH_UNITS,
  force: FORCE_UNITS,
  distributedLoad: ['N/m', 'kN/m', 'N/mm', 'kgf/m', 'tf/m', 'lbf/in', 'lbf/ft', 'kip/in', 'kip/ft'],
  areaLoad: ['N/m²', 'kN/m²', 'kPa', 'kgf/m²', 'tf/m²', 'psf', 'ksf'],
  moment: ['N·mm', 'N·m', 'kN·cm', 'kN·m', 'MN·m', 'kgf·cm', 'kgf·m', 'tf·m', 'lbf·in', 'lbf·ft', 'kip·in', 'kip·ft'],
  stress: ['kPa', 'MPa', 'kN/cm²', 'kgf/cm²', 'tf/m²', 'psi', 'ksi'],
  displacement: ['mm', 'cm', 'm', 'in', 'ft'],
  sectionDim: ['mm', 'cm', 'm', 'in'],
  sectionProps: ['mm', 'cm', 'm', 'in'],
  density: ['N/m³', 'kN/m³', 'kgf/m³', 'tf/m³', 'pcf'],
  springK: ['N/m', 'N/mm', 'kN/m', 'kN/cm', 'kN/mm', 'kgf/cm', 'tf/m', 'lbf/in', 'kip/in', 'kip/ft'],
  springKr: ['N·m/rad', 'kN·m/rad', 'kgf·m/rad', 'tf·m/rad', 'kip·in/rad', 'kip·ft/rad'],
  temperature: ['°C', '°F'],
  speed: ['m/s', 'km/h', 'mph'],
};

const DIMENSIONS: Partial<Record<UnitKind, Dimension>> = {
  length: { force: 0, length: 1 }, force: { force: 1, length: 0 }, distributedLoad: { force: 1, length: -1 }, areaLoad: { force: 1, length: -2 },
  moment: { force: 1, length: 1 }, stress: { force: 1, length: -2 }, displacement: { force: 0, length: 1 }, sectionDim: { force: 0, length: 1 },
  sectionProps: { force: 0, length: 1 }, density: { force: 1, length: -3 }, springK: { force: 1, length: -1 }, springKr: { force: 1, length: 1 },
};

/** The powers another magnitude writes a unit with: an area and an inertia from a section's, a bimoment from a moment's. */
const RAISED: Partial<Record<UnitKind, readonly (readonly [string, number])[]>> = { sectionProps: [['²', 2], ['³', 3], ['⁴', 4]], moment: [['²', 2]] };
const LONGEST = 16;

/** Whether `unit` measures the magnitude: one of the menu's, or any composition of its dimension that reads with the powers it is written with. */
export function isUnitOf(kind: UnitKind, unit: unknown): unit is string {
  if (typeof unit !== 'string' || unit.length > LONGEST) return false;
  if (UNIT_OPTIONS[kind].includes(unit)) return true;
  const dim = DIMENSIONS[kind], own = dim && composedUnit(unit);
  if (!own || own.dim.force !== dim.force || own.dim.length !== dim.length || unit.endsWith('/rad') !== (kind === 'springKr')) return false;
  return (RAISED[kind] ?? []).every(([mark, power]) => { const d = composedUnit(unit + mark)?.dim; return d?.force === dim.force && d.length === power; });
}

export type { ForceUnit, LengthUnit };

export interface UnitChoice {
  /** The quick system it starts from, and the one an app that knows no other choice reads. */
  system: UnitPreset;
  length?: LengthUnit;
  force?: ForceUnit;
  per?: Partial<Record<UnitKind, string>>;
}

const isImperial = (u: string) => u === 'in' || u === 'ft' || u === 'lbf' || u === 'kip';

/** Every unit from a length and a force: a quick system when they are its own, otherwise composed from the two and what each trade writes. */
export function derivedUnits(length: LengthUnit, force: ForceUnit): KindUnits {
  const quick = UNIT_SYSTEMS.find((s) => PRESET_UNITS[s].length === length && PRESET_UNITS[s].force === force);
  if (quick) return { ...PRESET_UNITS[quick] };
  const feet = isImperial(length), technical = force === 'kgf' || force === 'tf', pounds = force === 'lbf' || force === 'kip';
  const over = feet ? 'ft' : 'm', small = feet ? 'in' : length === 'mm' ? 'mm' : 'cm';
  return {
    length, force,
    moment: `${force}·${length}`, distributedLoad: `${force}/${length}`, springK: `${force}/${length}`, springKr: `${force}·${length}/rad`,
    areaLoad: feet && force === 'lbf' ? 'psf' : feet && force === 'kip' ? 'ksf' : `${force}/${over}²`,
    stress: technical ? 'kgf/cm²' : force === 'lbf' ? 'psi' : force === 'kip' ? 'ksi' : 'MPa',
    density: feet && pounds ? 'pcf' : technical || pounds ? `${force}/${over}³` : `kN/${over}³`,
    displacement: feet ? 'in' : technical ? 'cm' : 'mm',
    sectionDim: small, sectionProps: small, area: small,
    temperature: feet && pounds ? '°F' : '°C', speed: feet && pounds ? 'mph' : 'm/s',
  };
}

export function chosenUnits(c: UnitChoice): KindUnits {
  const base = PRESET_UNITS[c.system];
  const out: KindUnits = c.length || c.force ? derivedUnits(c.length ?? (base.length as LengthUnit), c.force ?? (base.force as ForceUnit)) : { ...base };
  for (const k of UNIT_KINDS) if (c.per?.[k]) out[k] = c.per[k]!;
  if (c.per?.sectionProps) out.area = c.per.sectionProps;
  if (c.per?.displacement === 'm') out.metres = true;
  return out;
}

const CODED = [...UNIT_KINDS, 'area'] as const;
const CUSTOM = 'custom:';

/** The system a choice resolves to. */
export function systemOf(c: UnitChoice): UnitSystem {
  if (!c.length && !c.force && !c.per) return c.system;
  const own = chosenUnits(c);
  const quick = own.metres ? undefined : UNIT_SYSTEMS.find((s) => CODED.every((k) => PRESET_UNITS[s][k] === own[k]));
  return quick ?? `${CUSTOM}${CODED.map((k) => own[k]).join(';')}${own.metres ? ';metres' : ''}`;
}

/** The units of a system. A code that is not one reads as SI, the units the model is kept in. */
export function unitsOf(system: UnitSystem): KindUnits {
  if (isUnitPreset(system)) return PRESET_UNITS[system];
  const parts = String(system).startsWith(CUSTOM) ? system.slice(CUSTOM.length).split(';') : [];
  const own = Object.fromEntries(CODED.map((k, i) => [k, parts[i]])) as unknown as KindUnits;
  if (!UNIT_KINDS.every((k) => isUnitOf(k, own[k])) || !isUnitOf('sectionProps', own.area)) return PRESET_UNITS.SI;
  if (parts[CODED.length] === 'metres') own.metres = true;
  return own;
}

/** A stored choice, part by part: a unit this version does not know is left out, and its magnitude reads in what the rest gives. */
export function readChoice(v: unknown): UnitChoice | null {
  const s = v as { system?: unknown; length?: unknown; force?: unknown; per?: Record<string, unknown> | null } | null | undefined;
  if (!isUnitPreset(s?.system)) return null;
  const per: Partial<Record<UnitKind, string>> = {};
  for (const k of UNIT_KINDS) if (isUnitOf(k, s.per?.[k])) per[k] = s.per![k] as string;
  return {
    system: s.system,
    ...(isUnitOf('length', s.length) ? { length: s.length as LengthUnit } : {}),
    ...(isUnitOf('force', s.force) ? { force: s.force as ForceUnit } : {}),
    ...(Object.keys(per).length ? { per } : {}),
  };
}
