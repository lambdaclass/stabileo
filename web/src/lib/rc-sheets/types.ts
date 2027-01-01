import { DEFAULT_MIN_TIE_SPACING } from '../model/sheet-design-assumptions';
import { inRange } from '../model/reinforcement-bars';
import type { WallReinforcement } from '../design-contract/reinforcement';

export type SheetFamily = 'beam' | 'column' | 'slab' | 'wall' | 'punching' | 'footing' | 'stair';
export const SHEET_FAMILIES: readonly SheetFamily[] = ['beam', 'column', 'slab', 'wall', 'punching', 'footing', 'stair'];

export type SheetTab = 'beam' | 'vertical' | 'slab' | 'punching' | 'footing' | 'stair';
export const SHEET_TABS: readonly SheetTab[] = ['beam', 'vertical', 'slab', 'punching', 'footing', 'stair'];
export const TAB_FAMILIES: Record<SheetTab, readonly SheetFamily[]> = { beam: ['beam'], vertical: ['column', 'wall'], slab: ['slab'], punching: ['punching'], footing: ['footing'], stair: ['stair'] };
export const tabOf = (f: SheetFamily): SheetTab => (f === 'column' || f === 'wall' ? 'vertical' : f);

export type SheetCode = 'cirsoc201-2025' | 'aci318-19' | 'en1992-1-1' | 'bs-en1992-1-1' | 'ts500-2000' | 'is456-2000' | 'nbr6118-2023' | 'nsr10-c-2010' | 'ds60-2011' | 'e060-2009' | 'ntc-concreto-2023' | 'bnbc2020-concrete' | 'sni2847-2019' | 'ce2021-concrete' | 'ntc2018-concrete' | 'tcvn5574-2018';
/** The codes the sheets design to, in the order they are offered. */
export const SHEET_CODE_LIST: readonly SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'ntc-concreto-2023', 'bnbc2020-concrete', 'sni2847-2019', 'ce2021-concrete', 'ntc2018-concrete', 'tcvn5574-2018'];
/** `validated`: checked against the code's published worked examples; `provisional`: implemented and tested, not yet. */
/** `option` is the project's concrete role option (`codes/roles.ts`) the sheet code stands for. */
export const SHEET_CODES: Record<SheetCode, { name: string; country: string; maturity: 'validated' | 'provisional'; option: string }> = {
  'cirsoc201-2025': { name: 'CIRSOC 201-2025', country: 'AR', maturity: 'validated', option: 'cirsoc' },
  'aci318-19': { name: 'ACI 318-19', country: 'US', maturity: 'provisional', option: 'aci-aisc' },
  'en1992-1-1': { name: 'EN 1992-1-1:2004', country: 'EU', maturity: 'provisional', option: 'eurocode' },
  'bs-en1992-1-1': { name: 'BS EN 1992-1-1 + UK NA', country: 'GB', maturity: 'provisional', option: 'bs-en1992-1-1' },
  'ts500-2000': { name: 'TS 500:2000', country: 'TR', maturity: 'provisional', option: 'ts500-2000' },
  'is456-2000': { name: 'IS 456:2000', country: 'IN', maturity: 'validated', option: 'is456-2000' },
  'nbr6118-2023': { name: 'ABNT NBR 6118:2023', country: 'BR', maturity: 'provisional', option: 'nbr6118-2023' },
  'nsr10-c-2010': { name: 'NSR-10 Título C', country: 'CO', maturity: 'provisional', option: 'nsr10-c-2010' },
  'ds60-2011': { name: 'DS 60:2011 (ACI 318S-08)', country: 'CL', maturity: 'provisional', option: 'ds60-2011' },
  'e060-2009': { name: 'E.060:2009', country: 'PE', maturity: 'provisional', option: 'e060-2009' },
  'ntc-concreto-2023': { name: 'NTC-Concreto 2023', country: 'MX', maturity: 'provisional', option: 'ntc-concreto-2023' },
  'bnbc2020-concrete': { name: 'BNBC 2020', country: 'BD', maturity: 'provisional', option: 'bnbc2020-concrete' },
  'sni2847-2019': { name: 'SNI 2847:2019', country: 'ID', maturity: 'provisional', option: 'sni2847-2019' },
  'ce2021-concrete': { name: 'Código Estructural, Anejo 19', country: 'ES', maturity: 'provisional', option: 'ce2021-concrete' },
  'ntc2018-concrete': { name: 'NTC 2018', country: 'IT', maturity: 'provisional', option: 'ntc2018-concrete' },
  'tcvn5574-2018': { name: 'TCVN 5574:2018', country: 'VN', maturity: 'provisional', option: 'tcvn5574-2018' },
};

export const sheetCodeOfOption = (adapterId: string | null | undefined): SheetCode | undefined =>
  SHEET_CODE_LIST.find((c) => SHEET_CODES[c].option === adapterId);

export type RowStatus = 'ok' | 'warn' | 'fail' | 'none';

export const verifies = (s: RowStatus): boolean => s === 'ok' || s === 'warn';

export { SLAB_MESH_DIAMETERS, SLAB_BAR_RANGE, BEAM_BAR_RANGE, COLUMN_BAR_RANGE, TIE_BAR_RANGE, WALL_BAR_RANGE, FOOTING_BAR_RANGE, inRange } from '../model/reinforcement-bars';

/** The stirrups, hoops and ties a context may use when it states none, mm. */
export const DEFAULT_TIE_DIAMETERS: readonly number[] = [6, 8, 10, 12];
/** The closest stirrups, hoops and ties are proposed, m, when the project states none: room for the concrete to pass. */
export { DEFAULT_MIN_TIE_SPACING } from '../model/sheet-design-assumptions';
/** The nominal size of the largest aggregate, mm, when the project states none: the usual 19 mm (3/4"). */
export { DEFAULT_AGGREGATE_MM } from '../model/sheet-design-assumptions';
/** The largest aggregate a project may state, mm. */
export { AGGREGATE_RANGE } from '../model/sheet-design-assumptions';

export interface TransverseList {
  /** The diameters the project allows for stirrups, hoops and ties, mm. */
  tieDiameters?: readonly number[];
  /** The closest spacing they are proposed at, m. */
  minTieSpacing?: number;
}

export const tieDiametersOf = (c: TransverseList): number[] =>
  [...(c.tieDiameters?.length ? c.tieDiameters : DEFAULT_TIE_DIAMETERS)].sort((p, q) => p - q);

export const tieFloorOf = (c: TransverseList): number => c.minTieSpacing ?? DEFAULT_MIN_TIE_SPACING;

export function tieSpacingWithin(spacing: number, minimum: number, maximum: number): boolean {
  return spacing >= minimum - 1e-6 && spacing <= maximum + 1e-6;
}

/** The smallest allowed transverse diameter of at least `least` mm; null when the list holds none. */
export const allowedTie = (c: TransverseList, least: number): number | null => tieDiametersOf(c).find((x) => x >= least - 1e-9) ?? null;

/** The next allowed transverse diameter above `dia`, mm; null when there is none. */
export const nextTie = (c: TransverseList, dia: number): number | null => tieDiametersOf(c).find((x) => x > dia + 1e-9) ?? null;

/** The diameters of a list inside a family's range, ascending. */
export const listIn = (list: readonly number[], r: { min: number; max: number }): number[] => list.filter((x) => inRange(x, r)).sort((p, q) => p - q);

/** Diameters in mm, spacings in m. */
export interface BarGroup { count: number; dia: number }

/**
 * The bars on a beam's side faces, `count` on both and `perSide` on each, for torsion and for a deep
 * web's skin; `onFace`, the torsion steel each of the top and bottom faces holds besides flexure's,
 * cm², and `faceLeast`, the bars torsion's spacing asks of each. The two are the design's own, written
 * again whenever the beam is.
 */
export interface PerimeterBars extends BarGroup { perSide?: number; onFace?: number; faceLeast?: number }

export interface Stirrups { dia: number; legs: number; spacing: number }

export interface MeshBars { dia: number; spacing: number }

/** The first group of each face is the outer layer; the second sits above it. */
/** The whole bars that stand at a section, developed there or not. */
export interface PlacedBars { top: BarGroup[]; bottom: BarGroup[] }

export interface BeamAdopted {
  bottom: BarGroup[];
  top: BarGroup[];
  stirrups: Stirrups;
  torsionLong?: PerimeterBars;
  /** The bars present at each section when they change along the span (a continuous beam's cut bars). */
  at?: Partial<Record<'start' | 'span' | 'end', { top: BarGroup[]; bottom: BarGroup[] }>>;
  /** The bars working at each combination station between those sections, x along the span in m, each counted by the share of its strength developed there. */
  stations?: Array<{ x: number; top: BarGroup[]; bottom: BarGroup[]; placed?: PlacedBars }>;
}

/** Four corner bars, `nx` more on each face along b and `ny` on each face along h. */
export interface ColumnAdopted {
  eurocodeBends?: true;
  corner: number;
  nx: number; dx: number;
  ny: number; dy: number;
  tieDia: number; tieSpacing: number;
  /** Rows inside each face, each held off the one outside it by the clear spacing between layers: nx bars on each b face, ny on each h face, in `rows` rows (one when absent). */
  inner?: { nx: number; ny: number; dia: number; rows?: number };
  /** Crossties in the confinement zones of chapter 18 (lo and the joint), `x` holding bars along b and `y` along h, where more than §25.7.2.3's. */
  confined?: { x: number; y: number };
  /** The bars of a round column, all of `corner`'s diameter and evenly round one ring; nx and ny are then 0. */
  ring?: number;
  /** One continuous spiral at a pitch of `tieSpacing` in place of separate hoops. */
  spiral?: true;
}

export interface SlabAdopted { bottomX: MeshBars; bottomY: MeshBars; topX: MeshBars; topY: MeshBars }

export type WallAdopted = WallReinforcement;

export type Adopted = BeamAdopted | ColumnAdopted | SlabAdopted | WallAdopted | import('./beam-line').LineAdopted | import('./footing-types').FootingAdopted | import('./stair-row').StairAdopted;

export type TorsionMode = 'equilibrium' | 'compatibility';

export type MarkScope = 'element' | 'level' | 'project';
export const MARK_SCOPES: readonly MarkScope[] = ['element', 'level', 'project'];

export interface RcSheetsData {
  version: 1;
  /** Absent: the project's concrete code. */
  code?: SheetCode;
  torsion: TorsionMode;
  /** Beam moments at the support faces, shear and torsion at d from them. */
  faces?: boolean;
  /** Beams with the slab as a compression flange. */
  flange?: boolean;
  /** Special moment frame provisions (chapter 18). */
  seismic?: boolean;
  /** Beams whose span bars rise over the supports to carry the hogging moment there. */
  bentBars?: boolean;
  /** Lines laid out with bent bars or without them whatever `bentBars` says, by line key. */
  bentLines?: Record<string, boolean>;
  /** Slabs whose span bars, every other one, rise over both supports in the level plan. */
  slabBentBars?: boolean;
  /** Round columns wound in a spiral instead of tied with circular hoops. */
  spiral?: boolean;
  /** How the footings are sized: from the loads, never under the modelled footing ('minimum' when absent), or as modelled with only their bars designed. */
  footingSizing?: import('./footing-types').FootingSizing;
  /** The foundation layout adopted for the building; absent: none yet, or the recommendation where the model holds footings; null: none, cleared by hand. Without one the superstructure stands alone and no footing enters the drawings, the schedule or the 3D view. */
  foundationSystem?: import('./footing-types').FoundationSystem | null;
  /** Footings set at a line, a corner or centred, and balanced, by row key, over what the property lines say. */
  footingSetup?: Record<string, import('./footing-types').FootingSetup>;
  /** The bending schedule: waste on the order (a fraction, 0.1 when absent) and where equal bars share a mark ('element' when absent). */
  schedule?: { waste?: number; scope?: MarkScope };
  /** Each column stack's fixed point, by where it stands (`fixed-points.ts`); the centre when absent. */
  fixedPoints?: Record<string, import('./fixed-points').FixedPointKind>;
  /** Adopted bars by row key. */
  adopted: Record<string, Adopted>;
  /** The rows whose bars the engineer set by hand: they stay when the code changes. */
  edited?: string[];
  /** The code the proposals were adopted under: under another, those not edited by hand are designed again. */
  adoptedCode?: SheetCode;
  /** The proposals were adopted with the seismic provisions applying: with them off, or on when this is absent, those not edited by hand are designed again. */
  adoptedSeismic?: true;
  /** The version of the proposals' logic they were adopted under (`RC_SHEETS_LOGIC`): under another, those not edited by hand are designed again. Absent: before any. */
  adoptedLogic?: number;
  /** The design data the proposals were adopted under, as `proposalBasis` writes it: under others, those not edited by hand are designed again. Absent: before any. */
  adoptedBasis?: string;
  /** The soil and property lines the footings' proposals were adopted under, as `foundationBasis` writes it: under others, the footings not edited by hand are designed again. Absent: before any. */
  adoptedFoundationBasis?: string;
}

/** The sheets' data as the project stores it: the options the design takes before it starts live in the design data (`design-options.ts`). */
export type StoredRcSheets = Omit<RcSheetsData, 'torsion' | 'faces' | 'flange' | 'seismic' | 'bentBars' | 'slabBentBars' | 'spiral'>;

/** Raised whenever what the proposals propose changes, so the proposals adopted before it are proposed again. */
export const RC_SHEETS_LOGIC = 27;

export const defaultRcSheetsData = (): RcSheetsData => ({ version: 1, torsion: 'equilibrium', adopted: {} });

export interface Step {
  label: string;
  formula?: string;
  value?: string;
  ok?: boolean;
}

export interface StepGroup { title: string; steps: Step[] }

/** One verification of the adopted bars: `label` is an i18n key; demand and capacity are formatted. */
export interface CheckLine {
  label: string;
  clause?: string;
  demand?: string;
  capacity?: string;
  ratio?: number;
  ok: boolean;
}

/** The axial force and moments a combination is checked with on the section, second-order effects included, and the ratio they give it. */
export interface ForceState { n: number; mx: number; my: number; ratio: number }

/** The forces of one combination on a row and how the adopted bars carry them. `headers` are i18n keys or symbols. */
export interface ComboTable {
  headers: string[];
  rows: Array<{ combo: string; values: string[]; ratio: number; ok: boolean; state?: ForceState; /** A metre of wall bent out of its plane, `mx` across its thickness, kN/m and kN·m/m. */ strip?: ForceState }>;
}

export interface DemandSource { combo: string; x?: number }

export interface Signed { value: number; source?: DemandSource }

export interface Materials { fc: number; fy: number }


export const check = (label: string, ok: boolean, o: Omit<CheckLine, 'label' | 'ok'> = {}): CheckLine => ({ label, ok, ...o });

export const ratioOf = (demand: number, capacity: number): number =>
  capacity > 1e-9 ? Math.abs(demand) / capacity : Math.abs(demand) > 1e-9 ? Number.POSITIVE_INFINITY : 0;

/** The largest of a row's demand-to-capacity ratios, keeping an overload against no capacity and reading an unknown ratio as one. */
export const governingOf = (ratios: readonly number[]): number =>
  Math.max(0, ...ratios.map((r) => (Number.isNaN(r) ? Number.POSITIVE_INFINITY : r)));

/** Below this governing demand-to-capacity ratio a member that verifies reads as generous. */
export const GENEROUS_BELOW = 0.5;

/** The highest demand-to-capacity ratio among the checks that give one. */
export const governingRatio = (checks: readonly CheckLine[]): number => governingOf(checks.map((c) => c.ratio ?? 0));

export const isGenerous = (checks: readonly CheckLine[]): boolean =>
  checks.some((c) => c.ratio !== undefined) && checks.every((c) => c.ok) && governingRatio(checks) < GENEROUS_BELOW;

export function missingForceCheck(missing: readonly string[] | undefined, count: number, oblique?: readonly string[]): CheckLine | null {
  if (oblique?.length) return check('rcSheets.v.obliqueRoll', false, { demand: [...new Set(oblique)].join(', ') });
  if (missing?.length) return check('rcSheets.v.forcesMissing', false, { demand: [...new Set(missing)].join(', ') });
  return count ? null : check('rcSheets.v.noForceCombos', false);
}

export const flangeUnknownCheck = (d: { flangeUnknown?: true }): CheckLine[] => (d.flangeUnknown ? [check('rcSheets.u.flange', false)] : []);

/** A row whose demand lacks the forces of some combinations, or read none at all, fails with the reason named: what was read from the rest is no verdict. */
export function withMissingForces<R extends { verifications: CheckLine[]; status: RowStatus }>(row: R, missing: readonly string[] | undefined, read: number, oblique?: readonly string[]): R {
  const reason = missingForceCheck(missing, read, oblique);
  if (!reason || row.verifications.some(v => v.label === reason.label && v.demand === reason.demand)) return row;
  const checks = (row as { checks?: { ok: boolean } }).checks;
  return {
    ...row,
    verifications: [reason, ...row.verifications],
    status: 'fail',
    ...(checks ? { checks: { ...checks, ok: false } } : {}),
  };
}
