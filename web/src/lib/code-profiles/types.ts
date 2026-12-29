import type { Unit } from './units';

export type { Unit } from './units';

export const PROFILE_SCHEMA_VERSION = 1;

/** transcribed: read from one source; checked: confirmed in sources weighing CHECKED_WEIGHT or more, one of them official or legal; toConfirm: not yet compared with the text, or the sources disagree. A value without a status is transcribed. */
export type Status = 'transcribed' | 'checked' | 'toConfirm';
export const STATUSES: readonly Status[] = ['transcribed', 'checked', 'toConfirm'];

/** `source` is the id of one of `meta.sources`, the code the clause belongs to; without it, the first one. `alsoIn` names the other sources where the same value was read. `label` names the clause for a reader of the profile and is never rendered. */
export interface Cite { clause: string; page?: string; source?: string; alsoIn?: string[]; label?: string }
/**
 * What kind of provision a value is. obligation: the code requires it. permitted: one of the options the code allows.
 * nationalChoice: a parameter each national annex fixes, here at its recommended value. criterion: Stabileo's own
 * reading where the code is silent. recommendation: a commentary or note that does not bind. Absent: not classified yet.
 * A value a profile takes from the profile it extends is inherited (`originOf`), whatever its kind.
 */
export type ProvisionKind = 'obligation' | 'permitted' | 'nationalChoice' | 'criterion' | 'recommendation';
export const PROVISION_KINDS: readonly ProvisionKind[] = ['obligation', 'permitted', 'nationalChoice', 'criterion', 'recommendation'];

export interface Val<T = number> { v: T; unit?: Unit; cite: Cite; status?: Status; provision?: ProvisionKind }
export interface Table {
  unit: Unit; cite: Cite; status?: Status; provision?: ProvisionKind; interp?: 'none' | 'linear' | 'step';
  axes: Array<{ name: string; values: Array<number | string> }>;
  values: number[] | number[][];
}
/** A table whose rows are named, so that a profile that extends another replaces single rows. */
export interface KeyedTable { unit: Unit; cite: Cite; status?: Status; provision?: ProvisionKind; columns: string[]; rows: Record<string, number[]> }
/** A formula of the closed catalog (`formulas.ts`), with its coefficients. */
export interface Formula { f: string; k: Record<string, number>; cite: Cite; status?: Status; provision?: ProvisionKind }
/** A procedure a programmer implements, registered by id. */
export interface Hook { hook: string; params?: Record<string, unknown> }
export interface Input {
  key: string; label: Record<string, string>; unit: Unit; cite: Cite; kind: 'number' | 'choice' | 'bool';
  options?: string[]; min?: number; max?: number; default?: number | string | boolean;
}
/**
 * Where a value was read. official: the issuing body's text. legal: a repository allowed to publish it.
 * faithfulCopy: a third party's copy of the official text with its header, edition and licence visible.
 * university, handbook: a course, textbook, manual, official commentary or worked example. thirdParty: anything
 * of unclear provenance.
 */
export type SourceKind = 'official' | 'legal' | 'faithfulCopy' | 'university' | 'handbook' | 'thirdParty';
export const SOURCE_WEIGHTS: Readonly<Record<SourceKind, number>> = { official: 3, legal: 2, faithfulCopy: 2, university: 2, handbook: 2, thirdParty: 1 };
/** The kinds a cite's own source may have: the text of the code itself. */
export const CODE_TEXT_KINDS: readonly SourceKind[] = ['official', 'legal', 'faithfulCopy'];
/** A value is checked when the sources it was read in weigh this much, one of them official or legal. */
export const CHECKED_WEIGHT = 6;

/**
 * `id` is the regulation id the app cites a code text by; any id for the other kinds. `work` is the text a source
 * is an edition, a reproduction or a part of: sources of one work count once, at the weight of the strongest
 * (METHOD.md, and the independence theorem of `lean/BuildingCodes/Method.lean`). Absent, the source is its own work.
 */
export interface Source { id: string; title: string; edition: string; kind: SourceKind; url?: string; work?: string }
export type Role = 'loads' | 'rc' | 'steel' | 'timber';
export type Maturity = 'draft' | 'provisional' | 'validated';
export interface Meta {
  schema: number; id: string; extends?: string;
  role: Role;
  title: string; edition: string; revision: number; country: string;
  sources: Source[];
  maintainers: string[]; maturity: Maturity;
  notes?: string[];
}

export type ActionKind = 'permanent' | 'imposed' | 'roofImposed' | 'snow' | 'rain' | 'wind' | 'seismic' | 'thermal' | 'earthPressure' | 'fluid';

export type Combinations =
  | { form: 'generated'; gamma: { gSup: Val; gInf: Val; q: Val }; xi?: Val; psi: KeyedTable;
      equations?: string[]; exclusive: string[][]; notActing: boolean }
  | { form: 'enumerated'; notActing: boolean;
      rules: Array<{ id: string; purpose: 'strength' | 'service'; terms: string; cite: Cite }>;
      exceptions?: Array<{ id: string; when: string; set: Record<string, number>; cite: Cite }> }
  | Hook;

export type OccupancyKind =
  | 'residential' | 'office' | 'commercial' | 'education' | 'health' | 'assembly'
  | 'industrial' | 'storage' | 'parking' | 'roof' | 'circulation' | 'other';
export type AssemblyKind = 'passengerGarage' | 'truckGarage' | 'publicAssembly';

/** One row of an occupancy table. `q` is null where the code sends the reader to another clause (`see`). */
export interface Occupancy {
  key: string; label?: string; kind: OccupancyKind; group?: string;
  q: number | null; Q?: number | null;
  assembly?: AssemblyKind; noReduction?: boolean; see?: string; rule?: string;
  cite?: Cite; status?: Status; note?: string;
  tags?: Record<string, string | boolean>;
}
/** Every row cites `cite` first, then its own. A row's label key is `labelPrefix` + (`label` or `key`). */
export interface OccupancyTable {
  units: { q: Unit; Q: Unit }; cite: Cite[]; status?: Status; labelPrefix: string;
  rows: Occupancy[];
}

export interface LoadsProfile {
  meta: Meta & { role: 'loads' };
  symbols?: Record<string, ActionKind>;
  combinations?: Combinations;
  imposed: {
    occupancies: OccupancyTable;
    reduction?: { form: 'kllArea'; kll: Record<string, number>; threshold: Val; floors: [number, number] }
      | { form: 'alphaAalphaN'; a0: Val; psi0: number; floorCD?: number }
      | { form: 'steps'; area?: Formula; floors: Table; columnsOnly?: boolean } | Hook;
    partition?: { kind: 'minimum'; min: Val; exemptAbove?: Val } | { kind: 'choices'; values: number[]; walls: number[]; cite: Cite } | { kind: 'typed' };
  };
  wind?: {
    inputs: Input[]; basicSpeed: Formula; density: Val; factors?: Record<string, Val>;
    profile: { form: 'powerLaw'; exposures: Table; zMin: Val } | { form: 'logLaw'; terrains: Table; zMax: Val; kr: Formula; peak: number }
      | { form: 'heightBands'; bands: Table } | Hook;
    pressures: { walls: Table | Hook; roof?: Table | Hook; distribution: Hook };
  } | null;
  snow?: {
    inputs: Input[];
    ground: { form: 'typed' } | { form: 'zoneAltitude'; formula: Formula } | { form: 'zoneAltitudeTable'; table: Table } | Hook;
    roof: { exposure: Table; thermal?: Val; importance?: Table; shape: Table | Formula; arrangements: Hook };
  } | null;
  seismic?: {
    inputs: Input[];
    spectrum: { form: 'agSoilType'; soil: Table; plateau: number; floor: Val; importance: Table }
      | { form: 'twoParameter'; fs: Table; f1: Table; tl: Val; importance: Table }
      | { form: 'zoneTable'; zones: Table; ca: Table; cv: Table; risk: Table } | Hook;
    reduction: { form: 'typedQ' } | { form: 'systemTable'; systems: Table } | Hook;
    period: { ct: Table; exponent: number | Table; cap?: Table };
    massShare: Table; staticMethod: Hook; vertical?: Hook;
  } | null;
}

export type Resistance =
  | { kind: 'phi'; tension: Val; compressionTied: Val; compressionSpiral: Val; shear: Val; strainTension: Val }
  | { kind: 'gamma'; gammaC: Val; gammaS: Val; alphaCC: Val; alphaCCShear: Val; alphaCT: Val };

/** The sections marked optional are the ones no part of the app reads from a profile yet. */
export interface RcProfile {
  meta: Meta & { role: 'rc' };
  materials: {
    concrete?: { grades: Array<{ name: string; fck: number; cube?: number }>; epsCu: Val; block: Formula; fct: Formula; ec: Formula };
    steel: { grades?: Array<{ name: string; fyk: number }>; es: Val };
    bars?: { diameters: number[]; stirrups: number[]; mesh: number[]; naming: 'mm' | 'usNumber' };
  };
  resistance: Resistance;
  beams: { minSteel: Formula; maxRatio: Val; xuLimit?: Table; highStrengthDuctilityNumerator?: Val; linkMin: Formula; linkMaxSpacing: Val; linkMaxSpacingAbs?: Val };
  slabs?: { maxSpacing: Formula };
  shear: Formula | Hook; torsion?: Hook;
  punching: { perimeterAt?: Val; beta?: Table; vmax?: Formula; method?: Hook };
  anchorageMin?: Formula;
  detailing?: { cover: Table; anchorage: Formula; lap: { factors: Table; min: Val }; hook: Formula | Hook; mandrel: Table; minClear: Formula };
  columns: { rhoMin: Formula; rhoMax: Val; minDim?: Val; minBarDia: Val; maxBarSpacing?: Val; tieSpacing?: Formula; minEccentricity?: Formula; slenderness: Formula | Hook };
  /** `rhoMinH` by the yield strength of the bars, MPa; `effectiveThickness` is the most of the thickness it is taken over. */
  walls?: { rhoMinV?: Val; rhoMinH: Val | Table; effectiveThickness?: Val; boundary?: Hook };
  crack?: { form: 'barTables'; maxDia: Table; maxSpacing: Table } | Formula | Hook;
  seismicDetailing?: Hook;
  rows?: Record<'beam' | 'line' | 'column' | 'slab' | 'wall' | 'punching', Hook>;
}

export type CodeProfile = LoadsProfile | RcProfile;

export interface ProfileIssue { path: string; message: string }
